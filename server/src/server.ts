import dotenv from 'dotenv';
import { createApp } from './app.js';
import { runMigrationsAndSeed } from '../db/runMigrations.js';

dotenv.config();

const PORT = Number(process.env.PORT || 4000);

async function bootstrap() {
  await runMigrationsAndSeed();
  const app = createApp();
  app.listen(PORT, () => {
    console.log(`[api_server] Listening on port ${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('[api_server] Fatal startup error:', err);
  process.exit(1);
});
