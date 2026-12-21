# The login guard

`AbstractPasskeyGuard` is a NestJS guard (`CanActivate`). Set on the handler of the application that signs a user in,
it verifies the login; the handler only signs in the owner of the passkey it receives. A guard, not a middleware: it is
where NestJS authenticates. It reads the request of HTTP (`switchToHttp()`).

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

1. takes the challenge from the cache (`ChallengePurpose.LOGIN`): it serves once;
2. finds the passkey with `getPasskey(credential.id)`;
3. refuses a passkey that is unknown or inactive;
4. verifies the signature against the public key and the counter of the passkey;
5. saves the new counter;
6. lets the request through, the passkey in `request.passkey`.

Anything wrong at any step is answered by `refuse()`, with no difference between the causes: telling them apart would
tell a stranger which keys exist. The cause is logged as a warning.

## What the application writes

Two methods:

```typescript
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AbstractPasskeyGuard, type IPasskey, type IPasskeyLoginRequest } from '@blackcube/nestjs-webauthn';
import { Passkey } from './passkey';

@Injectable()
export class PasskeyGuard extends AbstractPasskeyGuard {
    protected async getPasskey(credentialId: string): Promise<IPasskey | null> {
        return await Passkey.getById(credentialId);
    }

    protected refuse(request: IPasskeyLoginRequest): never {
        throw new UnauthorizedException();
    }
}
```

The constructor is the application's: it receives `Webauthn` and `PasskeyChallenges` and passes them to `super()`,
with what its `refuse()` needs (a translator, a logger of its own…). `getPasskey()` is where an inactive owner is
refused too: answer `null` for a passkey whose user is blocked.

## The handler

```typescript
signIn(@Req() request: { passkey: Passkey }): Promise<ISession> {
    const userId = request.passkey.getOwnerId();
    // the session or the token of the application
}
```

## Changing a step

Every step is `protected`:

| Member | Default |
|---|---|
| `verify(request): Promise<IPasskey \| null>` | steps 1 to 5; `null` refuses |
| `withPasskey(request, passkey): void` | `request.passkey` |
| `PASSKEY_ATTRIBUTE` | `'passkey'` |
| `webauthn`, `passkeyChallenges`, `logger` | what the constructor received |

A body of another shape (a form field, other names) is read by overriding `verify()`.
