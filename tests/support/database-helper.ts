import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Connection } from '@blackcube/query';

/**
 * Whether the suite has a test database: `DB_URL`, read from `.env` (see `.env.example`).
 */
export const hasDatabase = (process.env.DB_URL ?? '') !== '';

/**
 * The cases that read and write a real database; skipped without one.
 */
export const dbDescribe = hasDatabase === true ? describe : describe.skip;

/**
 * A connection to the test database, its tables prefixed by `DB_TABLE_PREFIX` (`nestWebauthn_`).
 */
export function testConnection(): Connection {
    return new Connection({ url: process.env.DB_URL as string, tablePrefix: process.env.DB_TABLE_PREFIX ?? '' });
}

/**
 * Drops then creates a table from its sample statement (`samples/<file>.sql`), under the prefix of the connection: the
 * suite plays the statement the application plays.
 */
export async function createSampleTable(connection: Connection, sampleFile: string, tableName: string): Promise<void> {
    const statement = readFileSync(fileURLToPath(new URL(`../../samples/${sampleFile}`, import.meta.url)), 'utf8')
        .replace(/^--.*$/gm, '')
        .replace(`\`${tableName}\``, `{{%${tableName}}}`);

    await connection.createCommand(`DROP TABLE IF EXISTS {{%${tableName}}}`).execute();
    await connection.createCommand(statement).execute();
}
