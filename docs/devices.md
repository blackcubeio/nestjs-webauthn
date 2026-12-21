# Devices

The authenticator announces its model at enrolment: the AAGUID, stored in `passkeys.aaguid`. The community registry of
AAGUIDs gives the name and the icons of each model; the package ships it in `external-data/combined_aaguid.json` (321
models), the same file as `blackcube/webauthn`. `PasskeyDevicesRefresh`, run by the command
`webauthn:refreshDevices`, turns it into files and rows the application can serve.

## The command

```bash
node cli.js webauthn:refreshDevices /path/to/icons
```

The command is a `CommandRunner` of nest-commander, imported from `@blackcube/nestjs-webauthn/command`: the root of the
package does not load nest-commander. The module of the command line of the application provides it, with
`PasskeyDevicesRefresh` and the connection of `@blackcube/active-record`:

```typescript
import { PasskeyDevicesRefresh } from '@blackcube/nestjs-webauthn';
import { RefreshDevicesCommand } from '@blackcube/nestjs-webauthn/command';

@Module({
    providers: [
        PasskeyDevicesRefresh,
        RefreshDevicesCommand,
    ],
})
export class CliModule {}
```

The argument is the directory where the icons are written; it is created when missing. A path that is a file, or a
directory that cannot be written, fails with a message and the exit code 1.

1. removes, in the directory, the files named `<aaguid>_<light|dark>.<svg|png>`, and only them: the other files stay;
2. writes the icons of the registry under these names, SVG or PNG as the registry gives them (636 files);
3. saves the models in `passkeyDevices`, in one transaction, and removes the ones gone from the registry.

Run it after the migration, and again when the package brings a new registry. The directory is the application's
choice: a public directory served as it is, or a storage the application reads from. An application without command
line calls `PasskeyDevicesRefresh.refresh(path)` itself: it answers what it did, or `null` when the directory cannot be
written.

## The table

| Column | Type | Content |
|---|---|---|
| `aaguid` | string(36), primary key | the model |
| `name` | string | its name, as the registry gives it |
| `iconLight`, `iconDark` | string, null | the file written in the directory, `null` when the registry has no icon |
| `dateCreate`, `dateUpdate` | datetime | set by the model |

`samples/passkey-devices.sql` creates it.

## Showing the model of a passkey

```typescript
let passkeyDevice: PasskeyDevice | null = null;

if (passkey.getAaguid() !== null) {
    passkeyDevice = await PasskeyDevice.getByAaguid(passkey.getAaguid() as string);
}
const deviceName = passkeyDevice?.getName();
const deviceIconLight = passkeyDevice?.getIconLight();   // a file name in the directory given to the command
```

An AAGUID unknown to the registry is no error: the passkey works, its model has no name. A model added to the
registry later names the passkeys already enrolled, since the AAGUID is resolved when it is shown.

## Another model class

`PasskeyDevicesRefresh.getPasskeyDeviceClass()` answers `PasskeyDevice`. An application with its own class (another
table name, more columns) extends `PasskeyDevice`, extends `PasskeyDevicesRefresh` to answer its class, and provides it
under `PasskeyDevicesRefresh` in the module of its command line.
