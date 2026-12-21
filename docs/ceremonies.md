# The ceremonies

Three classes, all given by `WebauthnModule`:

| Class | Role |
|---|---|
| `Webauthn` | the options the browser gives the authenticator, and the verification of what it returns |
| `WebauthnConfig` | relying party identifier, origin, timeout, challenge length and lifetime (see [installation.md](installation.md)) |
| `PasskeyChallenges` | the challenges waiting for their ceremony, in the cache of the application |

Everything crosses the wire in the JSON forms of the browser API (`PublicKeyCredentialCreationOptionsJSON`,
`RegistrationResponseJSON`…), bytes in base64url. The browser side decodes them into the native options and sends back
what the authenticator returned in the same form: `@blackcube/aurelia-webauthn` does it for an Aurelia 2 application.

## What the options ask

| | Value |
|---|---|
| algorithms | EdDSA (-8), ES256 (-7), RS256 (-257), in this order (`Webauthn.ALGORITHMS`) |
| user verification | required: the authenticator asks for the PIN, the fingerprint or the face |
| resident key | required: the key is discoverable, a login needs no user name |
| attestation | none: the hardware is not judged, the key is recognised |
| extensions | `credProps` at enrolment |
| relying party name | the relying party identifier, as `blackcube/webauthn` answers it |

## The challenges

```typescript
import { ChallengePurpose } from '@blackcube/nestjs-webauthn';

const challenge = await this.passkeyChallenges.issue(ChallengePurpose.ENROL, userId);   // enrolment: the owner is kept with it
const challenge = await this.passkeyChallenges.issue(ChallengePurpose.LOGIN);           // login: no owner yet

const pendingChallenge = await this.passkeyChallenges.take(challenge, ChallengePurpose.ENROL);
```

`issue()` draws `challengeLength` random bytes, keeps them `challengeTtl` seconds and answers the challenge in
base64url. `take()` removes it and answers a `PendingChallenge` (`getUserId()`), or `null` when the challenge is
unknown, expired, already taken, or issued for the other purpose. A challenge serves once, whether the ceremony is
verified or not.

## Enrolment

The user is signed in: the application knows `userId`. The user handle is the identifier the authenticator keeps for
this user, in base64url; it must not reveal anything about the user, an internal id does.

```typescript
// 1. the browser asks for the options
const userHandle = Buffer.from(String(userId)).toString('base64url');
const enrolledCredentials: IEnrolledCredential[] = [];

for await (const passkey of Passkey.queryByOwnerId(userId).each()) {
    enrolledCredentials.push({
        id: passkey.getId(),
        transports: passkey.getTransports() === '' ? [] : passkey.getTransports().split(','),
    });
}
const challenge = await this.passkeyChallenges.issue(ChallengePurpose.ENROL, userId);
const creationOptions = await this.webauthn.getCreationOptions(
    challenge,
    userHandle,
    userName,
    userDisplayName,
    enrolledCredentials,
    request,
);
```

The keys already enrolled are excluded: an authenticator that holds one refuses to create a second.

```typescript
// 2. the browser posts {challenge, name, credential}
const pendingChallenge = await this.passkeyChallenges.take(body.challenge, ChallengePurpose.ENROL);
let registrationInfo: IRegistrationInfo | null = null;

if (pendingChallenge !== null && pendingChallenge.getUserId() === userId) {
    registrationInfo = await this.webauthn.verifyRegistration(body.credential, body.challenge, request);
}

if (registrationInfo !== null) {
    const passkey = new Passkey();

    passkey.setId(registrationInfo.credential.id);
    passkey.setName(body.name);
    passkey.setOwnerId(userId);
    passkey.setType(registrationInfo.credentialType);
    passkey.setAttestationType(registrationInfo.fmt);
    passkey.setAaguid(registrationInfo.aaguid === '00000000-0000-0000-0000-000000000000' ? null : registrationInfo.aaguid);
    passkey.setCredentialPublicKey(Buffer.from(registrationInfo.credential.publicKey).toString('base64url'));
    passkey.setUserHandle(userHandle);
    passkey.setCounter(registrationInfo.credential.counter);
    passkey.setTransports((registrationInfo.credential.transports ?? []).join(','));
    await passkey.save();
}
```

A challenge taken for another user is refused like an unknown one. The AAGUID made of zeros is the one of an
authenticator that does not tell its model: storing `null` is clearer than an identifier that names nobody.

## Login

```typescript
// 1. the browser asks for the options
const challenge = await this.passkeyChallenges.issue(ChallengePurpose.LOGIN);
const requestOptions = await this.webauthn.getRequestOptions(challenge, request);
```

No key is announced: the authenticator offers the ones it holds for this domain, and naming them would tell a stranger
which accounts exist.

```typescript
// 2. the browser posts {challenge, credential}
```

The verification is the job of the login guard: see [guard.md](guard.md). Without it, the steps are
`take(challenge, ChallengePurpose.LOGIN)`, the passkey found by `credential.id`, `createCredentialRecord()` from its
columns, `verifyAuthentication()`, then the new counter saved.

## What is refused

`verifyRegistration()` and `verifyAuthentication()` answer `null` and log the reason as a warning:

| Ceremony | Refused |
|---|---|
| enrolment | another challenge, another origin, another relying party identifier, a login posted in its place |
| login | another challenge, another origin, an altered signature, a counter not above the stored one, an enrolment posted in its place |

A counter at 0 on both sides is not checked (`@simplewebauthn/server`, `verifyAuthenticationResponse`): many
authenticators never count.
