'use strict';

const nodemailer = require('nodemailer');

function createMailer(config, fetchToken = fetch) {
  const mailer = nodemailer.createTransport(config.smtp);
  if (!config.smtpOAuth) return mailer;
  const oauth = config.smtpOAuth;
  let cached;
  let pending;

  async function requestToken() {
    const response = await fetchToken(`https://login.microsoftonline.com/${oauth.tenantId}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: oauth.clientId,
        client_secret: oauth.clientSecret,
        grant_type: 'client_credentials',
        scope: 'https://outlook.office365.com/.default'
      }),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('Microsoft 365 token request was rejected.');
    const data = await response.json();
    if (!data || typeof data.access_token !== 'string' || !/^[\x21-\x7e]+$/.test(data.access_token) ||
        typeof data.token_type !== 'string' || data.token_type.toLowerCase() !== 'bearer' || !Number.isInteger(data.expires_in) ||
        data.expires_in <= 60 || data.expires_in > 86400) {
      throw new Error('Microsoft 365 returned an invalid token response.');
    }
    return { token: data.access_token, expires: Date.now() + (data.expires_in - 60) * 1000 };
  }

  function getToken(renew) {
    if (pending) return pending;
    if (renew) cached = undefined;
    if (cached && cached.expires > Date.now()) return Promise.resolve(cached);
    pending = requestToken().then(token => {
      cached = token;
      return token;
    }).finally(() => {
      pending = undefined;
    });
    return pending;
  }

  mailer.set('oauth2_provision_cb', (user, renew, callback) => {
    if (user !== config.smtp.auth.user) {
      callback(new Error('Microsoft 365 mailbox does not match the configured sender account.'));
      return;
    }
    getToken(renew).then(({ token, expires }) => callback(null, token, expires),
      () => callback(new Error('Microsoft 365 email authentication is unavailable; check application permissions and credentials.')));
  });
  return mailer;
}

module.exports = { createMailer };
