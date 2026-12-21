# nestjs-webauthn — Ceremonies

## AbstractPasskeyCeremonies

`abstract class AbstractPasskeyCeremonies<TPasskey extends AbstractPasskey = AbstractPasskey>` (`src/abstract-passkey-ceremonies.ts:30`), `@Injectable()`: the code of the passkey routes. The application extends it with `getPasskeyClass()` and each of its controller methods calls one method, then answers what it wants.

Constructor `(webauthn: Webauthn, passkeyChallenges: PasskeyChallenges)`, both `protected readonly` (`:33-37`); `logger` = `Logger` of `AbstractPasskeyCeremonies` (`:31`). NestJS injects them into a subclass that declares no constructor: the application provides its class (`providers: [PasskeyCeremonies]`) next to `WebauthnModule` (measured, `tests/passkey-guard.spec.ts`).

| Method | Return | Lines |
|---|---|---|
| `enrolOptions(ownerId: number \| string, userHandle: string, userName: string, userDisplayName: string, request: IWebauthnRequest \| null = null)` | `Promise<PublicKeyCredentialCreationOptionsJSON>` | `:45-59` |
| `enrol(ownerId: number \| string, body: IEnrolmentBody, request: IWebauthnRequest \| null = null)` | `Promise<TPasskey \| null>` | `:66-108` |
| `passkeys(ownerId: number \| string)` | `Promise<TPasskey[]>` (the query of `queryByOwnerId()`, read with `all()`) | `:113-117` |
| `remove(ownerId: number \| string, credentialId: string)` | `Promise<boolean>` | `:123-134` |
| `loginOptions(request: IWebauthnRequest \| null = null)` | `Promise<PublicKeyCredentialRequestOptionsJSON>` | `:139-143` |
| `verify(body: ILoginBody, request: IWebauthnRequest \| null = null)` | `Promise<TPasskey \| null>` | `:151-190` |
| `getPasskeyClass(): IPasskeyClass<TPasskey>` (abstract, protected) | the passkey class of the application | `:195` |
| `transportsOf(passkey: TPasskey)` (protected) | `string[]`, `''` → `[]` | `:200-202` |

`IPasskeyClass<TPasskey>` (`:17-21`): `new (): TPasskey`, `getById(id)`, `queryByOwnerId(ownerId)` — the sample `Passkey` class itself. `body` is the JSON body (`@Body()`): `IEnrolmentBody` `{challenge, name?, credential: RegistrationResponseJSON}` (`src/webauthn.interfaces.ts:42-46`) for `enrol()`, `ILoginBody` `{challenge, credential: AuthenticationResponseJSON}` (`:50-53`) for `verify()`.

### enrolOptions()

`passkeys(ownerId)` → `[{id, transports: transportsOf()}, …]`; `issue(ChallengePurpose.ENROL, ownerId, userHandle)` (`:56`); `getCreationOptions(...)`.

### enrol()

| Step | Refusal log |
|---|---|
| `body.challenge` string and `body.credential` object; `name` string or `''` | warning `Passkey enrolment refused: the body carries no challenge and credential` |
| `take(challenge, ENROL)` | warning `Passkey enrolment refused: no pending challenge` |
| `getUserId() !== ownerId` or `getUserHandle() === null` (`:76`) | warning `Passkey enrolment refused: the challenge was issued for another owner` |
| `verifyRegistration(credential, challenge, request)` | logged by `Webauthn` |
| `new (getPasskeyClass())()`, setters, `save()` in try/catch | error `Passkey enrolment refused: the passkey was not stored: …` |

Stored (measured on the 3 reference ceremonies, the values equal the reference credential, `tests/passkey-ceremonies.spec.ts`): owner, `name` of the body, `id` = `info.credential.id` (base64url already), `type` = `info.credentialType`, `attestationType` = `info.fmt`, `aaguid` = `info.aaguid`, `null` when `EMPTY_AAGUID` (`:14`, `:84`), `credentialPublicKey` = base64url(`info.credential.publicKey`), `userHandle` of the pending challenge (`:93`), `counter` = `info.credential.counter`, `transports` = `join(',')` (`:95`), `active` true.

### remove()

`getPasskeyClass().getById()`; `null` or `getOwnerId() !== ownerId` → warning `Passkey removal refused: <id> is not a passkey of this owner`, `false`; else `delete() === 1`. Strict comparison: the owner given has the type of the model (`number` in the sample).

### verify()

| Step | Refusal log |
|---|---|
| `body.challenge` string, `body.credential.id` string | warning `Passkey login refused: the body carries no challenge and credential` |
| `take(challenge, LOGIN)` | warning `Passkey login refused: no pending challenge` |
| `getPasskeyClass().getById(credential.id)`, `null` or `isActive() === false` (`:165`) | warning `Passkey login refused: unknown or inactive passkey <id>` |
| `createCredentialRecord()` from the columns, `verifyAuthentication()` | logged by `Webauthn` (`WebAuthn login refused: …`) |
| `setCounter(info.newCounter)`, `save()` in try/catch | error `Passkey login refused: the counter of <id> was not saved: …` |

Answers the passkey with its new counter. The challenge is consumed before the passkey is read: a refused login cannot be retried with the same challenge.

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

`new PasskeyChallenges(@Inject(CACHE_MANAGER) cache: Cache, webauthnConfig: WebauthnConfig)` (`src/passkey-challenges.ts:29-33`), `@Injectable()`.

| Method | Behaviour |
|---|---|
| `issue(purpose: ChallengePurpose, userId: number \| string \| null = null, userHandle: string \| null = null): Promise<string>` | `randomBytes(challengeLength)` → base64url; `cache.set(key, {userId, userHandle}, challengeTtl * 1000)` (milliseconds for cache-manager) (`:42-52`) |
| `take(challenge, purpose): Promise<PendingChallenge \| null>` | `cache.get(key)`; if an object, `cache.del(key)` and `new PendingChallenge(userId, userHandle ?? null)`; else `null` (`:58-69`) |
| `buildCacheKey()` (protected) | `CACHE_KEY_PREFIX` (read on the class of the instance) + purpose + `_` + sha256 hex of the challenge (`:74-78`): `webauthn_challenge_<purpose>_<sha256>`, the key of `blackcube/webauthn` |

`PendingChallenge` (`src/pending-challenge.ts:5`): `getUserId(): number | string | null` (`:12-14`) — the owner given to `issue()`; `getUserHandle(): string | null` (`:19-21`) — the user handle given to `issue()`, stored with the passkey.

## WebauthnModule

`forRoot(options = {})` → `forRootAsync({useFactory: () => options})` (`src/webauthn.module.ts:18-24`); `forRootAsync({imports, inject, useFactory})` (`:26-48`): global, provides `WebauthnConfig` (`new WebauthnConfig(await useFactory(...args))`), `Webauthn`, `PasskeyChallenges`, exports the three. `CACHE_MANAGER` comes from the `CacheModule` the application registers, global.

## Refusals (tests/webauthn.spec.ts, tests/passkey-ceremonies.spec.ts, against the reference of blackcube/webauthn)

| Ceremony | Refused (`null`) |
|---|---|
| registration | other challenge, other origin, other rpId, an assertion posted as a registration, a challenge issued for another owner, a challenge never issued, a challenge already taken, a body without credential |
| authentication | other challenge, other origin, altered signature, counter not above the stored one, an attestation posted as an assertion, a challenge already taken |

Counter rule of `@simplewebauthn/server` (`esm/authentication/verifyAuthenticationResponse.js:152-158`): not checked when both the stored and the response counters are 0.
