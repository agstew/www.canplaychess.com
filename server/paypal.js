'use strict';

const plans = Object.freeze({
  ruby_monthly: { tier: 'Ruby', interval: 'MONTH', amount: '30.00' },
  ruby_yearly: { tier: 'Ruby', interval: 'YEAR', amount: '240.00' },
  silver_monthly: { tier: 'Silver', interval: 'MONTH', amount: '50.00' },
  silver_yearly: { tier: 'Silver', interval: 'YEAR', amount: '480.00' },
  diamond_monthly: { tier: 'Diamond', interval: 'MONTH', amount: '70.00' },
  diamond_yearly: { tier: 'Diamond', interval: 'YEAR', amount: '720.00' }
});

class PayPalError extends Error {
  constructor(message) {
    super(message);
    this.status = 503;
  }
}

function cents(value) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(result) ? result : null;
}

function validatePlan(plan, expectedId, expected) {
  const cycles = plan?.billing_cycles;
  const cycle = Array.isArray(cycles) && cycles.length === 1 ? cycles[0] : null;
  const price = cycle?.pricing_scheme?.fixed_price;
  const setup = plan?.payment_preferences?.setup_fee;
  const tax = plan?.taxes?.percentage;
  if (plan?.id !== expectedId || plan.status !== 'ACTIVE' || plan.quantity_supported === true ||
      !cycle || cycle.tenure_type !== 'REGULAR' || cycle.sequence !== 1 ||
      cycle.total_cycles !== 0 || cycle.frequency?.interval_unit !== expected.interval ||
      cycle.frequency?.interval_count !== 1 || price?.currency_code !== 'USD' ||
      cents(price.value) !== cents(expected.amount) ||
      (cycle.pricing_scheme.tiers?.length > 0) ||
      (setup && (setup.currency_code !== 'USD' || cents(setup.value) !== 0)) ||
      (tax != null && cents(tax) !== 0)) {
    throw new PayPalError('The PayPal plan does not match the advertised price and billing period.');
  }
}

function approvalUrl(links) {
  const link = Array.isArray(links) ? links.find(item => item.rel === 'approve') : null;
  let url;
  try {
    url = new URL(link?.href);
  } catch {
    throw new PayPalError('PayPal did not provide a valid approval link.');
  }
  if (url.origin !== 'https://www.sandbox.paypal.com' || url.username || url.password) {
    throw new PayPalError('PayPal provided an unexpected approval link.');
  }
  return url.href;
}

function createPayPalClient(config, fetchImpl = fetch) {
  const base = 'https://api-m.sandbox.paypal.com';
  async function send(path, options) {
    let response;
    try {
      response = await fetchImpl(base + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(10000) });
    } catch {
      throw new PayPalError('PayPal Sandbox is unavailable. Please try again later.');
    }
    if (!response.ok) throw new PayPalError('PayPal Sandbox could not complete the request.');
    try {
      return await response.json();
    } catch {
      throw new PayPalError('PayPal Sandbox returned an invalid response.');
    }
  }
  async function request(path, { method = 'GET', body, requestId } = {}) {
    const credentials = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
    const token = await send('/v1/oauth2/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials'
    });
    if (typeof token.access_token !== 'string' || !token.access_token) {
      throw new PayPalError('PayPal Sandbox returned an invalid access token.');
    }
    return send(path, {
      method,
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
        ...(requestId ? { 'PayPal-Request-Id': requestId } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  }
  return {
    getPlan: id => request(`/v1/billing/plans/${encodeURIComponent(id)}`),
    createSubscription: (body, requestId) => request('/v1/billing/subscriptions', {
      method: 'POST', body, requestId
    }),
    getSubscription: id => request(`/v1/billing/subscriptions/${encodeURIComponent(id)}`)
  };
}

module.exports = { plans, PayPalError, validatePlan, approvalUrl, createPayPalClient };
