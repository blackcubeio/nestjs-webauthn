import typescript from '@rollup/plugin-typescript';

/**
 * Two entry points: the root of the package, and `command` — the command of nest-commander, apart so that an
 * application without command line does not load nest-commander. The code they share goes in a chunk of `dist/`.
 */
export default {
    plugins: [typescript({})],
    input: {
        index: 'src/index.ts',
        command: 'src/command.ts',
    },
    output: [
        {
            dir: 'dist',
            sourcemap: true,
            format: 'cjs',
            entryFileNames: '[name].cjs',
            chunkFileNames: '[name]-[hash].cjs',
        },
        {
            dir: 'dist',
            sourcemap: true,
            format: 'es',
            entryFileNames: '[name].es.js',
            chunkFileNames: '[name]-[hash].es.js',
        }
    ],
    external: [/^@nestjs\//, /^@blackcube\//, /^@simplewebauthn\//, /^node:/, 'cache-manager', 'nest-commander']
};
