'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { openTestDatabase } = require('./database-fixture');
const { loadConfig } = require('../server/config');
const { plans, validatePlan, approvalUrl } = require('../server/paypal');
const { createMembershipService } = require('../server/memberships');

const planId = `P-${'A'.repeat(24)}`;
const approval = 'https://www.sandbox.paypal.com/checkoutnow?token=example';
const validPlan = () => ({
  id: planId, status: 'ACTIVE',
  billing_cycles: [{
    tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
    frequency: { interval_unit: 'MONTH', interval_count: 1 },
    pricing_scheme: { fixed_price: { currency_code: 'USD', value: '30.00' } }
  }]
});

async function setup(t, overrides = {}) {
  const db = await openTestDatabase(t);
  await db.query("INSERT INTO users VALUES ('u', 'u@example.com', 'hash', 'user', 'now')");
  const config = { origin: 'http://localhost:3000', paypal: { planIds: { ruby_monthly: planId } } };
  let created;
  const client = {
    getPlan: async () => validPlan(),
    createSubscription: async (body) => {
      created = { id: 'I-ABC123', plan_id: body.plan_id, custom_id: body.custom_id, status: 'APPROVAL_PENDING',
        links: [{ rel: 'approve', href: approval }] };
      return created;
    },
    getSubscription: async () => created,
    ...overrides
  };
  return { db, client, service: createMembershipService(db, config, client), current: () => created };
}

test('PayPal plan must exactly match advertised recurring price and approval origin', () => {
  assert.doesNotThrow(() => validatePlan(validPlan(), planId, plans.ruby_monthly));
  for (const change of [
    p => { p.billing_cycles[0].pricing_scheme.fixed_price.value = '30.01'; },
    p => { p.billing_cycles[0].frequency.interval_unit = 'YEAR'; },
    p => { p.payment_preferences = { setup_fee: { currency_code: 'USD', value: '1' } }; },
    p => { p.taxes = { percentage: '1' }; },
    p => { p.billing_cycles[0].total_cycles = 12; }
  ]) {
    const plan = validPlan();
    change(plan);
    assert.throws(() => validatePlan(plan, planId, plans.ruby_monthly));
  }
  assert.equal(approvalUrl([{ rel: 'approve', href: approval }]), approval);
  assert.throws(() => approvalUrl([{ rel: 'approve', href: 'https://www.sandbox.paypal.com.evil.example/' }]));
});

test('checkout verifies and refreshes a subscription and prevents duplicates', async (t) => {
  const { service, current } = await setup(t);
  assert.deepEqual(await service.status('u'), { membership: null });
  assert.deepEqual(await service.checkout('u', 'ruby_monthly'), { approvalUrl: approval });
  assert.deepEqual(await service.checkout('u', 'ruby_monthly'), { approvalUrl: approval });
  current().status = 'ACTIVE';
  const status = await service.status('u');
  assert.equal(status.membership.status, 'ACTIVE');
  assert.ok(status.membership.verifiedAt);
  assert.equal(status.membership.approvalUrl, null);
  await assert.rejects(service.checkout('u', 'ruby_monthly'), { status: 409 });
  await assert.rejects(service.checkout('u', '__proto__'), { status: 400 });
  current().custom_id = 'wrong';
  await assert.rejects(service.status('u'));
});

test('concurrent or unconfirmed creation cannot start a second subscription', async (t) => {
  let release;
  let calls = 0;
  const { service, db } = await setup(t, {
    createSubscription: async () => {
      calls++;
      await new Promise(resolve => { release = resolve; });
      throw new Error('network failure');
    }
  });
  const first = service.checkout('u', 'ruby_monthly');
  while (!release) await new Promise(resolve => setImmediate(resolve));
  await assert.rejects(service.checkout('u', 'ruby_monthly'), { status: 409 });
  release();
  await assert.rejects(first, /Contact an administrator/);
  assert.equal(calls, 1);
  assert.equal((await db.query('SELECT status FROM memberships WHERE user_id = $1', ['u'])).rows[0].status, 'CREATING');
  await assert.rejects(service.checkout('u', 'ruby_monthly'), { status: 409 });
});

test('PayPal Sandbox configuration requires paired credentials and valid plan IDs', () => {
  const env = {
    JWT_SECRET: randomBytes(48).toString('base64'), APP_ORIGIN: 'http://localhost:3000',
    SMTP_HOST: '127.0.0.1', SMTP_FROM: 'chess@example.com', DATABASE_URL: 'postgresql://localhost/chess'
  };
  assert.equal(loadConfig(env).paypal, null);
  assert.throws(() => loadConfig({ ...env, PAYPAL_SANDBOX_CLIENT_ID: 'id' }));
  assert.throws(() => loadConfig({ ...env, PAYPAL_RUBY_MONTHLY_PLAN_ID: planId }));
  assert.throws(() => loadConfig({ ...env, PAYPAL_SANDBOX_CLIENT_ID: 'id',
    PAYPAL_SANDBOX_CLIENT_SECRET: 'secret', PAYPAL_RUBY_MONTHLY_PLAN_ID: 'invalid' }));
  assert.equal(loadConfig({ ...env, PAYPAL_SANDBOX_CLIENT_ID: 'id', PAYPAL_SANDBOX_CLIENT_SECRET: 'secret',
    PAYPAL_RUBY_MONTHLY_PLAN_ID: planId }).paypal.planIds.ruby_monthly, planId);
});
