/** What a challenge is issued for: a registration challenge logs nobody in, and a login challenge enrols no key — the
 * `ChallengePurpose` of blackcube/webauthn. The value is part of the key of the challenge in the cache. */
export enum ChallengePurpose {
    ENROL = 'enrol',
    LOGIN = 'login',
}

/** The values of the options when the application does not give them — the defaults of blackcube/webauthn. */
export enum WebauthnDefault {
    Timeout = 60000,
    ChallengeLength = 32,
    ChallengeTtl = 120,
}
