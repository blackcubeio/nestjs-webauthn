# nestjs-webauthn — Extension

The package is built to be extended, not configured: nothing is `final`, members are `protected`, the application writes the classes that know its users.

## What the application extends

| Class | Must implement | Can override |
|---|---|---|
| `AbstractPasskey` | `ownerIdColumn()`, `getOwnerId()`, `setOwnerId()`, the owner property | `tableName()`, more columns and their accessors |
| `AbstractPasskeyCeremonies` | `getPasskeyClass()` | every route method (`enrolOptions()`, `enrol()`, `passkeys()`, `remove()`, `loginOptions()`, `verify()`: other body shape, more checks), `transportsOf()`; provide the class in the module of the application |
| `AbstractPasskeyGuard` | `refuse()` | `withPasskey()` (other attribute), `PASSKEY_ATTRIBUTE`, the constructor (typed with the concrete `PasskeyCeremonies`, inject what `refuse()` needs, pass the ceremonies to `super()`) |
| `PasskeyDevice` | | `tableName()`, more columns |
| `PasskeyDevicesRefresh` | | `getPasskeyDeviceClass()` (its own `PasskeyDevice`), `readRegistry()` (another registry), `cleanIcons()`, `writeIcon()`, `saveDevices()`; provide it under `PasskeyDevicesRefresh` in the module of the command line |
| `RefreshDevicesCommand` | | `run()` (other output) |
| `PasskeyChallenges` | | `CACHE_KEY_PREFIX` (read on the class of the instance, `src/passkey-challenges.ts:75`), `buildCacheKey()`, `issue()`, `take()`; `cache` and `webauthnConfig` are protected (the tests add `keep()` this way) |
| `Webauthn` | | `getCreationOptions()`, `getRequestOptions()`, `verifyRegistration()`, `verifyAuthentication()`, `ALGORITHMS` |
| `WebauthnConfig` | | the getters (e.g. several origins from one setting), `hostOf()` (another header behind a proxy) |

A class extended in the application is provided under the package class (`{ provide: Webauthn, useClass: MyWebauthn }`) to replace it everywhere.

## Changing the package

In this order:

1. A change of the JSON contract (option fields, body `{challenge, credential}`, base64url) is a change of `blackcube/webauthn` and of the browser side too: the PHP is the pilot.
2. Change `src/`.
3. `npm test`: every reference ceremony is still accepted, every reference refusal still refused; new ceremonies come from `tests/Support/capture.cjs` of `blackcube/webauthn`, exported again, never by hand.
4. Document it in the page of `docs/` and the part of `llm-doc/` it belongs to, and in `README.md` if the table of topics changes; the docs of `blackcube/webauthn` follow the same change.

Conventions of the existing code to copy: `async`/`await` with `try`/`catch`, one exit per method (a result variable, one `return`), explicit comparisons (`=== true`, `!== null`), arrays and objects developed one entry per line, `Logger` of the class, several writes in a `beginTransaction()`/`commit()`/`rollBack()`, a docblock that states the rule.

## Not extensible

| Element | Reason |
|---|---|
| encoding | base64url without padding, the browser API and the stored columns depend on it |
| the challenge compared | always the server's copy, taken once |
| routes, controllers, tables created | none in the package: the application's; the package gives the code each controller method calls |
| the owner type | `number \| string` in the contract; the column is the application's |
