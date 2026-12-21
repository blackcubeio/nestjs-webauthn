import 'reflect-metadata';
import type { AuthenticationResponseJSON, RegistrationResponseJSON, WebAuthnCredential } from '@simplewebauthn/server';
import { Webauthn } from '../src/webauthn';
import { WebauthnConfig } from '../src/webauthn-config';
import { type IReferenceCeremony, ReferenceCeremonies } from './support/reference-ceremonies';

/**
 * THE CONTRACT OF blackcube/webauthn — the tests of its `WebauthnCest`, on the same reference ceremonies: what the
 * reference accepted is accepted, what it refused is refused, and the options carry the same contract. No mock.
 */

function createWebauthn(rpId: string, origin: string): Webauthn {
    return new Webauthn(new WebauthnConfig({ rpId, origin }));
}

/** The key as the reference library stored it: the columns of the JSON contract, in base64url. */
function createStoredRecord(webauthn: Webauthn, ceremony: IReferenceCeremony, counter: number): WebAuthnCredential {
    const credential = ceremony.registration.credential;

    return webauthn.createCredentialRecord(credential.id, credential.publicKey, counter, credential.transports);
}

function alterLastByte(encoded: string): string {
    const bytes = Buffer.from(encoded, 'base64url');

    bytes[bytes.length - 1] = bytes[bytes.length - 1] ^ 0xff;

    return bytes.toString('base64url');
}

const OTHER_CHALLENGE = Buffer.from('other-challenge').toString('base64url');

