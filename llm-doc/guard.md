# nestjs-webauthn — Login guard

`abstract class AbstractPasskeyGuard implements CanActivate` (`src/abstract-passkey.guard.ts:23`), `@Injectable()`. The NestJS form of the `AbstractPasskeyMiddleware` of `blackcube/webauthn`.

## Constructor

`(passkeyCeremonies: AbstractPasskeyCeremonies)`, `protected readonly` (`:26-29`). The parameter type is abstract, not a provider: the subclass declares a constructor typed with the concrete `PasskeyCeremonies` of the application, which NestJS injects (measured: `Test.createTestingModule` with `CacheModule`, `WebauthnModule.forRoot()` and `providers: [PasskeyCeremonies, PasskeyGuard]` builds the sample `PasskeyGuard`, `tests/passkey-guard.spec.ts`).

## canActivate() (`:31-42`)

`context.switchToHttp().getRequest()`; `passkeyCeremonies.verify(request.body as ILoginBody, request)` (see `ceremonies.md`); `null` → `refuse(request)` (throws); else `withPasskey(request, passkey)`; answers `true`. One exit. The causes of a refusal are logged by the ceremonies.

## Abstract

| Method | Contract |
|---|---|
| `refuse(request): never` | `:56`; throws one exception for every cause |

## Attribute

`withPasskey()` (`:47-51`): `request[PASSKEY_ATTRIBUTE] = passkey`, `PASSKEY_ATTRIBUTE = 'passkey'` (`:24`, read on the class of the instance). The handler reads `request.passkey` and signs in `getOwnerId()`; a blocked owner is refused there.

## Sample (samples/passkey.guard.ts)

Constructor `(passkeyCeremonies: PasskeyCeremonies)`, forwards the ceremonies to `super()` (`:11-13`); `refuse()` → `throw new UnauthorizedException()` (`:15-17`).

## Route

```typescript
@Post('auth/passkeys/token')
@UseGuards(PasskeyGuard)
signIn(@Req() request: { passkey: Passkey }) { … }
```

The body parser of NestJS reads the JSON body. Without the guard, the sign-in handler calls `verify()` itself.

## Tests (tests/passkey-guard.spec.ts, 7 tests)

The guard built by NestJS lets a reference login through; the 3 reference logins pass with the passkey of owner 42, counter saved at 2; refused with `UnauthorizedException` and no `request.passkey`: a replayed challenge, a challenge never issued, an inactive passkey, an altered signature (counter stays 1), an empty body. The guard is run on an `ExecutionContextHost` of `@nestjs/core`, as NestJS runs it.
