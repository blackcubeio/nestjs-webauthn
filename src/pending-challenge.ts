/**
 * A challenge taken back from where it waited: the user who enrols and the user handle of the options, or nobody for a
 * login — the `PendingChallenge` of blackcube/webauthn.
 */
export class PendingChallenge {
    constructor(
        protected readonly userId: number | string | null,
        protected readonly userHandle: string | null = null,
    ) {
    }

    getUserId(): number | string | null {
        return this.userId;
    }

    /**
     * The user handle of the enrolment options, base64url: what the passkey stores. Null for a login.
     */
    getUserHandle(): string | null {
        return this.userHandle;
    }
}
