'use strict';

const { MongoClient } = require('mongodb');
const { createApp } = require('./app');

async function main() {
  const { MONGODB_URI, MONGODB_DATABASE, ADMIN_KEY, PUBLIC_ORIGIN, PORT } = process.env;
  if (!MONGODB_URI || !MONGODB_DATABASE || !PUBLIC_ORIGIN) {
    throw new Error('MONGODB_URI, MONGODB_DATABASE and PUBLIC_ORIGIN are required.');
  }
  const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  await client.connect();
  const app = createApp({
    applications: client.db(MONGODB_DATABASE).collection('membership_applications'),
    adminKey: ADMIN_KEY,
    origin: PUBLIC_ORIGIN,
    secureCookies: new URL(PUBLIC_ORIGIN).protocol === 'https:'
  });
  app.listen(PORT || 3000, '0.0.0.0', () => console.log('Application service listening.'));
}

main().catch(() => {
  console.error('Application service could not start. Check its configuration and database connection.');
  process.exitCode = 1;
});
