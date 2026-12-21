# nestjs-webauthn — Passkeys

## IPasskey

`interface IPasskey` (`src/webauthn.interfaces.ts:60-87`).

| Member | Note |
|---|---|
| `getOwnerId(): number \| string`, `setOwnerId(number \| string)` | `:61-62`; the application's column |
| get/set `Id`, `Name`, `Type`, `AttestationType`, `Aaguid` (`string \| null`), `CredentialPublicKey`, `UserHandle`, `Counter` (`number`), `Transports` (`string`) | one per column |
| `isActive()`, `setActive(boolean)` | |
| `getDateCreate()`, `getDateUpdate(): Date \| null` | no setter: set by events |
| `save(): Promise<void>`, `delete(): Promise<number>` | the model of `@blackcube/active-record` |

## AbstractPasskey

`abstract class AbstractPasskey extends MagicActiveRecord implements IPasskey` (`src/abstract-passkey.ts:13`), on `@blackcube/active-record`.

- Properties `protected`, defaults `name ''`, `type ''`, `attestationType ''`, `aaguid null`, `credentialPublicKey ''`, `userHandle ''`, `counter 0`, `transports ''`, `active true`; `id` undefined until set, so it is not written (`:14-23`).
- Dates: `@DefaultDateTimeOnInsert()` on `dateCreate`, `@DefaultDateTimeOnInsert() @SetDateTimeOnUpdate()` on `dateUpdate` (`:25-30`). On the PROPERTIES: `@blackcube/active-record` keeps the handlers declared on a property for the classes that extend it, not those declared on a class (`event-handlers.decorator.ts`, `eventHandlerProviders()`).
- `static getById(id): Promise<TPasskey | null>`: `query().andWhere({id}).one()`, `instanceof this` (`:35-45`).
- `static queryByOwnerId(ownerId): ActiveQuery<TPasskey>`: `query().andWhere({[ownerIdColumn()]: ownerId})`, not executed (`:51-56`). TypeScript has no abstract static: the owner column comes from the abstract `ownerIdColumn()` of the application, read on `new this()`.
- `tableName()`: `'{{%passkeys}}'` (`:58-60`).
- Abstract: `ownerIdColumn()`, `getOwnerId()`, `setOwnerId()` (`:63-67`), and the owner property.

Measured on MySQL (`tests/passkey.spec.ts`): `active bit(1)` is read back as `true`, `dateCreate` as a `Date`; the rows written are the ones `blackcube/webauthn` writes for the same reference keys.

## Sample model (samples/passkey.ts)

`class Passkey extends AbstractPasskey`, `protected userId?: number`, `ownerIdColumn()` → `'userId'`, `getOwnerId()` → `userId ?? 0`, `setOwnerId()` → `Number(ownerId)`. Other owners: `administratorId`, a uuid typed `string`.

## Sample table (samples/passkeys.sql)

The DDL the migration of `blackcube/webauthn` produces on MySQL (`SHOW CREATE TABLE`, 2026-12-21):

| Column | Definition |
|---|---|
| `id` | `varchar(255) NOT NULL`, `PRIMARY KEY` |
| `name` | `varchar(255) NOT NULL` |
| `userId` | `bigint NOT NULL` — the owner, no foreign key in the sample |
| `type`, `attestationType` | `varchar(255) NOT NULL` |
| `aaguid` | `varchar(36) DEFAULT NULL`, no foreign key |
| `credentialPublicKey` | `text NOT NULL` |
| `userHandle` | `varchar(255) NOT NULL` |
| `counter` | `int NOT NULL DEFAULT 0` |
| `transports` | `varchar(255) NOT NULL DEFAULT ''` |
| `active` | `bit(1) NOT NULL DEFAULT b'1'` |
| `dateCreate` / `dateUpdate` | `datetime NOT NULL` / `datetime DEFAULT NULL` |

Indexes `passkeys__userId_idx`, `passkeys__userHandle_idx`, `passkeys__aaguid_idx`. Not played by the package.

## Rules for the application

- Remove a passkey only after `getOwnerId()` equals the signed-in user (same type: the sample answers `number`): the id is not a secret.
- `active = false` refuses the login (`AbstractPasskeyCeremonies.verify()`, `src/abstract-passkey-ceremonies.ts:165`); deleting the row does too.
- Columns hold base64url without padding, as the JSON contract; `transports` joined by `,`.
