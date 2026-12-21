import 'reflect-metadata';
import { ConnectionProvider } from '@blackcube/active-record';
import type { Connection } from '@blackcube/query';
import { CacheModule } from '@nestjs/cache-manager';
import { UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createKeyv } from '@keyv/redis';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { Passkey } from '../samples/passkey';
import { PasskeyCeremonies } from '../samples/passkey-ceremonies';
import { PasskeyGuard } from '../samples/passkey.guard';
import type { IPasskeyLoginRequest } from '../src/abstract-passkey.guard';
import { Webauthn } from '../src/webauthn';
import { WebauthnConfig } from '../src/webauthn-config';
import { ChallengePurpose } from '../src/webauthn.enums';
import { WebauthnModule } from '../src/webauthn.module';
import { closeCaches, redisCache } from './support/cache-helper';
import { dbDescribe, testConnection } from './support/database-helper';
import { ReferenceCeremonies } from './support/reference-ceremonies';
import { ReferencePasskeyChallenges } from './support/reference-passkey-challenges';
import { ReferencePasskeys } from './support/reference-passkeys';

/**
 * THE PASSKEY LOGIN of blackcube/webauthn — the tests of its `PasskeyMiddlewareCest`, on the sample `PasskeyGuard`:
 * a reference login lets the request through with its passkey, anything else is refused. The guard is run as NestJS
 * runs it, on the context of the request; a real database, the cache of NestJS on the local Redis, no mock.
 */

function createPasskeyChallenges(): ReferencePasskeyChallenges {
    return new ReferencePasskeyChallenges(redisCache(), new WebauthnConfig({ rpId: ReferenceCeremonies.RP_ID, origin: ReferenceCeremonies.ORIGIN }));
}

function createPasskeyGuard(): PasskeyGuard {
    const webauthnConfig = new WebauthnConfig({ rpId: ReferenceCeremonies.RP_ID, origin: ReferenceCeremonies.ORIGIN });

    return new PasskeyGuard(new PasskeyCeremonies(new Webauthn(webauthnConfig), createPasskeyChallenges()));
}

function createLoginRequest(challenge: string, credential: AuthenticationResponseJSON): IPasskeyLoginRequest {
    return {
        protocol: 'https',
        headers: {
            host: ReferenceCeremonies.RP_ID,
        },
        body: {
            challenge,
            credential,
        },
    };
}

/** The guard run on a request: whether it let it through, or the exception it refused it with. */
async function guard(request: IPasskeyLoginRequest): Promise<boolean | unknown> {
    let outcome: boolean | unknown;

    try {
        outcome = await createPasskeyGuard().canActivate(new ExecutionContextHost([request]));
    } catch (error: unknown) {
        outcome = error;
    }

    return outcome;
}

