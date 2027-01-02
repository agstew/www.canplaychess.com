'use strict';

const path = require('node:path');

const root = path.resolve(__dirname, '..');
const emailAddress = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function integer(value, fallback, min, max, name) {
  const number = Number(value ?? fallback);
  if (!Number.isInteger(number) || number < min || number > max) {
    throw new Error(`Invalid ${name}`);
  }
  return number;
}

function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const secret = env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32 ||
      /change.?me|your[-_ ]|example|placeholder|secret.?key/i.test(secret) ||
      new Set(secret).size < 12) {
    throw new Error('JWT_SECRET must be a generated, high-entropy secret of at least 32 bytes');
  }
  let origin;
  try {
    origin = new URL(env.APP_ORIGIN);
  } catch {
    throw new Error('APP_ORIGIN must be an explicit origin, e.g. http://localhost:3000');
  }
  if (origin.origin !== env.APP_ORIGIN || origin.username || origin.password ||
      !['http:', 'https:'].includes(origin.protocol) ||
      (production && origin.protocol !== 'https:')) {
    throw new Error('APP_ORIGIN must be a bare HTTP origin (HTTPS required in production)');
  }
  const smtpHost = env.SMTP_HOST;
  const smtpFrom = env.SMTP_FROM;
  if (!smtpHost || !smtpFrom || /[\r\n]/.test(smtpHost + smtpFrom) ||
      !emailAddress.test(smtpFrom)) {
    throw new Error('SMTP_HOST and a valid SMTP_FROM email address are required');
  }
  const localSmtp = ['localhost', '127.0.0.1', '::1'].includes(smtpHost);
  if (!production && !localSmtp && env.SMTP_ALLOW_REMOTE_DEV !== 'true') {
    throw new Error('Development SMTP must be local; explicitly opt in with SMTP_ALLOW_REMOTE_DEV=true');
  }
  const secure = env.SMTP_SECURE === 'true';
  if (env.SMTP_SECURE && !['true', 'false'].includes(env.SMTP_SECURE)) {
    throw new Error('SMTP_SECURE must be true or false');
  }
  const smtpPort = integer(env.SMTP_PORT, secure ? 465 : (localSmtp ? 1025 : 587), 1, 65535, 'SMTP_PORT');
  const smtpAuthType = env.SMTP_AUTH_TYPE || 'password';
  let smtpAuth;
  let smtpOAuth = null;
  if (smtpAuthType === 'microsoft-oauth2') {
    if (smtpHost.toLowerCase() !== 'smtp.office365.com' || smtpPort !== 587 || secure) {
      throw new Error('Microsoft OAuth requires smtp.office365.com, port 587, and SMTP_SECURE=false (STARTTLS)');
    }
    if (!env.SMTP_USER || env.SMTP_USER.length > 254 ||
        !emailAddress.test(env.SMTP_USER)) {
      throw new Error('Microsoft OAuth requires SMTP_USER to identify the authorized mailbox');
    }
    const identifier = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
    if (!identifier.test(env.SMTP_MICROSOFT_TENANT_ID) || !identifier.test(env.SMTP_MICROSOFT_CLIENT_ID)) {
      throw new Error('Microsoft OAuth requires valid SMTP_MICROSOFT_TENANT_ID and SMTP_MICROSOFT_CLIENT_ID');
    }
    if (!env.SMTP_MICROSOFT_CLIENT_SECRET || env.SMTP_MICROSOFT_CLIENT_SECRET.length < 32 ||
        /[\r\n]|change.?me|placeholder|your[-_ ]/i.test(env.SMTP_MICROSOFT_CLIENT_SECRET)) {
      throw new Error('Microsoft OAuth requires the generated SMTP_MICROSOFT_CLIENT_SECRET value');
    }
    if (env.SMTP_PASSWORD) throw new Error('Do not configure SMTP_PASSWORD with Microsoft OAuth');
    smtpAuth = { type: 'OAuth2', user: env.SMTP_USER };
    smtpOAuth = {
      tenantId: env.SMTP_MICROSOFT_TENANT_ID,
      clientId: env.SMTP_MICROSOFT_CLIENT_ID,
      clientSecret: env.SMTP_MICROSOFT_CLIENT_SECRET
    };
  } else if (smtpAuthType === 'password') {
    if ([env.SMTP_MICROSOFT_TENANT_ID, env.SMTP_MICROSOFT_CLIENT_ID, env.SMTP_MICROSOFT_CLIENT_SECRET].some(Boolean)) {
      throw new Error('Microsoft OAuth credentials require SMTP_AUTH_TYPE=microsoft-oauth2');
    }
    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
      throw new Error('SMTP_USER and SMTP_PASSWORD must be configured together');
    }
    if (production && (!env.SMTP_USER || !env.SMTP_PASSWORD)) {
      throw new Error('Authenticated, encrypted SMTP is required in production');
    }
    smtpAuth = env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined;
  } else {
    throw new Error('SMTP_AUTH_TYPE must be password or microsoft-oauth2');
  }
  let databaseUrl;
  try {
    databaseUrl = new URL(env.DATABASE_URL);
  } catch {
    throw new Error('DATABASE_URL must be an explicit PostgreSQL connection URL');
  }
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
      !databaseUrl.hostname || databaseUrl.pathname.length < 2 || databaseUrl.hash) {
    throw new Error('DATABASE_URL must identify a PostgreSQL host and database');
  }
  if ([...databaseUrl.searchParams.keys()].some(key => key.toLowerCase().startsWith('ssl'))) {
    throw new Error('Configure PostgreSQL TLS with DATABASE_SSL, not SSL parameters in DATABASE_URL');
  }
  if (env.DATABASE_SSL !== undefined && !['true', 'false'].includes(env.DATABASE_SSL)) {
    throw new Error('DATABASE_SSL must be true or false');
  }
  const database = {
    connectionString: env.DATABASE_URL,
    ssl: (env.DATABASE_SSL ?? String(production)) === 'true' ? { rejectUnauthorized: true } : false
  };
  const clientId = env.PAYPAL_SANDBOX_CLIENT_ID;
  const clientSecret = env.PAYPAL_SANDBOX_CLIENT_SECRET;
  if (Boolean(clientId) !== Boolean(clientSecret)) {
    throw new Error('Both PayPal Sandbox client ID and secret are required');
  }
  const planIds = {};
  for (const key of ['ruby_monthly', 'ruby_yearly', 'silver_monthly', 'silver_yearly', 'diamond_monthly', 'diamond_yearly']) {
    const value = env[`PAYPAL_${key.toUpperCase()}_PLAN_ID`];
    if (value && !/^P-[A-Z0-9]{24}$/.test(value)) throw new Error(`Invalid PayPal plan ID for ${key}`);
    if (value && !clientId) throw new Error('PayPal plan IDs require Sandbox credentials');
    if (value) planIds[key] = value;
  }
  return {
    root, production, origin: origin.origin, secret, database,
    host: env.HOST || '127.0.0.1',
    port: integer(env.PORT, 3000, 1, 65535, 'PORT'),
    trustProxy: integer(env.TRUST_PROXY_HOPS, 0, 0, 5, 'TRUST_PROXY_HOPS'),
    sessionSeconds: integer(env.SESSION_SECONDS, 86400, 300, 604800, 'SESSION_SECONDS'),
    resetSeconds: integer(env.RESET_SECONDS, 1800, 60, 3600, 'RESET_SECONDS'),
    python: env.PYTHON_PATH || env.PYTHON_EXECUTABLE || 'python3',
    chessScript: path.join(root, 'chess_service.py'),
    chessTimeoutMs: integer(env.CHESS_TIMEOUT_MS, 10000, 100, 30000, 'CHESS_TIMEOUT_MS'),
    smtp: {
      host: smtpHost,
      port: smtpPort,
      secure, requireTLS: production || (!localSmtp && !secure),
      auth: smtpAuth,
      connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000,
      logger: false, debug: false
    },
    smtpFrom, smtpOAuth,
    paypal: clientId ? { clientId, clientSecret, planIds } : null
  };
}

module.exports = { loadConfig, root };
