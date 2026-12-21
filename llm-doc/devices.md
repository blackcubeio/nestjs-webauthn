# nestjs-webauthn — Devices

## Registry

`external-data/combined_aaguid.json`: `{"<aaguid>": {"name": string, "icon_light": data URI | null, "icon_dark": data URI | null}}`, 321 entries; the same bytes as `src/ExternalData/combined_aaguid.json` of `blackcube/webauthn` (`cmp`). Shipped in the package (`package.json` `files`); read at `../external-data/combined_aaguid.json` from the module (`import.meta.url`, which Rollup turns into `__filename` in the CommonJS build).

## PasskeyDevicesRefresh

`class PasskeyDevicesRefresh` (`src/passkey-devices-refresh.ts:39`), `@Injectable()`, no nest-commander. `refresh(path): Promise<IRefreshResult | null>` (`:48-81`).

| Step | Method | Line |
|---|---|---|
| create the directory if missing (`mkdir` recursive); `null` if it is not a writable directory | `isWritableDirectory()` | `:93-109` |
| delete files matching `ICON_FILE_PATTERN` (`<aaguid>_<light\|dark>.<svg\|png>`), nothing else | `cleanIcons()` | `:123-135` |
| read the registry (`JSON.parse`) | `readRegistry()` | `:114-118` |
| decode each data URI (base64 checked by a pattern), write `<aaguid>_<variant>.<svg\|png>`, answer the file name or `null` | `writeIcon()` | `:140-160` |
| in one transaction: delete rows absent from the registry, insert or update the others | `saveDevices()` | `:165-201` |
| answer `{removedIcons, writtenIcons, savedDevices, removedDevices}` | `refresh()` | `:72-77` |

`getPasskeyDeviceClass()` (`:86-88`) answers `PasskeyDevice`: the class created and queried.

## RefreshDevicesCommand

`class RefreshDevicesCommand extends CommandRunner` of nest-commander (`src/refresh-devices.command.ts:20`), `@Command({name: 'webauthn:refreshDevices', arguments: '<path>'})` (`:15-19`), from `@blackcube/nestjs-webauthn/command` only (`src/command.ts`). `run()` (`:29-40`): `refresh(path)`; `null` → error `The directory … cannot be written`, `process.exitCode = 1`; else logs `Icons removed: n, icons written: n` and `Devices saved: n, devices removed: n`.

Measured on 2026-12-21 with nest-commander `CommandFactory.run()` and the built `dist/`: a directory → exit 0, 636 icons written, 321 devices saved, a second run removes and writes the 636 again; a path that is a file → exit 1.

## PasskeyDevice

`class PasskeyDevice extends MagicActiveRecord` (`src/passkey-device.ts:9`): `aaguid`, `name`, `iconLight` (`string | null`), `iconDark` (`string | null`), dates by property decorators; `static getByAaguid(aaguid): Promise<TPasskeyDevice | null>` (`:25-35`); `tableName()` `'{{%passkeyDevices}}'` (`:37-39`).

## Sample table (samples/passkey-devices.sql)

`aaguid varchar(36) NOT NULL PRIMARY KEY`, `name varchar(255) NOT NULL`, `iconLight varchar(255) DEFAULT NULL`, `iconDark varchar(255) DEFAULT NULL`, `dateCreate datetime NOT NULL`, `dateUpdate datetime DEFAULT NULL` — the DDL of `blackcube/webauthn` on MySQL.

## Display

`passkey.getAaguid()` → `PasskeyDevice.getByAaguid()` → `getName()`, `getIconLight()`/`getIconDark()` = file names in the directory given to the command; the application builds the URL or reads the file. Unknown AAGUID: no device, the passkey still signs in.

## Tests (tests/passkey-devices-refresh.spec.ts, 3 tests)

Run into `tests/output/passkeyDevices`: 321 rows, 636 icon files, each identical to the bytes of the registry, `null` where the registry has none; a row and an icon absent from the registry are removed, `notes.txt` is kept, `removedDevices` is 1; a path that is a file answers `null`.
