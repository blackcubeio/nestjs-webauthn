# The ceremonies

The passkey routes are written in the package, once: `AbstractPasskeyCeremonies` holds what each route does. The
application extends it with its passkey class, and each of its controller methods calls the method of its route, then
answers what it wants (a status, a token, a session).

| Class | Role |
|---|---|
| `AbstractPasskeyCeremonies` | the routes: enrolment, list, removal, login |
| `Webauthn` | the options the browser gives the authenticator, and the verification of what it returns |
| `WebauthnConfig` | relying party identifier, origin, timeout, challenge length and lifetime (see [installation.md](installation.md)) |
| `PasskeyChallenges` | the challenges waiting for their ceremony, in the cache of the application |

Everything crosses the wire in the JSON forms of the browser API (`PublicKeyCredentialCreationOptionsJSON`,
`RegistrationResponseJSON`…), bytes in base64url. The browser side decodes them into the native options and sends back
what the authenticator returned in the same form: `@blackcube/aurelia-webauthn` does it for an Aurelia 2 application.

## What the application writes

```typescript
import { Injectable } from '@nestjs/common';
import { AbstractPasskeyCeremonies, type IPasskeyClass } from '@blackcube/nestjs-webauthn';
import { Passkey } from './passkey';

@Injectable()
export class PasskeyCeremonies extends AbstractPasskeyCeremonies<Passkey> {
    protected getPasskeyClass(): IPasskeyClass<Passkey> {
        return Passkey;
    }
}
```

The application provides it in its module (`providers: [PasskeyCeremonies]`): NestJS injects `Webauthn` and
`PasskeyChallenges`, given by `WebauthnModule`, into the constructor of the parent. The reason of every refusal goes to
the `Logger` of `AbstractPasskeyCeremonies`.

## The routes

