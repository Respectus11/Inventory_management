import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { pool } from '../src/config/db.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function runMigrationsAndSeed(options?: { seed?: boolean }): Promise<void> {
  const shouldSeed = options?.seed ?? process.env.RUN_SEED_ON_START !== 'false';
  const client = await pool.connect();

  try {
    await client.query('SELECT pg_advisory_lock(987654321)');
    const schemaPath = path.join(__dirname, 'migrations', '001_schema.sql');
    const indexesPath = path.join(__dirname, 'migrations', '002_indexes.sql');

    const schemaSql = await fs.readFile(schemaPath, 'utf-8');
    const indexesSql = await fs.readFile(indexesPath, 'utf-8');

    await client.query(schemaSql);
    await client.query(indexesSql);

    if (shouldSeed) {
      const existingUsers = await client.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM users');
      if (Number(existingUsers.rows[0]?.count ?? 0) === 0) {
        const seedPath = path.join(__dirname, 'seeds', 'demo_shop.sql');
        let seedSql = await fs.readFile(seedPath, 'utf-8');
        const passwordHash = await bcrypt.hash('Password123!', 12);
        seedSql = seedSql.replaceAll('__DEMO_PASSWORD_HASH__', passwordHash);
        await client.query(seedSql);
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(987654321)').catch(() => {});
    client.release();
  }
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isDirectRun) {
  runMigrationsAndSeed({ seed: true })
    .then(() => {
      console.log('[migrate] Schema, indexes, and seed data applied successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[migrate] Failed:', err);
      process.exit(1);
    });
}