describe('Webauthn', () => {
    it('verifies the registrations of the reference: the key the reference stored', async () => {
        const webauthn = createWebauthn(ReferenceCeremonies.RP_ID, ReferenceCeremonies.ORIGIN);

        for (const ceremony of ReferenceCeremonies.ALL) {
            const registration = ceremony.registration;
            const registrationInfo = await webauthn.verifyRegistration(registration.response, registration.options.challenge);

            expect(registrationInfo).not.toBeNull();
            expect(registrationInfo?.credential.id).toBe(registration.credential.id);
            expect(Buffer.from(registrationInfo?.credential.publicKey ?? []).toString('base64url')).toBe(registration.credential.publicKey);
            expect(registrationInfo?.credential.counter).toBe(registration.credential.counter);
            expect(registrationInfo?.credential.transports).toEqual(registration.credential.transports);
            expect(registrationInfo?.aaguid).toBe(registration.credential.aaguid);
            expect(registrationInfo?.fmt).toBe(registration.credential.fmt);
            expect(registrationInfo?.credentialType).toBe(registration.credential.credentialType);
            expect(registration.options.user.id).toBe(Buffer.from(ReferenceCeremonies.USER_ID).toString('base64url'));
        }
    });

    it('verifies the logins of the reference with the stored key: the new counter', async () => {
        const webauthn = createWebauthn(ReferenceCeremonies.RP_ID, ReferenceCeremonies.ORIGIN);

        for (const ceremony of ReferenceCeremonies.ALL) {
            const authentication = ceremony.authentication;
            const credentialRecord = createStoredRecord(webauthn, ceremony, ceremony.registration.credential.counter);
            const authenticationInfo = await webauthn.verifyAuthentication(authentication.response, authentication.options.challenge, credentialRecord);

            expect(authenticationInfo).not.toBeNull();
            expect(authenticationInfo?.newCounter).toBe(authentication.newCounter);
        }
    });

    it('refuses the registrations the reference refused', async () => {
        const webauthn = createWebauthn(ReferenceCeremonies.RP_ID, ReferenceCeremonies.ORIGIN);
        const otherOriginWebauthn = createWebauthn(ReferenceCeremonies.RP_ID, 'https://other.test');
        const otherRpIdWebauthn = createWebauthn('other.test', ReferenceCeremonies.ORIGIN);

        for (const ceremony of ReferenceCeremonies.ALL) {
            const registration = ceremony.registration;
            const challenge = registration.options.challenge;
            const refusedCases = {
                otherChallenge: await webauthn.verifyRegistration(registration.response, OTHER_CHALLENGE),
                otherOrigin: await otherOriginWebauthn.verifyRegistration(registration.response, challenge),
                otherRpId: await otherRpIdWebauthn.verifyRegistration(registration.response, challenge),
            };

            for (const [caseName, registrationInfo] of Object.entries(refusedCases)) {
                expect(registration.refusals[caseName]).toBeDefined();
                expect(registrationInfo).toBeNull();
            }
        }
    });

    it('refuses the logins the reference refused', async () => {
        const webauthn = createWebauthn(ReferenceCeremonies.RP_ID, ReferenceCeremonies.ORIGIN);
        const otherOriginWebauthn = createWebauthn(ReferenceCeremonies.RP_ID, 'https://other.test');

        for (const ceremony of ReferenceCeremonies.ALL) {
            const authentication = ceremony.authentication;
            const challenge = authentication.options.challenge;
            const credentialRecord = createStoredRecord(webauthn, ceremony, ceremony.registration.credential.counter);
            const counterSeenRecord = createStoredRecord(webauthn, ceremony, authentication.newCounter);
            const tamperedResponse: AuthenticationResponseJSON = {
                ...authentication.response,
                response: {
                    ...authentication.response.response,
                    signature: alterLastByte(authentication.response.response.signature),
                },
            };
            const refusedCases = {
                otherChallenge: await webauthn.verifyAuthentication(authentication.response, OTHER_CHALLENGE, credentialRecord),
                otherOrigin: await otherOriginWebauthn.verifyAuthentication(authentication.response, challenge, credentialRecord),
                alteredSignature: await webauthn.verifyAuthentication(tamperedResponse, challenge, credentialRecord),
                counterAlreadySeen: await webauthn.verifyAuthentication(authentication.response, challenge, counterSeenRecord),
            };

            for (const [caseName, authenticationInfo] of Object.entries(refusedCases)) {
                expect(authentication.refusals[caseName]).toBeDefined();
                expect(authenticationInfo).toBeNull();
            }
        }
    });

    it('refuses the credential of the other ceremony', async () => {
        const webauthn = createWebauthn(ReferenceCeremonies.RP_ID, ReferenceCeremonies.ORIGIN);
        const ceremony = ReferenceCeremonies.ES256;
        const credentialRecord = createStoredRecord(webauthn, ceremony, ceremony.registration.credential.counter);

        expect(await webauthn.verifyRegistration(
            ceremony.authentication.response as unknown as RegistrationResponseJSON,
            ceremony.registration.options.challenge,
        )).toBeNull();
        expect(await webauthn.verifyAuthentication(
            ceremony.registration.response as unknown as AuthenticationResponseJSON,
            ceremony.authentication.options.challenge,
            credentialRecord,
        )).toBeNull();
    });

    it('answers creation options that carry the contract of the reference', async () => {
        const webauthn = createWebauthn(ReferenceCeremonies.RP_ID, ReferenceCeremonies.ORIGIN);
        const referenceOptions = ReferenceCeremonies.ES256.registration.options;
        const enrolledCredential = ReferenceCeremonies.RS256.registration.credential;

        const creationOptions = await webauthn.getCreationOptions(
            referenceOptions.challenge,
            referenceOptions.user.id,
            referenceOptions.user.name,
            referenceOptions.user.displayName,
            [
                {
                    id: enrolledCredential.id,
                    transports: enrolledCredential.transports,
                },
            ],
        );

        expect(creationOptions.challenge).toBe(referenceOptions.challenge);
        expect(creationOptions.rp.id).toBe(referenceOptions.rp.id);
        expect(creationOptions.rp.name).toBe(ReferenceCeremonies.RP_ID);
        expect(creationOptions.extensions).toEqual(referenceOptions.extensions);
        expect(creationOptions.user).toEqual(referenceOptions.user);
        expect(creationOptions.timeout).toBe(referenceOptions.timeout);
        expect(creationOptions.attestation).toBe(referenceOptions.attestation);
        expect({
            residentKey: creationOptions.authenticatorSelection?.residentKey,
            userVerification: creationOptions.authenticatorSelection?.userVerification,
            requireResidentKey: creationOptions.authenticatorSelection?.requireResidentKey,
        }).toEqual(referenceOptions.authenticatorSelection);
        expect(creationOptions.pubKeyCredParams).toEqual([
            {
                type: 'public-key',
                alg: -8,
            },
            {
                type: 'public-key',
                alg: -7,
            },
            {
                type: 'public-key',
                alg: -257,
            },
        ]);
        expect(creationOptions.excludeCredentials).toEqual([
            {
                type: 'public-key',
                id: enrolledCredential.id,
                transports: enrolledCredential.transports,
            },
        ]);
    });

    it('answers request options that announce no key', async () => {
        const webauthn = createWebauthn(ReferenceCeremonies.RP_ID, ReferenceCeremonies.ORIGIN);
        const referenceOptions = ReferenceCeremonies.ES256.authentication.options;

        const requestOptions = await webauthn.getRequestOptions(referenceOptions.challenge);

        expect(requestOptions.challenge).toBe(referenceOptions.challenge);
        expect(requestOptions.rpId).toBe(referenceOptions.rpId);
        expect(requestOptions.timeout).toBe(referenceOptions.timeout);
        expect(requestOptions.userVerification).toBe(referenceOptions.userVerification);
        expect(requestOptions.allowCredentials ?? []).toEqual([]);
    });
});
