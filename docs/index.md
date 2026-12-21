# Documentation — @blackcube/nestjs-webauthn

A passkey is a key pair kept by an authenticator (the phone, the computer, a security key). At enrolment, the
authenticator creates the pair and gives the public key to the server; at login, it signs a challenge drawn by the
server, and the server checks the signature with the public key it kept. No password crosses the wire.

This package is what a NestJS application adds to offer passkeys: the code of the passkey routes (enrolment, list,
removal, login), the challenges, a passkey model, a login guard, and the catalogue of authenticator models. The
application keeps the rest: its routes and controllers, its users, how it signs a user in. It is the NestJS port of
`blackcube/webauthn`: the same JSON contract, the same tables, the same rows.

## What this package gives you

```
  browser                                          controller of the application → PasskeyCeremonies
  enrolment (signed-in user)
    asks for options                     →  enrolOptions(userId, userHandle, …)   → creation options (JSON)
    navigator.credentials.create()
    posts {challenge, name, credential}  →  enrol(userId, body)                   → a Passkey saved
  list, removal (signed-in user)         →  passkeys(userId), remove(userId, id)
  login
    asks for options                     →  loginOptions()                        → request options (JSON)
    navigator.credentials.get()
    posts {challenge, credential}        →  verify(body), or PasskeyGuard          → the Passkey, counter saved
                                            → session or token of the application
```

## Contents

| File | Topic |
|---|---|
| [installation.md](installation.md) | Install, the module, the options, the cache, the samples, the tests |
| [ceremonies.md](ceremonies.md) | `AbstractPasskeyCeremonies`, the routes; `Webauthn`, `WebauthnConfig`, `PasskeyChallenges` beneath |
| [passkeys.md](passkeys.md) | `IPasskey`, `AbstractPasskey`, the sample table and model |
| [guard.md](guard.md) | `AbstractPasskeyGuard`: the login in front of a handler, what the application writes |
| [devices.md](devices.md) | The command `webauthn:refreshDevices`, `PasskeyDevicesRefresh`, `PasskeyDevice`, showing the model of a passkey |

## When to use what

| You want to… | Use |
|---|---|
| Let a signed-in user add a passkey | `enrolOptions()`, then `enrol()`, of your `PasskeyCeremonies` |
| Let a user sign in with a passkey | `loginOptions()`, then `verify()` or your `PasskeyGuard` on your handler |
| List or remove the passkeys of a user | `passkeys(userId)`, `remove(userId, id)` |
| Show the model of an authenticator | `webauthn:refreshDevices <path>` once, then `PasskeyDevice.getByAaguid(passkey.getAaguid())` |
| Change a step | extend the class: every member is `protected`, nothing is `final` |

## Conventions

- **The package writes the routes, the application routes them.** The package declares no route and no controller:
  each controller method of the application calls the method of its route and answers what it wants; the paths in
  these pages are examples.
- **Bytes travel in base64url**, without padding: challenges, credential ids, public keys, user handles. These are also
  the values stored in the table.
- **The challenge is the server's copy.** A verification takes the challenge from the cache, never the one the browser
  announces; it is removed at its first presentation, verified or not.
- **`null` is "refused".** `enrol()`, `verify()`, `verifyRegistration()`, `verifyAuthentication()`, `take()` answer
  `null`, never throw for a wrong ceremony; the reason goes to the log.
- **Same answers as the reference.** The tests replay the ceremonies `blackcube/webauthn` is tested on, captured with
  Chromium and verified by `@simplewebauthn/server`: what it accepts is accepted, what it refuses is refused.
