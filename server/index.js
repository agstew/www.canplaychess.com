'use strict';

const { createApp } = require('./app');
const { loadConfig } = require('./config');

async function main() {
  const config = loadConfig();
  const app = await createApp({ config });
  const server = app.listen(config.port, config.host, () => {
    console.log(`CanPlayChess listening at ${config.origin}`);
  });
  let closing = false;
  const closeResources = async () => {
    if (closing) return;
    closing = true;
    app.locals.mailer.close();
    await app.locals.db.end();
  };
  const cleanupFailed = error => {
    console.error(`Shutdown failed (${error.code || 'unknown error'}).`);
    process.exitCode = 1;
  };
  server.on('error', (error) => {
    console.error(`Server failed to listen (${error.code || 'unknown error'}).`);
    process.exitCode = 1;
    closeResources().catch(cleanupFailed);
  });
  const shutdown = () => {
    server.close(() => {
      closeResources().catch(cleanupFailed);
    });
    server.closeIdleConnections();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

main().catch(error => {
  console.error(`Startup failed: ${error.message}`);
  process.exitCode = 1;
});