dbDescribe('PasskeyGuard', () => {
    let connection: Connection;

    beforeAll(async () => {
        connection = testConnection();
        ConnectionProvider.set(connection);
        await ReferencePasskeys.migrate(connection);
    });

    afterAll(async () => {
        await closeCaches();
        await connection.close();
    });

    it('lets a reference login through, with its passkey', async () => {
        for (const ceremony of ReferenceCeremonies.ALL) {
            const authentication = ceremony.authentication;
            await ReferencePasskeys.store(ceremony);
            await createPasskeyChallenges().keep(authentication.options.challenge, ChallengePurpose.LOGIN);
            const request = createLoginRequest(authentication.options.challenge, authentication.response);

            expect(await guard(request)).toBe(true);
            expect(request.passkey).toBeInstanceOf(Passkey);
            expect((request.passkey as Passkey).getOwnerId()).toBe(ReferencePasskeys.OWNER_ID);
            expect((await Passkey.getById((request.passkey as Passkey).getId()))?.getCounter()).toBe(authentication.newCounter);
        }
    });

    it('is built by NestJS, with WebauthnModule and the cache of the application, and lets a reference login through', async () => {
        const ceremony = ReferenceCeremonies.EDDSA;
        const authentication = ceremony.authentication;
        const keyv = createKeyv(process.env.REDIS_URL ?? 'redis://127.0.0.1:6379');
        const testingModule = await Test.createTestingModule({
            imports: [
                CacheModule.register({
                    isGlobal: true,
                    stores: [
                        keyv,
                    ],
                }),
                WebauthnModule.forRoot({
                    rpId: ReferenceCeremonies.RP_ID,
                    origin: ReferenceCeremonies.ORIGIN,
                }),
            ],
            providers: [
                PasskeyCeremonies,
                PasskeyGuard,
            ],
        }).compile();
        await ReferencePasskeys.store(ceremony);
        await createPasskeyChallenges().keep(authentication.options.challenge, ChallengePurpose.LOGIN);
        const request = createLoginRequest(authentication.options.challenge, authentication.response);

        const passkeyGuard = testingModule.get(PasskeyGuard);

        expect(passkeyGuard).toBeInstanceOf(PasskeyGuard);
        expect(await passkeyGuard.canActivate(new ExecutionContextHost([request]))).toBe(true);
        expect((request.passkey as Passkey).getOwnerId()).toBe(ReferencePasskeys.OWNER_ID);
        await testingModule.close();
        await keyv.disconnect();
    });

    it('serves a challenge once', async () => {
        const ceremony = ReferenceCeremonies.ES256;
        const authentication = ceremony.authentication;
        await ReferencePasskeys.store(ceremony);
        await createPasskeyChallenges().keep(authentication.options.challenge, ChallengePurpose.LOGIN);
        await guard(createLoginRequest(authentication.options.challenge, authentication.response));
        await ReferencePasskeys.store(ceremony);
        const request = createLoginRequest(authentication.options.challenge, authentication.response);

        expect(await guard(request)).toBeInstanceOf(UnauthorizedException);
        expect(request.passkey).toBeUndefined();
        expect((await Passkey.getById(ceremony.registration.credential.id))?.getCounter()).toBe(ceremony.registration.credential.counter);
    });

    it('refuses a challenge that was never issued', async () => {
        const ceremony = ReferenceCeremonies.ES256;
        const authentication = ceremony.authentication;
        await ReferencePasskeys.store(ceremony);
        const request = createLoginRequest(authentication.options.challenge, authentication.response);

        expect(await guard(request)).toBeInstanceOf(UnauthorizedException);
        expect(request.passkey).toBeUndefined();
    });

    it('refuses an inactive passkey', async () => {
        const ceremony = ReferenceCeremonies.ES256;
        const authentication = ceremony.authentication;
        const passkey = await ReferencePasskeys.store(ceremony);
        passkey.setActive(false);
        await passkey.save();
        await createPasskeyChallenges().keep(authentication.options.challenge, ChallengePurpose.LOGIN);
        const request = createLoginRequest(authentication.options.challenge, authentication.response);

        expect(await guard(request)).toBeInstanceOf(UnauthorizedException);
        expect(request.passkey).toBeUndefined();
    });

    it('refuses an altered signature', async () => {
        const ceremony = ReferenceCeremonies.ES256;
        const authentication = ceremony.authentication;
        await ReferencePasskeys.store(ceremony);
        await createPasskeyChallenges().keep(authentication.options.challenge, ChallengePurpose.LOGIN);
        const signature = authentication.response.response.signature;
        const tamperedResponse: AuthenticationResponseJSON = {
            ...authentication.response,
            response: {
                ...authentication.response.response,
                signature: `${signature.slice(0, -2)}${signature.slice(-2).split('').reverse().join('')}`,
            },
        };
        const request = createLoginRequest(authentication.options.challenge, tamperedResponse);

        expect(tamperedResponse.response.signature).not.toBe(signature);
        expect(await guard(request)).toBeInstanceOf(UnauthorizedException);
        expect(request.passkey).toBeUndefined();
        expect((await Passkey.getById(ceremony.registration.credential.id))?.getCounter()).toBe(ceremony.registration.credential.counter);
    });

    it('refuses a body without credential', async () => {
        const request: IPasskeyLoginRequest = {
            protocol: 'https',
            headers: {
                host: ReferenceCeremonies.RP_ID,
            },
        };

        expect(await guard(request)).toBeInstanceOf(UnauthorizedException);
        expect(request.passkey).toBeUndefined();
    });
});