| Route (paths are the application's) | Method | Answer |
|---|---|---|
| `POST /account/passkeys/challenge` (signed in) | `enrolOptions(ownerId, userHandle, userName, userDisplayName, request)` | the creation options, an object to answer as JSON |
| `POST /account/passkeys` (signed in) | `enrol(ownerId, body, request)` | the stored passkey, `null` when refused |
| `GET /account/passkeys` (signed in) | `passkeys(ownerId)` | the passkeys of the owner, an array |
| `DELETE /account/passkeys/:id` (signed in) | `remove(ownerId, id)` | `true` when removed, `false` when unknown or of another owner |
| `POST /auth/passkeys/challenge` | `loginOptions(request)` | the request options, an object to answer as JSON |
| `POST /auth/passkeys/token` | `verify(body, request)`, or the login guard | the passkey that signed, `null` when refused |

Every method answers a `Promise`. A controller of the application, here the enrolment:

```typescript
import { Body, Controller, Post, Req, UnprocessableEntityException } from '@nestjs/common';
import type { IEnrolmentBody, IWebauthnRequest } from '@blackcube/nestjs-webauthn';
import { PasskeyCeremonies } from './passkey-ceremonies';

@Controller('account/passkeys')
export class AccountPasskeysController {
    constructor(
        private readonly passkeyCeremonies: PasskeyCeremonies,
    ) {
    }

    @Post()
    async create(@Body() body: IEnrolmentBody, @Req() request: IWebauthnRequest & { userId: number }): Promise<void> {
        const passkey = await this.passkeyCeremonies.enrol(request.userId, body, request);

        if (passkey === null) {
            throw new UnprocessableEntityException();
        }
    }
}
```

The owner (`request.userId` here) is the one of the session or the token of the application, never a value of the body.
The body parser of NestJS reads a JSON body; `IEnrolmentBody` and `ILoginBody` are the bodies
`@blackcube/aurelia-webauthn` posts.

## Enrolment

`enrolOptions()` lists the passkeys of the owner, draws a challenge kept with the owner and the user handle, and
answers the creation options. The keys already enrolled are excluded: an authenticator that holds one refuses to create
a second.

The user handle is the identifier the authenticator keeps for this user, in base64url. It must not reveal anything
about the user; an internal id does:

```typescript
const userHandle = Buffer.from(String(userId)).toString('base64url');
```

`enrol()` reads the body `{challenge, name, credential}` and:

1. takes the challenge from the cache (`ChallengePurpose.ENROL`): it serves once;
2. refuses a challenge issued for another owner;
3. verifies the registration;
4. stores the passkey: owner, name of the body, credential id, public key, user handle of the challenge, counter,
   transports, AAGUID, active.

The AAGUID made of zeros is the one of an authenticator that does not tell its model: it is stored as `null`, clearer
than an identifier that names nobody.

## List and removal

`passkeys()` answers the passkeys of the owner, an array read once; to order, filter or page them, the application
queries its model (`Passkey.queryByOwnerId()`, see [passkeys.md](passkeys.md)). `remove()` checks the owner before
deleting: the id of a passkey is not a secret.

## Login

`loginOptions()` draws a challenge without owner and answers the request options. No key is announced: the
authenticator offers the ones it holds for this domain, and naming them would tell a stranger which accounts exist.

`verify()` reads the body `{challenge, credential}` and:

1. takes the challenge from the cache (`ChallengePurpose.LOGIN`): it serves once;
2. finds the passkey by the credential id, and refuses it when unknown or inactive;
3. verifies the signature against the public key and the counter of the passkey;
4. saves the new counter, and answers the passkey.

The controller method that signs in can call `verify()` itself, or sit behind the login guard, which calls it: see
[guard.md](guard.md). An owner the application has blocked is refused by that method.

## What the options ask

| | Value |
|---|---|
| algorithms | EdDSA (-8), ES256 (-7), RS256 (-257), in this order (`Webauthn.ALGORITHMS`) |
| user verification | required: the authenticator asks for the PIN, the fingerprint or the face |
| resident key | required: the key is discoverable, a login needs no user name |
| attestation | none: the hardware is not judged, the key is recognised |
| extensions | `credProps` at enrolment |
| relying party name | the relying party identifier, as `blackcube/webauthn` answers it |

## The building blocks

The ceremonies are built on two services the application can also call directly.

```typescript
import { ChallengePurpose } from '@blackcube/nestjs-webauthn';

const challenge = await this.passkeyChallenges.issue(ChallengePurpose.ENROL, userId, userHandle);   // the owner and the user handle are kept with it
const challenge = await this.passkeyChallenges.issue(ChallengePurpose.LOGIN);                       // login: no owner yet

const pendingChallenge = await this.passkeyChallenges.take(challenge, ChallengePurpose.ENROL);
```

`issue()` draws `challengeLength` random bytes, keeps them `challengeTtl` seconds and answers the challenge in
base64url. `take()` removes it and answers a `PendingChallenge` (`getUserId()`, `getUserHandle()`), or `null` when the
challenge is unknown, expired, already taken, or issued for the other purpose. A challenge serves once, whether the
ceremony is verified or not.

| `Webauthn` | |
|---|---|
| `getCreationOptions(challenge, userHandle, userName, userDisplayName, enrolledCredentials, request)` | the creation options |
| `getRequestOptions(challenge, request)` | the request options |
| `verifyRegistration(credential, challenge, request)` | the registration information of the new key, `null` when refused |
| `verifyAuthentication(credential, challenge, credentialRecord, request)` | the authentication information with its new counter, `null` when refused |
| `createCredentialRecord(credentialId, credentialPublicKey, counter, transports)` | the record of a stored key, from its columns |

## What is refused

The ceremonies answer `null` (or `false` for `remove()`) and log the reason as a warning:

| Ceremony | Refused |
|---|---|
| enrolment | a body without challenge or credential, a challenge unknown, expired or already taken, a challenge issued for another owner, another origin, another relying party identifier, a login posted in its place |
| removal | an unknown passkey, a passkey of another owner |
| login | a body without challenge or credential, a challenge unknown, expired or already taken, an unknown or inactive passkey, another origin, an altered signature, a counter not above the stored one, an enrolment posted in its place |

A counter at 0 on both sides is not checked (`@simplewebauthn/server`, `verifyAuthenticationResponse`): many
authenticators never count. A passkey that cannot be written is logged as an error and refused.
