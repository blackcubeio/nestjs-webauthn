# @blackcube/nestjs-webauthn — LLM index

**Role:** passkeys that a NestJS application adds to itself: the code of the passkey routes, enrolment, list, removal, login (`AbstractPasskeyCeremonies`), the options of the two WebAuthn ceremonies and their verification (`Webauthn`, on `@simplewebauthn/server`), single-use challenges in the `CACHE_MANAGER` of the application (`PasskeyChallenges`), the passkey contract and model without its owner (`IPasskey`, `AbstractPasskey`, on `@blackcube/active-record`), a login guard to extend (`AbstractPasskeyGuard`), and the catalogue of authenticator models (`PasskeyDevicesRefresh`, `webauthn:refreshDevices`, `PasskeyDevice`). Not a server: no route, no controller, no table created; the application gives its passkey class, calls the method of each route in its own controllers, owns the users, copies the samples, and signs the user in. The NestJS port of `blackcube/webauthn`: same JSON contract, same tables, same rows.

## Package card

| | |
|---|---|
| Package | `@blackcube/nestjs-webauthn` (`package.json:2`) |
| Entry points | the root (`src/index.ts`): `WebauthnModule`, `Webauthn`, `WebauthnConfig`, `PasskeyChallenges`, `PendingChallenge`, `ChallengePurpose`, `WebauthnDefault`, `AbstractPasskey`, `AbstractPasskeyCeremonies`, `PasskeyDevice`, `AbstractPasskeyGuard`, `PasskeyDevicesRefresh`, the types (`IPasskeyClass`, `IEnrolmentBody`, `ILoginBody`, …); `@blackcube/nestjs-webauthn/command` (`src/command.ts`): `RefreshDevicesCommand`, the only one that loads nest-commander (`package.json:19-30`) |
| Classes | `AbstractPasskeyCeremonies` (`src/abstract-passkey-ceremonies.ts:30`), `Webauthn` (`src/webauthn.ts:37`), `WebauthnConfig` (`src/webauthn-config.ts:9`), `PasskeyChallenges` (`src/passkey-challenges.ts:26`), `PendingChallenge` (`src/pending-challenge.ts:5`), enum `ChallengePurpose` `ENROL`/`LOGIN` (`src/webauthn.enums.ts:3-6`), `IPasskey` (`src/webauthn.interfaces.ts:60`), `AbstractPasskey` (`src/abstract-passkey.ts:13`), `PasskeyDevice` (`src/passkey-device.ts:9`), `AbstractPasskeyGuard` (`src/abstract-passkey.guard.ts:23`), `PasskeyDevicesRefresh` (`src/passkey-devices-refresh.ts:39`), `RefreshDevicesCommand` (`src/refresh-devices.command.ts:20`), `WebauthnModule` (`src/webauthn.module.ts:17`) |
| Samples (not compiled) | `samples/passkeys.sql`, `samples/passkey-devices.sql` (the DDL of the migrations of `blackcube/webauthn` on MySQL), `samples/passkey.ts`, `samples/passkey-ceremonies.ts`, `samples/passkey.guard.ts` |
| Data | `external-data/combined_aaguid.json` (AAGUID registry, 321 models, 5 723 115 bytes, the same file as `blackcube/webauthn`) |
| Defaults | `timeout` 60000 ms, `challengeLength` 32 bytes, `challengeTtl` 120 s (`src/webauthn.enums.ts:9-13`), `rpId` from the `Host` header else `localhost`, `origin` from the request else `https://<rpId>` (`src/webauthn-config.ts:27-55`) |
| Requires | dependencies `@blackcube/active-record` ^1.0.0, `@simplewebauthn/server` ^14.0.3; peers `@nestjs/common` ^12.1.3, `@nestjs/cache-manager` ^12.0.5, `cache-manager` ^7.2.12, `nest-commander` ^3.21.0 (optional) (`package.json:39-42`, `:65-75`) |
| Module | `WebauthnModule.forRoot(options)` / `forRootAsync({imports, inject, useFactory})`, global: `WebauthnConfig` from the options, `Webauthn`, `PasskeyChallenges` (`src/webauthn.module.ts:18-48`); the `PasskeyCeremonies` and `PasskeyGuard` of the application are its own providers |
| License | BSD-3-Clause |

## Rules

- Bytes cross the wire and are stored in base64url without padding: challenge, credential id, public key, user handle. Options are answered in the JSON forms of the browser API, as `@simplewebauthn/server` builds them.
- Algorithms EdDSA (-8), ES256 (-7), RS256 (-257), in this order, offered and verified (`src/webauthn.ts:39`, `:85`, `:126`). User verification required, resident key required, attestation `none`, `credProps` at enrolment, relying party name = its identifier, as `blackcube/webauthn` answers it (`src/webauthn.ts:55-87`).
- A verification uses the challenge the caller gives — the server's copy, from `PasskeyChallenges.take()` — never the one inside `clientDataJSON`.
- `take()` deletes the challenge at its first read, verified or not (`src/passkey-challenges.ts:58-69`); the purpose is part of the cache key (`:74-78`): a challenge issued for `ENROL` is not found for `LOGIN`. An enrolment challenge keeps its owner and its user handle: `enrol()` refuses another owner and stores that user handle.
- The store of `CACHE_MANAGER` must outlive the request and be shared by the instances: the default store of `CacheModule` is the memory of the process (`new Keyv()` of cache-manager); tests use `createKeyv(REDIS_URL)` of `@keyv/redis`.
- A refused ceremony is `null`, never an exception: `enrol()`, `verify()` (`src/abstract-passkey-ceremonies.ts:66-108`, `:151-190`), `verifyRegistration()` (`src/webauthn.ts:112-139`), `verifyAuthentication()` (`:148-176`); the reason is logged as a warning (`src/webauthn.ts:132`, `:135`, `:169`, `:172`, and the ceremonies), a passkey that cannot be written as an error.
- The owner of a passkey is the application's: `ownerIdColumn()`, `getOwnerId()`, `setOwnerId()` (`number | string`) are abstract in `AbstractPasskey`; `queryByOwnerId()` is written once on `ownerIdColumn()`, TypeScript having no abstract static (`src/abstract-passkey.ts:51-67`).
- No foreign key from `passkeys.aaguid` to `passkeyDevices`: the AAGUID is resolved when shown.
- Nothing is `final`, every member is `protected` or `public`: the application extends instead of configuring.

## Parts

| File | Content | Read when |
|---|---|---|
| `ceremonies.md` | `AbstractPasskeyCeremonies` (the routes), `Webauthn`, `WebauthnConfig`, `PasskeyChallenges`, `WebauthnModule`: signatures, steps, logs, stored values, refusals. | before writing a passkey controller |
| `passkeys.md` | `IPasskey`, `AbstractPasskey`, the sample table and model, owner mapping. | before creating the table or the model of the application |
| `guard.md` | `AbstractPasskeyGuard`: `verify()` of the ceremonies on a handler, `refuse()`, attribute, the sample. | before plugging the login |
| `devices.md` | `PasskeyDevicesRefresh`, `webauthn:refreshDevices`, `PasskeyDevice`, the registry, the table. | before showing the model of a passkey |
| `integration.md` | npm, the module, the cache, samples, routes, tests and their references. | before plugging the package in or running its tests |
| `extension.md` | What extends, what does not, how a change is made. | before changing or extending the package |
