import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env.DATABASE_URL?.trim();
const sqlHost = process.env.SQL_HOST;
const sqlDbName = process.env.SQL_DB_NAME;
const user = process.env.SQL_ADMIN_USER;
const password = process.env.SQL_ADMIN_PASSWORD;

if (!databaseUrl && !sqlHost) {
  throw new Error('DATABASE_URL or SQL_HOST must be set in environment variables.');
}
if (!databaseUrl && !sqlDbName) {
  throw new Error('SQL_DB_NAME must be set in environment variables.');
}
if (!databaseUrl && !user) {
  throw new Error('SQL_ADMIN_USER must be set in environment variables.');
}
if (!databaseUrl && !password) {
  throw new Error('SQL_ADMIN_PASSWORD must be set in environment variables.');
}

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: databaseUrl
    ? { url: databaseUrl }
    : {
        host: sqlHost || '127.0.0.1',
        port: Number(process.env.SQL_PORT) || 5432,
        user: user || 'postgres',
        password: password || '',
        database: sqlDbName || 'kanz',
        ssl: /^(1|true|required)$/i.test(process.env.SQL_SSL || ''),
      },
  verbose: true,
});
