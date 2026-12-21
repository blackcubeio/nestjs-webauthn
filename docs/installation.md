# Installation

## npm

```bash
npm install @blackcube/nestjs-webauthn @nestjs/cache-manager cache-manager
```

Depends on `@simplewebauthn/server` (the verification) and `@blackcube/active-record` (the models and their dates).
Peer dependencies: `@nestjs/common`, `@nestjs/cache-manager` and `cache-manager` (the challenges), `nest-commander`
(the command, optional: only `@blackcube/nestjs-webauthn/command` loads it).

## The module

`WebauthnModule` gives the application `WebauthnConfig`, `Webauthn` and `PasskeyChallenges`, global, built once:

```typescript
import { CacheModule } from '@nestjs/cache-manager';
import { createKeyv } from '@keyv/redis';
import { WebauthnModule } from '@blackcube/nestjs-webauthn';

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

From the configuration of the application:

```typescript
WebauthnModule.forRootAsync({
    inject: [ConfigService],
    useFactory: (configService: ConfigService) => ({
        rpId: configService.get('WEBAUTHN_RP_ID'),
        origin: configService.get('WEBAUTHN_ORIGIN'),
    }),
}),
```

## Options

| Option | Default | Role |
|---|---|---|
| `rpId` | the host of the request, else `localhost` | the relying party identifier: a passkey only works on this domain and its subdomains |
| `origin` | scheme, host and port of the request, else `https://<rpId>` | compared with the origin the browser signed |
| `timeout` | `60000` | the time the authenticator leaves to the user, in milliseconds |
| `challengeLength` | `32` | the number of random bytes of a challenge |
| `challengeTtl` | `120` | how long an issued challenge waits for its ceremony, in seconds |

Behind a proxy, the request may not carry the public host: set `rpId` and `origin`.

## The cache

`PasskeyChallenges` keeps the challenges in the `CACHE_MANAGER` of `@nestjs/cache-manager`. A challenge is issued by
one request and taken by the next one: the store must outlive the request and be shared by the instances of the
application. The store of `CacheModule` without `stores` is the memory of the process: a challenge is lost at a
restart, and not found when the next request reaches another instance. Give it a shared store, Redis
(`@keyv/redis`) or a database.

## The samples

The package creates no table and declares no model of the application. `samples/` holds what to copy:

| File | Copy to | Change |
|---|---|---|
| `samples/passkeys.sql` | the migrations of the application | the owner column (`userId bigint` here), its foreign key towards the users table |
| `samples/passkey-devices.sql` | the migrations of the application | nothing |
| `samples/passkey.ts` | the models of the application | the owner column, see [passkeys.md](passkeys.md) |
| `samples/passkey-ceremonies.ts` | the services of the application | the passkey class, see [ceremonies.md](ceremonies.md) |
| `samples/passkey.guard.ts` | the guards of the application | how to refuse, see [guard.md](guard.md) |

The tables are the ones the migrations of `blackcube/webauthn` create on MySQL: a Yii3 application and a NestJS one
read the same rows. The models use the connection of `@blackcube/active-record` (`ConnectionProvider.set()`).

## Tests

```bash
npm install
npm test
```

The tests need, in a `.env` at the root (not committed, see `.env.example`):

| What | Where |
|---|---|
| a MySQL test database | `DB_URL` (`mysql://login:password@host:port/databaseName`) and `DB_TABLE_PREFIX` (`nestWebauthn_`); the sample tables are dropped and created again at each run |
| a Redis | `REDIS_URL` (`redis://127.0.0.1:6379`) |

| Reference | Cases |
|---|---|
| `tests/support/reference-ceremonies.data.json` | the ceremonies of `blackcube/webauthn` (`tests/Support/ReferenceCeremonies.php`), exported as JSON: an enrolment then a login for ES256, RS256 and EdDSA, captured with the virtual authenticator of Chromium and verified by `@simplewebauthn/server`, with the refusals of the reference: another challenge, another origin, another rpId at enrolment; another challenge, another origin, an altered signature, a counter already seen at login |
| `external-data/combined_aaguid.json` | the registry the command imports: 321 models, 636 icons |

A reference ceremony is a measurement: it is never edited to make a test pass. A red test means the TypeScript no
longer agrees with the reference.
