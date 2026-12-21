import type { FactoryProvider, ModuleMetadata } from '@nestjs/common';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';

/** What the application tells the ceremonies. Everything has a default: `{}` takes the relying party from the
 * request. */
export interface IWebauthnOptions {
    /** The relying party identifier, the domain the passkeys belong to: the host of the request when absent. */
    rpId?: string | null;
    /** The origin the browser signs: the scheme and host of the request when absent, else `https://<rpId>`. */
    origin?: string | null;
    /** The time the authenticator leaves to the user, in milliseconds: 60000 by default. */
    timeout?: number;
    /** The number of random bytes of a challenge: 32 by default. */
    challengeLength?: number;
    /** How long an issued challenge waits for its ceremony, in seconds: 120 by default. */
    challengeTtl?: number;
}

/** The options built at start-up, from the providers of the application (its configuration). */
export interface IWebauthnAsyncOptions {
    imports?: ModuleMetadata['imports'];
    inject?: FactoryProvider['inject'];
    useFactory: FactoryProvider<IWebauthnOptions | Promise<IWebauthnOptions>>['useFactory'];
}

/** What the relying party and the origin are read from when the options leave them out: the request of Express (its
 * `protocol` and its `Host` header) or anything shaped the same. */
export interface IWebauthnRequest {
    protocol?: string;
    headers: Record<string, string | string[] | undefined>;
}

/** A key already enrolled, announced to the browser so that the authenticator that holds it refuses a second one. */
export interface IEnrolledCredential {
    /** The credential identifier, base64url. */
    id: string;
    transports?: string[];
}

/** The body of an enrolment, as `@blackcube/aurelia-webauthn` posts it: the challenge of the options, the name of the
 * key, the answer of the authenticator. */
export interface IEnrolmentBody {
    challenge: string;
    name?: string;
    credential: RegistrationResponseJSON;
}

/** The body of a login, as `@blackcube/aurelia-webauthn` posts it: the challenge of the options, the signature of the
 * authenticator. */
export interface ILoginBody {
    challenge: string;
    credential: AuthenticationResponseJSON;
}

/**
 * An enrolled passkey, as the package reads and writes it — the `PasskeyInterface` of blackcube/webauthn.
 * `AbstractPasskey` implements everything but the owner: the application extends it and maps the owner on its own
 * column (userId, administratorId…), with its own type.
 */
export interface IPasskey {
    getOwnerId(): number | string;
    setOwnerId(ownerId: number | string): void;
    getId(): string;
    setId(id: string): void;
    getName(): string;
    setName(name: string): void;
    getType(): string;
    setType(type: string): void;
    getAttestationType(): string;
    setAttestationType(attestationType: string): void;
    getAaguid(): string | null;
    setAaguid(aaguid: string | null): void;
    getCredentialPublicKey(): string;
    setCredentialPublicKey(credentialPublicKey: string): void;
    getUserHandle(): string;
    setUserHandle(userHandle: string): void;
    getCounter(): number;
    setCounter(counter: number): void;
    getTransports(): string;
    setTransports(transports: string): void;
    isActive(): boolean;
    setActive(active: boolean): void;
    getDateCreate(): Date | null;
    getDateUpdate(): Date | null;
    save(): Promise<void>;
    delete(): Promise<number>;
}
