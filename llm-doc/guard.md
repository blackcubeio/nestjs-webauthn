# nestjs-webauthn — Login guard

`abstract class AbstractPasskeyGuard implements CanActivate` (`src/abstract-passkey.guard.ts:25`), `@Injectable()`. The NestJS form of the `AbstractPasskeyMiddleware` of `blackcube/webauthn`.

## Constructor

`(webauthn: Webauthn, passkeyChallenges: PasskeyChallenges)`, both `protected readonly` (`:30-34`); `logger` = `Logger` of `AbstractPasskeyGuard`. NestJS injects them into a subclass that declares no constructor (measured: `Test.createTestingModule` with `CacheModule` and `WebauthnModule.forRoot()` builds the sample `PasskeyGuard`, `tests/passkey-guard.spec.ts`).

## canActivate() (`:36-47`)

`context.switchToHttp().getRequest()`; `verify(request)`; `null` → `refuse(request)` (throws); else `withPasskey(request, passkey)`; answers `true`. One exit.

## verify() (`:52-95`)

| Step | Line | Refusal log (warning) |
|---|---|---|
| `request.body`; needs `challenge` string, `credential` object with string `id` | `:54-59` | `Passkey login refused: the body carries no challenge and credential` |
| `take(challenge, ChallengePurpose.LOGIN)` | `:61-64` | `Passkey login refused: no pending challenge` |
| `getPasskey(credential.id)` (only when a challenge was pending) | `:66` | |
| `null` or `isActive() === false` | `:68-69` | `Passkey login refused: unknown or inactive passkey <id>` |
| `createCredentialRecord()` from the columns (transports split on `,`, `''` → `[]`), `verifyAuthentication(credential, challenge, record, request)` | `:71-83` | logged by `Webauthn` (`WebAuthn login refused: …`) |
| `setCounter(info.newCounter)`, `save()` | `:85-88` | |

Answers the passkey, or `null`. The challenge is consumed before the passkey is read: a refused login cannot be retried with the same challenge.

## Abstract

| Method | Contract |
|---|---|
| `getPasskey(credentialId): Promise<IPasskey \| null>` | `:109`; the application's model; `null` refuses (also the place to refuse a blocked owner) |
| `refuse(request): never` | `:114`; throws one exception for every cause |

## Attribute

`withPasskey()` (`:100-104`): `request[PASSKEY_ATTRIBUTE] = passkey`, `PASSKEY_ATTRIBUTE = 'passkey'` (`:26`, read on the class of the instance). The handler reads `request.passkey` and signs in `getOwnerId()`.

## Sample (samples/passkey.guard.ts)

No constructor: the parent's, injected by NestJS. `getPasskey()` → `Passkey.getById()`; `refuse()` → `throw new UnauthorizedException()`.

## Route

```typescript
@Post('auth/passkeys/token')
@UseGuards(PasskeyGuard)
signIn(@Req() request: { passkey: Passkey }) { … }
```

## Tests (tests/passkey-guard.spec.ts, 7 tests)

The guard built by NestJS lets a reference login through; the 3 reference logins pass with the passkey of owner 42, counter saved at 2; refused with `UnauthorizedException` and no `request.passkey`: a replayed challenge, a challenge never issued, an inactive passkey, an altered signature (counter stays 1), an empty body. The guard is run on an `ExecutionContextHost` of `@nestjs/core`, as NestJS runs it.
