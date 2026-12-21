/**
 * The test suite of the package — the reference ceremonies of blackcube/webauthn replayed, a real MySQL / MariaDB
 * database, a real Redis behind the cache of NestJS, no mock.
 *
 * The tests run as ES modules (`--experimental-vm-modules` in `npm test`, `useESM` here), as the package and the
 * NestJS 12 packages are. The spec files are in `tests/`. They run one after the other (`maxWorkers: 1`): several of
 * them drop and create the same sample tables, as the Cests of blackcube/webauthn do one after the other.
 */
export default {
    moduleFileExtensions: ['js', 'json', 'ts'],
    rootDir: '.',
    roots: ['<rootDir>/tests'],
    testRegex: '.*\\.spec\\.ts$',
    extensionsToTreatAsEsm: ['.ts'],
    transform: {
        '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.spec.json', useESM: true }],
    },
    moduleNameMapper: {
        '^@blackcube/nestjs-webauthn$': '<rootDir>/src/index.ts',
    },
    testEnvironment: 'node',
    maxWorkers: 1,
};
