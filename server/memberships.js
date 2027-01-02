'use strict';

const { randomUUID } = require('node:crypto');
const { withTransaction } = require('./database');
const { plans, PayPalError, validatePlan, approvalUrl, createPayPalClient } = require('./paypal');

class MembershipError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function createMembershipService(db, config, injectedClient) {
  const client = injectedClient || (config.paypal ? createPayPalClient(config.paypal) : null);
  const select = async userId => (await db.query('SELECT * FROM memberships WHERE user_id = $1', [userId])).rows[0];
  const terminal = new Set(['CANCELLED', 'EXPIRED']);
  const statuses = new Set(['APPROVAL_PENDING', 'APPROVED', 'ACTIVE', 'SUSPENDED', 'CANCELLED', 'EXPIRED']);

  function availablePlans() {
    return Object.entries(plans).map(([key, plan]) => ({
      key, ...plan, currency: 'USD',
      available: Boolean(client && config.paypal?.planIds[key])
    }));
  }

  async function refresh(row) {
    if (!row.subscription_id) return row;
    if (!client) throw new PayPalError('PayPal Sandbox is not configured.');
    const subscription = await client.getSubscription(row.subscription_id);
    if (subscription.id !== row.subscription_id || subscription.plan_id !== row.plan_id ||
        subscription.custom_id !== row.request_id || subscription.plan_overridden === true ||
        (subscription.quantity != null && subscription.quantity !== '1') ||
        !statuses.has(subscription.status)) {
      throw new PayPalError('PayPal returned an unexpected subscription.');
    }
    const verifiedAt = new Date().toISOString();
    await db.query('UPDATE memberships SET status = $1, verified_at = $2 WHERE user_id = $3 AND request_id = $4',
      [subscription.status, verifiedAt, row.user_id, row.request_id]);
    return { ...row, status: subscription.status, verified_at: verifiedAt };
  }

  async function status(userId) {
    let row = await select(userId);
    if (!row) return { membership: null };
    row = await refresh(row);
    return {
      membership: {
        plan: row.plan_key,
        status: row.status,
        verifiedAt: row.verified_at,
        approvalUrl: row.status === 'APPROVAL_PENDING' ? row.approval_url : null
      }
    };
  }

  async function checkout(userId, key) {
    if (!Object.hasOwn(plans, key)) throw new MembershipError('Select a valid membership plan.', 400);
    const plan = plans[key];
    const planId = config.paypal?.planIds[key];
    if (!client || !planId) throw new MembershipError('This PayPal Sandbox plan is not configured.', 503);
    let existing = await select(userId);
    if (existing?.subscription_id) existing = await refresh(existing);
    if (existing && !terminal.has(existing.status)) {
      if (existing.status === 'APPROVAL_PENDING' && existing.plan_key === key && existing.approval_url) {
        return { approvalUrl: existing.approval_url };
      }
      throw new MembershipError('You already have an ongoing or unconfirmed subscription. Check its status before starting another.', 409);
    }
    validatePlan(await client.getPlan(planId), planId, plan);
    const requestId = randomUUID();
    await withTransaction(db, async transaction => {
      const user = await transaction.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
      if (!user.rowCount) throw new MembershipError('Account is no longer available.', 401);
      const { rows: [current] } = await transaction.query('SELECT * FROM memberships WHERE user_id = $1', [userId]);
      if (current && !terminal.has(current.status)) {
        throw new MembershipError('A subscription is already being processed.', 409);
      }
      await transaction.query(`INSERT INTO memberships (user_id, plan_key, plan_id, request_id, status, created_at)
        VALUES ($1, $2, $3, $4, 'CREATING', $5)
        ON CONFLICT(user_id) DO UPDATE SET plan_key=excluded.plan_key, plan_id=excluded.plan_id,
          request_id=excluded.request_id, subscription_id=NULL, approval_url=NULL, status='CREATING',
          created_at=excluded.created_at, verified_at=NULL`,
        [userId, key, planId, requestId, new Date().toISOString()]);
    });

    let subscription;
    let url;
    try {
      subscription = await client.createSubscription({
        plan_id: planId,
        custom_id: requestId,
        application_context: {
          brand_name: 'Can Play Chess',
          shipping_preference: 'NO_SHIPPING',
          user_action: 'SUBSCRIBE_NOW',
          return_url: `${config.origin}/#membership`,
          cancel_url: `${config.origin}/#membership`
        }
      }, requestId);
      if (!/^I-[A-Z0-9]+$/.test(subscription.id || '') ||
          subscription.plan_id !== planId || subscription.status !== 'APPROVAL_PENDING') {
        throw new PayPalError('PayPal returned an unexpected checkout.');
      }
      url = approvalUrl(subscription.links);
    } catch {
      throw new PayPalError('PayPal could not confirm the checkout. Contact an administrator before trying again.');
    }
    await db.query(`UPDATE memberships SET subscription_id = $1, approval_url = $2, status = 'APPROVAL_PENDING'
      WHERE user_id = $3 AND request_id = $4`, [subscription.id, url, userId, requestId]);
    return { approvalUrl: url };
  }

  return { availablePlans, status, checkout };
}

module.exports = { createMembershipService, MembershipError };
