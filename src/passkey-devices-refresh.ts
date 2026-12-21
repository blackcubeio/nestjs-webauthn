import { access, constants, mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Injectable } from '@nestjs/common';
import { PasskeyDevice } from './passkey-device';

/** An entry of the registry: the name of the model and its icons, as data URIs. */
export interface IRegistryEntry {
    name?: string;
    icon_light?: string | null;
    icon_dark?: string | null;
}

/** What the refresh keeps of a model of the registry. */
export interface IRegistryDevice {
    name: string;
    iconLight: string | null;
    iconDark: string | null;
}

/** What a refresh did. */
export interface IRefreshResult {
    removedIcons: number;
    writtenIcons: number;
    savedDevices: number;
    removedDevices: number;
}

/**
 * REFRESHES THE CATALOGUE OF AUTHENTICATOR MODELS from the AAGUID registry shipped in the package
 * (`external-data/combined_aaguid.json`) — what the `RefreshDevicesCommand` of blackcube/webauthn does: the icons are
 * written as `<aaguid>_<light|dark>.<svg|png>` in the directory given, the passkeyDevices table gets the name and the
 * icon files of each model, and the models gone from the registry are removed, with their icons. The other files of
 * the directory are left as they are.
 *
 * The command `webauthn:refreshDevices` (`@blackcube/nestjs-webauthn/command`) runs it; an application without
 * command line calls `refresh()` itself. The connection of `@blackcube/active-record` must be set.
 */
@Injectable()
export class PasskeyDevicesRefresh {
    protected static readonly REGISTRY_FILE = fileURLToPath(new URL('../external-data/combined_aaguid.json', import.meta.url));
    protected static readonly ICON_FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}_(light|dark)\.(svg|png)$/;
    protected static readonly SVG_DATA_PREFIX = 'data:image/svg+xml;base64,';
    protected static readonly PNG_DATA_PREFIX = 'data:image/png;base64,';

    /**
     * Refreshes the catalogue, its icons written in this directory. Null when the directory cannot be written.
     */
    async refresh(path: string): Promise<IRefreshResult | null> {
        const iconDirectory = path.replace(/\/+$/, '');
        let refreshResult: IRefreshResult | null = null;

        if (await this.isWritableDirectory(iconDirectory) === true) {
            const removedIcons = await this.cleanIcons(iconDirectory);
            const registry = await this.readRegistry();
            const devices = new Map<string, IRegistryDevice>();
            let writtenIcons = 0;

            for (const [aaguid, registryEntry] of Object.entries(registry)) {
                const iconLight = await this.writeIcon(iconDirectory, aaguid, 'light', registryEntry.icon_light ?? null);
                const iconDark = await this.writeIcon(iconDirectory, aaguid, 'dark', registryEntry.icon_dark ?? null);

                writtenIcons += (iconLight === null ? 0 : 1) + (iconDark === null ? 0 : 1);
                devices.set(aaguid, {
                    name: registryEntry.name ?? '',
                    iconLight,
                    iconDark,
                });
            }

            const removedDevices = await this.saveDevices(devices);

            refreshResult = {
                removedIcons,
                writtenIcons,
                savedDevices: devices.size,
                removedDevices,
            };
        }

        return refreshResult;
    }

    /**
     * The class of the models, the application can give its own.
     */
    protected getPasskeyDeviceClass(): typeof PasskeyDevice {
        return PasskeyDevice;
    }

    /**
     * The directory exists, or is created, and can be written.
     */
    protected async isWritableDirectory(iconDirectory: string): Promise<boolean> {
        let writable = false;

        if (iconDirectory !== '') {
            try {
                await mkdir(iconDirectory, { recursive: true });
                const directoryStat = await stat(iconDirectory);

                await access(iconDirectory, constants.W_OK);
                writable = directoryStat.isDirectory();
            } catch {
                writable = false;
            }
        }

        return writable;
    }

    /**
     * The registry, AAGUID => {name, icon_light, icon_dark}, the icons as data URIs.
     */
    protected async readRegistry(): Promise<Record<string, IRegistryEntry>> {
        const registryJson = await readFile((this.constructor as typeof PasskeyDevicesRefresh).REGISTRY_FILE, 'utf8');

        return JSON.parse(registryJson) as Record<string, IRegistryEntry>;
    }

    /**
     * Removes the icons written by a previous run, and only them.
     */
    protected async cleanIcons(iconDirectory: string): Promise<number> {
        const pattern = (this.constructor as typeof PasskeyDevicesRefresh).ICON_FILE_PATTERN;
        let removedIcons = 0;

        for (const fileName of await readdir(iconDirectory)) {
            if (pattern.test(fileName) === true) {
                await unlink(`${iconDirectory}/${fileName}`);
                removedIcons++;
            }
        }

        return removedIcons;
    }

    /**
     * Writes one icon of the registry, and returns its file name, or null when the registry has no SVG nor PNG for it.
     */
    protected async writeIcon(iconDirectory: string, aaguid: string, variant: string, dataUri: string | null): Promise<string | null> {
        const refreshClass = this.constructor as typeof PasskeyDevicesRefresh;
        let iconFileName: string | null = null;
        let extension: string | null = null;
        let base64Icon: string | null = null;

        if (dataUri !== null && dataUri.startsWith(refreshClass.SVG_DATA_PREFIX) === true) {
            extension = 'svg';
            base64Icon = dataUri.slice(refreshClass.SVG_DATA_PREFIX.length);
        } else if (dataUri !== null && dataUri.startsWith(refreshClass.PNG_DATA_PREFIX) === true) {
            extension = 'png';
            base64Icon = dataUri.slice(refreshClass.PNG_DATA_PREFIX.length);
        }

        if (base64Icon !== null && /^[A-Za-z0-9+/]*={0,2}$/.test(base64Icon) === true) {
            iconFileName = `${aaguid}_${variant}.${extension}`;
            await writeFile(`${iconDirectory}/${iconFileName}`, Buffer.from(base64Icon, 'base64'));
        }

        return iconFileName;
    }

    /**
     * Saves the models of the registry and removes the ones gone from it, in one transaction.
     */
    protected async saveDevices(devices: Map<string, IRegistryDevice>): Promise<number> {
        const passkeyDeviceClass = this.getPasskeyDeviceClass();
        const transaction = await new passkeyDeviceClass().db().beginTransaction();
        let removedDevices = 0;

        try {
            const existingDevices = new Map<string, PasskeyDevice>();

            for await (const existingDevice of passkeyDeviceClass.query().each()) {
                if (devices.has(existingDevice.getAaguid()) === true) {
                    existingDevices.set(existingDevice.getAaguid(), existingDevice);
                } else {
                    await existingDevice.delete();
                    removedDevices++;
                }
            }

            for (const [aaguid, device] of devices) {
                let passkeyDevice = existingDevices.get(aaguid) ?? null;

                if (passkeyDevice === null) {
                    passkeyDevice = new passkeyDeviceClass();
                    passkeyDevice.setAaguid(aaguid);
                }
                passkeyDevice.setName(device.name);
                passkeyDevice.setIconLight(device.iconLight);
                passkeyDevice.setIconDark(device.iconDark);
                await passkeyDevice.save();
            }
            await transaction.commit();
        } catch (error: unknown) {
            await transaction.rollBack();
            throw error;
        }

        return removedDevices;
    }
}
