import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

export default defineConfig({
  dialect:  'postgresql',
  schema:   './lib/schema.ts',
  out:      './drizzle',
  // Owned by scripts/migrate.mjs, not lib/schema.ts: never offer to drop it.
  tablesFilter: ['!schema_migrations'],
  // Use 'pg' driver for drizzle-kit push/generate (requires TCP, not WebSocket)
  // The app runtime uses @neondatabase/serverless (see lib/db.ts)
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
