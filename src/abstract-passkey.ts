import { type ActiveQuery, DefaultDateTimeOnInsert, MagicActiveRecord, SetDateTimeOnUpdate } from '@blackcube/active-record';
import type { IPasskey } from './webauthn.interfaces';

/**
 * AN ENROLLED PASSKEY — the `AbstractPasskey` of blackcube/webauthn, on `@blackcube/active-record`: the same table,
 * the same columns, the same rows. Everything but the owner: the application extends it and maps the owner on its own
 * column (`ownerIdColumn()`, `getOwnerId()`, `setOwnerId()`), with its own type.
 *
 * The values are stored in base64url, as the JSON contract carries them: the credential identifier, the public key,
 * the user handle; the transports are separated by commas. The dates are declared on the properties, so they hold in
 * the class that extends this one.
 */
export abstract class AbstractPasskey extends MagicActiveRecord implements IPasskey {
    protected id?: string;
    protected name: string = '';
    protected type: string = '';
    protected attestationType: string = '';
    protected aaguid: string | null = null;
    protected credentialPublicKey: string = '';
    protected userHandle: string = '';
    protected counter: number = 0;
    protected transports: string = '';
    protected active: boolean = true;

    @DefaultDateTimeOnInsert()
    protected dateCreate: Date | null = null;

    @DefaultDateTimeOnInsert()
    @SetDateTimeOnUpdate()
    protected dateUpdate: Date | null = null;

    /**
     * The passkey with this credential identifier, null when there is none.
     */
    static async getById<TPasskey extends AbstractPasskey>(this: new () => TPasskey, id: string): Promise<TPasskey | null> {
        const modelClass = this as unknown as { query(): ActiveQuery<TPasskey> };
        const foundPasskey = await modelClass.query().andWhere({ id }).one();
        let passkey: TPasskey | null = null;

        if (foundPasskey instanceof this) {
            passkey = foundPasskey;
        }

        return passkey;
    }

    /**
     * The passkeys of this owner: a query, not executed. TypeScript has no abstract static method: the owner column
     * comes from `ownerIdColumn()` of the class of the application.
     */
    static queryByOwnerId<TPasskey extends AbstractPasskey>(this: new () => TPasskey, ownerId: number | string): ActiveQuery<TPasskey> {
        const modelClass = this as unknown as { query(): ActiveQuery<TPasskey> };
        const ownerIdColumn = new this().ownerIdColumn();

        return modelClass.query().andWhere({ [ownerIdColumn]: ownerId });
    }

    override tableName(): string {
        return '{{%passkeys}}';
    }

    /** The column of the owner in the table of the application: `userId`, `administratorId`… */
    abstract ownerIdColumn(): string;

    abstract getOwnerId(): number | string;

    abstract setOwnerId(ownerId: number | string): void;

    getId(): string {
        return this.id ?? '';
    }

    setId(id: string): void {
        this.id = id;
    }

    getName(): string {
        return this.name;
    }

    setName(name: string): void {
        this.name = name;
    }

    getType(): string {
        return this.type;
    }

    setType(type: string): void {
        this.type = type;
    }

    getAttestationType(): string {
        return this.attestationType;
    }

    setAttestationType(attestationType: string): void {
        this.attestationType = attestationType;
    }

    getAaguid(): string | null {
        return this.aaguid;
    }

    setAaguid(aaguid: string | null): void {
        this.aaguid = aaguid;
    }

    getCredentialPublicKey(): string {
        return this.credentialPublicKey;
    }

    setCredentialPublicKey(credentialPublicKey: string): void {
        this.credentialPublicKey = credentialPublicKey;
    }

    getUserHandle(): string {
        return this.userHandle;
    }

    setUserHandle(userHandle: string): void {
        this.userHandle = userHandle;
    }

    getCounter(): number {
        return this.counter;
    }

    setCounter(counter: number): void {
        this.counter = counter;
    }

    getTransports(): string {
        return this.transports;
    }

    setTransports(transports: string): void {
        this.transports = transports;
    }

    isActive(): boolean {
        return this.active;
    }

    setActive(active: boolean): void {
        this.active = active;
    }

    getDateCreate(): Date | null {
        return this.dateCreate;
    }

    getDateUpdate(): Date | null {
        return this.dateUpdate;
    }
}
