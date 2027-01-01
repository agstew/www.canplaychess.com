'use strict';

const { createApp } = require('./app');
const { loadConfig } = require('./config');

try {
  const config = loadConfig();
  const app = createApp({ config });
  const server = app.listen(config.port, config.host, () => {
    console.log(`CanPlayChess listening at ${config.origin}`);
  });
  server.on('error', (error) => {
    console.error(`Server failed to listen (${error.code || 'unknown error'}).`);
    app.locals.db.close();
    process.exitCode = 1;
  });
  const shutdown = () => {
    server.close(() => {
      app.locals.mailer.close();
      app.locals.db.close();
    });
    server.closeIdleConnections();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
} catch (error) {
  console.error(`Startup failed: ${error.message}`);
  process.exitCode = 1;
}
