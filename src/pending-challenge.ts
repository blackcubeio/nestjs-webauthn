/**
 * A challenge taken back from where it waited: the user who enrols, or nobody for a login — the `PendingChallenge` of
 * blackcube/webauthn.
 */
export class PendingChallenge {
    constructor(
        protected readonly userId: number | string | null,
    ) {
    }

    getUserId(): number | string | null {
        return this.userId;
    }
}
