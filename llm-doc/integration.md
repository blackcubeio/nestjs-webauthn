# nestjs-webauthn — Integration

## Split

- Package: `Webauthn`, `WebauthnConfig`, `PasskeyChallenges`, `WebauthnModule`, the passkey contract and abstract model, the abstract login guard, `PasskeyDevice`, `PasskeyDevicesRefresh`, the command, the registry, the samples. No route, no controller, no table created, no user model.
- Application: the options, a `CacheModule` on a shared store, the tables and models copied from `samples/` (owner column, foreign key to its users), the connection of `@blackcube/active-record`, its `PasskeyGuard`, its handlers (enrolment options and completion, login options, sign-in after the guard, list and removal), the session or token, running `webauthn:refreshDevices`.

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

| Route | Handler of the application |
|---|---|
| `POST /account/passkeys/challenge` (signed in) | `issue(ENROL, userId)` + `getCreationOptions()` |
| `POST /account/passkeys` (signed in), body `{challenge, name, credential}` | `take(ENROL)` + owner check + `verifyRegistration()` + new `Passkey` |
| `GET /account/passkeys` (signed in) | `Passkey.queryByOwnerId(userId)` |
| `DELETE /account/passkeys/:id` (signed in) | `getById()` + owner check + `delete()` |
| `POST /auth/passkeys/challenge` | `issue(LOGIN)` + `getRequestOptions()` |
| `POST /auth/passkeys/token`, body `{challenge, credential}` | `@UseGuards(PasskeyGuard)` then the sign-in handler reading `request.passkey` |

The browser side decodes the base64url fields into the native options and posts back the credential in base64url: `@blackcube/aurelia-webauthn` (npm) for Aurelia 2.

## Tests

- Jest, ES modules (`--experimental-vm-modules`, `ts-jest` `useESM`), `tests/*.spec.ts`, one file after the other (`maxWorkers: 1`: several drop and create the same sample tables); `.env` read by `node --env-file-if-exists`. On 2026-12-21: `webauthn.spec` 7, `passkey-challenges.spec` 6, `passkey.spec` 4, `passkey-guard.spec` 7, `passkey-devices-refresh.spec` 3 — 27 tests. No mock.
- MySQL: `DB_URL`, `DB_TABLE_PREFIX` (`nestWebauthn_`) in `.env` (gitignored, `.env.example`); the sample statements of `samples/*.sql` are played again at each run (`tests/support/database-helper.ts`, `createSampleTable()`).
- Redis: `REDIS_URL`; a new cache-manager cache on `createKeyv()` per step (`tests/support/cache-helper.ts`), so a challenge is only found if the store outlives the instance.
- Reference: `tests/support/reference-ceremonies.data.json`, the constants of `tests/Support/ReferenceCeremonies.php` of `blackcube/webauthn` exported as JSON (`RP_ID` `webauthn.test`, `ORIGIN` `https://webauthn.test`, `USER_ID` `42`, `ES256`, `RS256`, `EDDSA`, `ALL`), loaded by `tests/support/reference-ceremonies.ts`.
- `tests/support/reference-passkey-challenges.ts` extends `PasskeyChallenges` with `keep()`: puts the fixed reference challenges in Redis. `tests/support/reference-passkeys.ts` stores the reference keys with the sample `Passkey`.
- `@blackcube/nestjs-webauthn` is mapped to `src/index.ts` for the samples (`jest.config.js` `moduleNameMapper`, `tsconfig.spec.json` `paths`). nest-commander is not loaded by the tests: Jest refuses its `require()` of the ES module `@nestjs/common` (a cycle); Node loads it, and the command was measured with the built `dist/` (see `devices.md`).

```bash
npm install
npm test
npm run build
```

A reference ceremony is a measurement: never edit one to make a test pass.
