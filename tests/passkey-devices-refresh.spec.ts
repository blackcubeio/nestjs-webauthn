import 'reflect-metadata';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ConnectionProvider } from '@blackcube/active-record';
import type { Connection } from '@blackcube/query';
import { PasskeyDevice } from '../src/passkey-device';
import { type IRegistryEntry, PasskeyDevicesRefresh } from '../src/passkey-devices-refresh';
import { createSampleTable, dbDescribe, testConnection } from './support/database-helper';

/**
 * THE CATALOGUE of blackcube/webauthn — the tests of its `RefreshDevicesCest`, on `PasskeyDevicesRefresh`, the work
 * of the command `webauthn:refreshDevices`: the registry shipped in the package imported in the sample table, its
 * icons written byte for byte, what is gone removed, the other files kept. A real database, no mock.
 */

const REGISTRY_DEVICES = 321;
const REGISTRY_ICONS = 636;
const ICON_FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_(light|dark)\.(svg|png)$/;

function getIconDirectory(): string {
    const iconDirectory = fileURLToPath(new URL('./output/passkeyDevices', import.meta.url));

    if (existsSync(iconDirectory) === false) {
        mkdirSync(iconDirectory, { recursive: true });
    }

    return iconDirectory;
}

function listIcons(iconDirectory: string): string[] {
    return readdirSync(iconDirectory).filter((fileName) => ICON_FILE_PATTERN.test(fileName) === true);
}

/** The icon of the registry is the file the model names, byte for byte; no icon in the registry, no file named. */
function expectIcon(iconDirectory: string, dataUri: string | null | undefined, iconFileName: string | null): void {
    if (dataUri === undefined || dataUri === null || dataUri === '') {
        expect(iconFileName).toBeNull();
    } else {
        const iconBytes = Buffer.from(dataUri.slice(dataUri.indexOf(',') + 1), 'base64');

        expect(iconFileName).not.toBeNull();
        expect(readFileSync(`${iconDirectory}/${iconFileName}`).equals(iconBytes)).toBe(true);
    }
}

dbDescribe('PasskeyDevicesRefresh', () => {
    let connection: Connection;

    beforeAll(async () => {
        connection = testConnection();
        ConnectionProvider.set(connection);
        await createSampleTable(connection, 'passkey-devices.sql', 'passkeyDevices');
    });

    afterAll(async () => {
        await connection.close();
    });

    it('imports the registry: the models, and their icons byte for byte', async () => {
        const iconDirectory = getIconDirectory();
        const registry = JSON.parse(readFileSync(fileURLToPath(new URL('../external-data/combined_aaguid.json', import.meta.url)), 'utf8')) as Record<string, IRegistryEntry>;

        const refreshResult = await new PasskeyDevicesRefresh().refresh(iconDirectory);

        expect(refreshResult?.savedDevices).toBe(REGISTRY_DEVICES);
        expect(Number(await PasskeyDevice.query().count())).toBe(REGISTRY_DEVICES);
        expect(listIcons(iconDirectory)).toHaveLength(REGISTRY_ICONS);
        for (const [aaguid, registryEntry] of Object.entries(registry)) {
            const passkeyDevice = await PasskeyDevice.getByAaguid(aaguid);

            expect(passkeyDevice).toBeInstanceOf(PasskeyDevice);
            expect(passkeyDevice?.getName()).toBe(registryEntry.name);
            expectIcon(iconDirectory, registryEntry.icon_light, passkeyDevice?.getIconLight() ?? null);
            expectIcon(iconDirectory, registryEntry.icon_dark, passkeyDevice?.getIconDark() ?? null);
        }
    });

    it('removes the models gone from the registry and their icons, keeps the other files', async () => {
        const iconDirectory = getIconDirectory();
        const goneAaguid = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
        const goneDevice = new PasskeyDevice();
        goneDevice.setAaguid(goneAaguid);
        goneDevice.setName('Gone from the registry');
        goneDevice.setIconLight(`${goneAaguid}_light.png`);
        await goneDevice.save();
        writeFileSync(`${iconDirectory}/${goneAaguid}_light.png`, 'gone');
        writeFileSync(`${iconDirectory}/notes.txt`, 'kept');

        const refreshResult = await new PasskeyDevicesRefresh().refresh(iconDirectory);

        expect(await PasskeyDevice.getByAaguid(goneAaguid)).toBeNull();
        expect(existsSync(`${iconDirectory}/${goneAaguid}_light.png`)).toBe(false);
        expect(existsSync(`${iconDirectory}/notes.txt`)).toBe(true);
        expect(Number(await PasskeyDevice.query().count())).toBe(REGISTRY_DEVICES);
        expect(listIcons(iconDirectory)).toHaveLength(REGISTRY_ICONS);
        expect(refreshResult?.removedDevices).toBe(1);
    });

    it('fails on a path that is a file', async () => {
        const filePath = `${getIconDirectory()}/notes.txt`;
        writeFileSync(filePath, 'not a directory');

        expect(await new PasskeyDevicesRefresh().refresh(filePath)).toBeNull();
    });
});
