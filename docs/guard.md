# The login guard

`AbstractPasskeyGuard` is a NestJS guard (`CanActivate`). Set on the handler of the application that signs a user in,
it verifies the login with the ceremonies of the application; the handler only signs in the owner of the passkey it
receives. A guard, not a middleware: it is where NestJS authenticates. It reads the request of HTTP (`switchToHttp()`).

```typescript
@Post('auth/passkeys/token')
@UseGuards(PasskeyGuard)
signIn(@Req() request: { passkey: Passkey }): Promise<ISession> {
    …
}
```

## What it does

The body is `{challenge, credential}`: the challenge of the login options, and what `navigator.credentials.get()`
returned, in its JSON form. The body parser of NestJS reads a JSON body.

1. calls `verify(request.body, request)` of the ceremonies (see [ceremonies.md](ceremonies.md)): the challenge taken
   once, the passkey found and active, the signature verified, the new counter saved;
2. lets the request through, the passkey in `request.passkey`.

A refused login is answered by `refuse()`, with no difference between the causes: telling them apart would tell a
stranger which keys exist. The cause is logged by the ceremonies.

## What the application writes

One method, and the constructor:

```typescript
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AbstractPasskeyGuard, type IPasskeyLoginRequest } from '@blackcube/nestjs-webauthn';
import { PasskeyCeremonies } from './passkey-ceremonies';

@Injectable()
export class PasskeyGuard extends AbstractPasskeyGuard {
    constructor(passkeyCeremonies: PasskeyCeremonies) {
        super(passkeyCeremonies);
    }

    protected refuse(request: IPasskeyLoginRequest): never {
        throw new UnauthorizedException();
    }
}
```

The constructor is the application's: it takes its `PasskeyCeremonies`, the class NestJS injects (the parent only
knows the abstract one), and what its `refuse()` needs (a translator, a logger of its own…). The module of the
application provides both: `providers: [PasskeyCeremonies, PasskeyGuard]`.

## The handler

```typescript
signIn(@Req() request: { passkey: Passkey }): Promise<ISession> {
    const userId = request.passkey.getOwnerId();
    // the session or the token of the application; a blocked owner is refused here
}
```

## Changing a step

| Member | Default |
|---|---|
| `withPasskey(request, passkey): void` | `request.passkey` |
| `PASSKEY_ATTRIBUTE` | `'passkey'` |
| `passkeyCeremonies` | what the constructor received |

A body of another shape (a form field, other names) is read by overriding `verify()` in the ceremonies of the
application.
