import { type ActiveQuery, DefaultDateTimeOnInsert, MagicActiveRecord, SetDateTimeOnUpdate } from '@blackcube/active-record';

/**
 * AN AUTHENTICATOR MODEL of the AAGUID registry — the `PasskeyDevice` of blackcube/webauthn, stored in the
 * passkeyDevices table (`samples/passkey-devices.sql`) by the command `webauthn:refreshDevices`. The icons are the
 * names of the files the command wrote, null when the registry has none: the application serves them from the
 * directory it gave the command.
 */
export class PasskeyDevice extends MagicActiveRecord {
    protected aaguid?: string;
    protected name: string = '';
    protected iconLight: string | null = null;
    protected iconDark: string | null = null;

    @DefaultDateTimeOnInsert()
    protected dateCreate: Date | null = null;

    @DefaultDateTimeOnInsert()
    @SetDateTimeOnUpdate()
    protected dateUpdate: Date | null = null;

    /**
     * The model of this AAGUID, null when the registry does not know it.
     */
    static async getByAaguid<TPasskeyDevice extends PasskeyDevice>(this: new () => TPasskeyDevice, aaguid: string): Promise<TPasskeyDevice | null> {
        const modelClass = this as unknown as { query(): ActiveQuery<TPasskeyDevice> };
        const foundPasskeyDevice = await modelClass.query().andWhere({ aaguid }).one();
        let passkeyDevice: TPasskeyDevice | null = null;

        if (foundPasskeyDevice instanceof this) {
            passkeyDevice = foundPasskeyDevice;
        }

        return passkeyDevice;
    }

    override tableName(): string {
        return '{{%passkeyDevices}}';
    }

    getAaguid(): string {
        return this.aaguid ?? '';
    }

    setAaguid(aaguid: string): void {
        this.aaguid = aaguid;
    }

    getName(): string {
        return this.name;
    }

    setName(name: string): void {
        this.name = name;
    }

    getIconLight(): string | null {
        return this.iconLight;
    }

    setIconLight(iconLight: string | null): void {
        this.iconLight = iconLight;
    }

    getIconDark(): string | null {
        return this.iconDark;
    }

    setIconDark(iconDark: string | null): void {
        this.iconDark = iconDark;
    }

    getDateCreate(): Date | null {
        return this.dateCreate;
    }

    getDateUpdate(): Date | null {
        return this.dateUpdate;
    }
}
