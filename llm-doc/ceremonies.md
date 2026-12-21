# nestjs-webauthn — Ceremonies

## Webauthn

`new Webauthn(webauthnConfig: WebauthnConfig)` (`src/webauthn.ts:43-46`), `@Injectable()`, `Logger` of its class; on `@simplewebauthn/server`.

| Method | Return | Note |
|---|---|---|
| `getCreationOptions(challenge, userHandle, userName, userDisplayName, enrolledCredentials: IEnrolledCredential[] = [], request = null)` | `Promise<PublicKeyCredentialCreationOptionsJSON>` | `enrolledCredentials`: `[{id: base64url, transports?: string[]}, …]` → `excludeCredentials` (`:55-87`) |
| `getRequestOptions(challenge, request = null)` | `Promise<PublicKeyCredentialRequestOptionsJSON>` | `allowCredentials: []`: discoverable keys (`:95-103`) |
| `verifyRegistration(credential: RegistrationResponseJSON, challenge, request = null)` | `Promise<IRegistrationInfo \| null>` | `registrationInfo` of the library: `credential {id, publicKey, counter, transports}`, `aaguid`, `fmt`, `credentialType` (`:112-139`); the user values are not needed by the library |
| `verifyAuthentication(credential: AuthenticationResponseJSON, challenge, credentialRecord: WebAuthnCredential, request = null)` | `Promise<IAuthenticationInfo \| null>` | `authenticationInfo` with `newCounter` (`:148-176`) |
| `createCredentialRecord(credentialId, credentialPublicKey, counter, transports = [])` | `WebAuthnCredential` | `{id, publicKey: decoded base64url, counter, transports}` (`:182-194`) |

`request` (`IWebauthnRequest`: `protocol`, `headers.host`, as the request of Express) serves `WebauthnConfig.getRpId()`/`getOrigin()` when the options leave them out.

Options (`:55-87`): `rpName` = `rpID` = `getRpId(request)`, `userID` and `challenge` decoded from base64url (the library encodes them back), `timeout`, `attestationType: 'none'`, `authenticatorSelection: {residentKey: 'required', userVerification: 'required'}` (the library adds `requireResidentKey: true`), `extensions: {credProps: true}`, `supportedAlgorithmIDs: ALGORITHMS` (`[-8, -7, -257]`, `:39`). Verification: `expectedOrigin` = `getOrigin(request)`, `expectedRPID` = `getRpId(request)`, `requireUserVerification: true`, the same algorithms at registration (`:120-127`, `:157-164`).

## WebauthnConfig

`new WebauthnConfig(options: IWebauthnOptions = {})` (`src/webauthn-config.ts:16-22`): `rpId`, `origin` (`null` when absent), `timeout`, `challengeLength`, `challengeTtl` (defaults `WebauthnDefault`, `src/webauthn.enums.ts:9-13`).

| Method | Answer |
|---|---|
| `getRpId(request?)` | configured, else the `Host` header without port, else `localhost` (`:27-38`) |
| `getOrigin(request?)` | configured (trailing `/` removed), else `protocol://host` of the request (`https` without protocol), else `https://` + rpId (`:44-55`) |
| `getTimeout()`, `getChallengeLength()`, `getChallengeTtl()` | the options |

## PasskeyChallenges

`new PasskeyChallenges(@Inject(CACHE_MANAGER) cache: Cache, webauthnConfig: WebauthnConfig)` (`src/passkey-challenges.ts:28-32`), `@Injectable()`.

| Method | Behaviour |
|---|---|
| `issue(purpose: ChallengePurpose, userId: number \| string \| null = null): Promise<string>` | `randomBytes(challengeLength)` → base64url; `cache.set(key, {userId}, challengeTtl * 1000)` (milliseconds for cache-manager) (`:40-49`) |
| `take(challenge, purpose): Promise<PendingChallenge \| null>` | `cache.get(key)`; if an object, `cache.del(key)` and `new PendingChallenge(userId)`; else `null` (`:55-66`) |
| `buildCacheKey()` (protected) | `CACHE_KEY_PREFIX` (read on the class of the instance) + purpose + `_` + sha256 hex of the challenge (`:71-75`): `webauthn_challenge_<purpose>_<sha256>`, the key of `blackcube/webauthn` |

`PendingChallenge.getUserId(): number | string | null` (`src/pending-challenge.ts:11-13`) — the owner given to `issue()`; the caller compares it with the signed-in user at enrolment.

## WebauthnModule

`forRoot(options = {})` → `forRootAsync({useFactory: () => options})` (`src/webauthn.module.ts:18-24`); `forRootAsync({imports, inject, useFactory})` (`:26-48`): global, provides `WebauthnConfig` (`new WebauthnConfig(await useFactory(...args))`), `Webauthn`, `PasskeyChallenges`, exports the three. `CACHE_MANAGER` comes from the `CacheModule` the application registers, global.

## Enrolment flow (application handlers)

1. Options: `challenge = await issue(ChallengePurpose.ENROL, userId)`; `userHandle` = base64url of an internal id (no personal data); `enrolledCredentials` from `Passkey.queryByOwnerId(userId).each()` (transports split on `,`, `''` → `[]`); answer `await getCreationOptions(...)`.
2. Completion, body `{challenge, name, credential}`: `await take(challenge, ENROL)`; refuse when `null` or `getUserId() !== userId`; `await verifyRegistration(credential, challenge, request)`; refuse when `null`.
3. Store (measured on the 3 reference ceremonies, the values equal the reference credential, `tests/webauthn.spec.ts`): `id` = `info.credential.id` (base64url already), `credentialPublicKey` = base64url(`info.credential.publicKey`), `userHandle` = the one given, `counter` = `info.credential.counter`, `transports` = `info.credential.transports.join(',')`, `type` = `info.credentialType`, `attestationType` = `info.fmt`, `aaguid` = `info.aaguid`, `null` when `00000000-0000-0000-0000-000000000000`.

## Login flow

1. Options: `challenge = await issue(ChallengePurpose.LOGIN)`; answer `await getRequestOptions(challenge, request)`.
2. Verification, body `{challenge, credential}`: `AbstractPasskeyGuard` (see `guard.md`), which does `take(LOGIN)` → `getPasskey(credential.id)` → active check → `createCredentialRecord()` from the columns → `verifyAuthentication()` → `setCounter()` + `save()`.

## Refusals (tests/webauthn.spec.ts, against the reference of blackcube/webauthn)

| Ceremony | Refused (`null`) |
|---|---|
| registration | other challenge, other origin, other rpId, an assertion posted as a registration |
| authentication | other challenge, other origin, altered signature, counter not above the stored one, an attestation posted as an assertion |

Counter rule of `@simplewebauthn/server` (`esm/authentication/verifyAuthenticationResponse.js:152-158`): not checked when both the stored and the response counters are 0.
