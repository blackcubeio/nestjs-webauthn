import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';

/** A ceremony of the reference, as `tests/Support/ReferenceCeremonies.php` of blackcube/webauthn holds it. */
export interface IReferenceCeremony {
    algorithm: string;
    algorithmId: number;
    registration: {
        options: {
            challenge: string;
            rp: Record<string, unknown>;
            user: {
                id: string;
                name: string;
                displayName: string;
            };
            extensions: Record<string, unknown>;
            timeout: number;
            attestation: string;
            authenticatorSelection: Record<string, unknown>;
        };
        response: RegistrationResponseJSON;
        verified: boolean;
        credential: {
            id: string;
            publicKey: string;
            counter: number;
            transports: string[];
            aaguid: string;
            fmt: string;
            credentialType: string;
            userVerified: boolean;
        };
        refusals: Record<string, string>;
    };
    authentication: {
        options: {
            challenge: string;
            rpId: string;
            timeout: number;
            userVerification: string;
        };
        response: AuthenticationResponseJSON;
        verified: boolean;
        newCounter: number;
        userVerified: boolean;
        refusals: Record<string, string>;
    };
}

interface IReferenceCeremonies {
    RP_ID: string;
    ORIGIN: string;
    USER_ID: string;
    ES256: IReferenceCeremony;
    RS256: IReferenceCeremony;
    EDDSA: IReferenceCeremony;
    ALL: IReferenceCeremony[];
}

/**
 * THE REFERENCE CEREMONIES of blackcube/webauthn — `tests/Support/ReferenceCeremonies.php`, exported as JSON
 * (`reference-ceremonies.data.json`), the same measured data: captured on 2026-12-20 with the virtual authenticator of
 * Chromium 153 (ctap2, internal, resident key, user verified) and verified by `@simplewebauthn/server` 14.0.3; an
 * enrolment then a login per algorithm (ES256, RS256, EdDSA), user id `42`, with the refusals of the reference. Never
 * edited to make a test pass.
 */
export const ReferenceCeremonies = JSON.parse(
    readFileSync(fileURLToPath(new URL('./reference-ceremonies.data.json', import.meta.url)), 'utf8'),
) as IReferenceCeremonies;
