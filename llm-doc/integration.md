# nestjs-webauthn — Integration

## Split

- Package: the abstract ceremonies (the code of the routes), `Webauthn`, `WebauthnConfig`, `PasskeyChallenges`, `WebauthnModule`, the passkey contract and abstract model, the abstract login guard, `PasskeyDevice`, `PasskeyDevicesRefresh`, the command, the registry, the samples. No route, no controller, no table created, no user model.
- Application: the options, a `CacheModule` on a shared store, the tables and models copied from `samples/` (owner column, foreign key to its users), the connection of `@blackcube/active-record`, its `PasskeyCeremonies` and `PasskeyGuard` (providers of its module), its controllers (each method calls the method of its route and answers), the session or token, running `webauthn:refreshDevices`.

## Installation

```bash
npm install @blackcube/nestjs-webauthn @nestjs/cache-manager cache-manager
```

The package ships `dist/`, `external-data/`, `samples/`, `docs/`, `llm-doc/` and `CHANGELOG.md` (`package.json` `files`); `prepublishOnly` builds `dist/` (`tsc --emitDeclarationOnly`, then Rollup: `index` and `command`, ESM and CommonJS, a shared chunk). `tests/` is not shipped.

## Module

```typescript
@Module({
    imports: [
        CacheModule.register({
            isGlobal: true,
            stores: [
                createKeyv('redis://127.0.0.1:6379'),
            ],
        }),
        WebauthnModule.forRoot({
            rpId: 'example.com',
            origin: 'https://example.com',
        }),
    ],
})
export class AppModule {}
```

`ConnectionProvider.set(new Connection({ url, tablePrefix }))` of `@blackcube/active-record` before the models are used.

## Routes (application, paths free)

| Route | Controller method of the application calls | Answer of the method (its choice) |
|---|---|---|
| `POST /account/passkeys/challenge` (signed in) | `enrolOptions(userId, userHandle, userName, userDisplayName, request)` | the options as JSON |
| `POST /account/passkeys` (signed in), body `{challenge, name, credential}` | `enrol(userId, body, request)` | `null` → 422, else the passkey |
| `GET /account/passkeys` (signed in) | `passkeys(userId)` | the list |
| `DELETE /account/passkeys/:id` (signed in) | `remove(userId, id)` | `false` → 404, else 204 |
| `POST /auth/passkeys/challenge` | `loginOptions(request)` | the options as JSON |
| `POST /auth/passkeys/token`, body `{challenge, credential}` | `verify(body, request)`, or `@UseGuards(PasskeyGuard)` then `request.passkey` | `null` → 401, else the session or token |

The owner is the one of the session or the token of the application, never a value of the body. `body` is read with `@Body()` (`IEnrolmentBody`, `ILoginBody`), `request` with `@Req()`.

The browser side decodes the base64url fields into the native options and posts back the credential in base64url: `@blackcube/aurelia-webauthn` (npm) for Aurelia 2.

## Tests

- Jest, ES modules (`--experimental-vm-modules`, `ts-jest` `useESM`), `tests/*.spec.ts`, one file after the other (`maxWorkers: 1`: several drop and create the same sample tables); `.env` read by `node --env-file-if-exists`. On 2026-12-21: `webauthn.spec` 7, `passkey-challenges.spec` 6, `passkey.spec` 4, `passkey-ceremonies.spec` 7, `passkey-guard.spec` 7, `passkey-devices-refresh.spec` 3 — 6 suites, 34 tests. No mock.
- MySQL: `DB_URL`, `DB_TABLE_PREFIX` (`nestWebauthn_`) in `.env` (gitignored, `.env.example`); the sample statements of `samples/*.sql` are played again at each run (`tests/support/database-helper.ts`, `createSampleTable()`).
- Redis: `REDIS_URL`; a new cache-manager cache on `createKeyv()` per step (`tests/support/cache-helper.ts`), so a challenge is only found if the store outlives the instance.
- Reference: `tests/support/reference-ceremonies.data.json`, the constants of `tests/Support/ReferenceCeremonies.php` of `blackcube/webauthn` exported as JSON (`RP_ID` `webauthn.test`, `ORIGIN` `https://webauthn.test`, `USER_ID` `42`, `ES256`, `RS256`, `EDDSA`, `ALL`), loaded by `tests/support/reference-ceremonies.ts`.
- `tests/support/reference-passkey-challenges.ts` extends `PasskeyChallenges` with `keep()`: puts the fixed reference challenges in Redis, with their owner and user handle for an enrolment. `tests/support/reference-passkeys.ts` stores the reference keys with the sample `Passkey`.
- `@blackcube/nestjs-webauthn` is mapped to `src/index.ts` for the samples (`jest.config.js` `moduleNameMapper`, `tsconfig.spec.json` `paths`). nest-commander is not loaded by the tests: Jest refuses its `require()` of the ES module `@nestjs/common` (a cycle); Node loads it, and the command was measured with the built `dist/` (see `devices.md`).

```bash
npm install
npm test
npm run build
```

A reference ceremony is a measurement: never edit one to make a test pass.
