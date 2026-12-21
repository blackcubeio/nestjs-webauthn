import { Logger } from '@nestjs/common';
import { Command, CommandRunner } from 'nest-commander';
import { PasskeyDevicesRefresh } from './passkey-devices-refresh';

/**
 * THE COMMAND OF THE CATALOGUE — the `RefreshDevicesCommand` of blackcube/webauthn, for nest-commander:
 *
 *     node cli.js webauthn:refreshDevices /path/to/icons
 *
 * It runs `PasskeyDevicesRefresh` in the directory given and prints what it did; a directory that cannot be written
 * ends it with the exit code 1. The application provides both in the module of its command line, with the connection
 * of `@blackcube/active-record` set. It is imported from `@blackcube/nestjs-webauthn/command`: the root of the package
 * does not load nest-commander.
 */
@Command({
    name: 'webauthn:refreshDevices',
    arguments: '<path>',
    description: 'Refreshes the passkey devices and their icons from the AAGUID registry',
})
export class RefreshDevicesCommand extends CommandRunner {
    protected readonly logger = new Logger(RefreshDevicesCommand.name);

    constructor(
        protected readonly passkeyDevicesRefresh: PasskeyDevicesRefresh,
    ) {
        super();
    }

    async run(passedParams: string[]): Promise<void> {
        const path = passedParams[0] ?? '';
        const refreshResult = await this.passkeyDevicesRefresh.refresh(path);

        if (refreshResult === null) {
            this.logger.error(`The directory ${path} cannot be written`);
            process.exitCode = 1;
        } else {
            this.logger.log(`Icons removed: ${refreshResult.removedIcons}, icons written: ${refreshResult.writtenIcons}`);
            this.logger.log(`Devices saved: ${refreshResult.savedDevices}, devices removed: ${refreshResult.removedDevices}`);
        }
    }
}
