# @blackcube/nestjs-webauthn

Passkeys for NestJS: the code of the passkey routes (enrolment, list, removal, login), single-use challenges kept in
the cache of the application, a passkey model the application extends, a login guard it extends, and a command that
fills the catalogue of authenticator models. The application gives its passkey model, calls the method of each route in
its own controllers, and keeps its users and its session. The NestJS port of `blackcube/webauthn`: the same JSON
contract, the same tables, the same rows.

Documentation: [docs/](docs/index.md) for developers, [llm-doc/](llm-doc/index.md) for LLMs — both shipped in the
package.

## Installation

```bash
npm install @blackcube/nestjs-webauthn @nestjs/cache-manager cache-manager
```

`WebauthnModule` gives `Webauthn`, `WebauthnConfig` and `PasskeyChallenges` to the application; the challenges are
kept in its `CACHE_MANAGER`. The application provides its `PasskeyCeremonies` and its `PasskeyGuard`.

## Usage

Copy the samples into the application: the tables (`samples/passkeys.sql`, `samples/passkey-devices.sql`), the
passkey model (`samples/passkey.ts`), the ceremonies (`samples/passkey-ceremonies.ts`) and the login guard
(`samples/passkey.guard.ts`). Then each controller method calls the method of its route:

```typescript
const creationOptions = await this.passkeyCeremonies.enrolOptions(userId, userHandle, userName, userDisplayName, request);
const passkey = await this.passkeyCeremonies.enrol(userId, body, request);     // null when refused
const passkeys = await this.passkeyCeremonies.passkeys(userId);
const removed = await this.passkeyCeremonies.remove(userId, passkeyId);
const requestOptions = await this.passkeyCeremonies.loginOptions(request);
const verifiedPasskey = await this.passkeyCeremonies.verify(body, request);    // null when refused
```

The login can also be verified by the guard, on the handler that signs in:

```typescript
// the browser posts {challenge, credential}: the guard verifies it, the handler of the application signs in
@Post('auth/passkeys/token')
@UseGuards(PasskeyGuard)
signIn(@Req() request: { passkey: Passkey }): Promise<ISession> {
    const userId = request.passkey.getOwnerId();   // the verified passkey, its counter saved
    // the session or the token of the application
}
```

| Topic | | |
|---|---|---|
| Ceremonies | `AbstractPasskeyCeremonies`, the routes; `Webauthn`, `WebauthnConfig`, `PasskeyChallenges` beneath | [docs/ceremonies.md](docs/ceremonies.md) |
| Passkeys | `IPasskey`, `AbstractPasskey`, the sample table and model | [docs/passkeys.md](docs/passkeys.md) |
| Login guard | `AbstractPasskeyGuard`: the login in front of a handler, what the application writes | [docs/guard.md](docs/guard.md) |
| Devices | `webauthn:refreshDevices <path>`, `PasskeyDevicesRefresh`, `PasskeyDevice`, the AAGUID registry | [docs/devices.md](docs/devices.md) |

## Related packages

| Package | |
|---|---|
| [`blackcube/webauthn`](https://packagist.org/packages/blackcube/webauthn) ([GitHub](https://github.com/blackcubeio/webauthn)) | the same ceremonies for a Yii3 application |
| [`axum-webauthn`](https://crates.io/crates/axum-webauthn) ([GitHub](https://github.com/blackcubeio/axum-webauthn)) | the same ceremonies for an axum application |
| [`@blackcube/aurelia-webauthn`](https://www.npmjs.com/package/@blackcube/aurelia-webauthn) ([GitHub](https://github.com/blackcubeio/aurelia-webauthn)) | the browser side for Aurelia 2: a service and two attributes that run the ceremonies |

## Tests

```bash
npm install
npm test
```

A MySQL test database (tables prefixed `nestWebauthn_`), a local Redis, and the reference ceremonies of
`blackcube/webauthn`, captured with Chromium and verified by `@simplewebauthn/server`; no mock. See
[docs/installation.md](docs/installation.md).

## License

BSD-3-Clause, see [LICENSE.md](LICENSE.md).
