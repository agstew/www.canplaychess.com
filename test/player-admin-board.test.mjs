import test from 'node:test';
import assert from 'node:assert/strict';

test('Player Admin connects to the board and accepts only its account status', async () => {
  const origin = 'https://chess-matchmaking-production.up.railway.app';
  const listeners = {};
  const sent = [];
  const popup = {
    closed: false,
    postMessage(data, target) { sent.push({ data, target }); },
    focus() {}
  };
  const button = { addEventListener(type, listener) { listeners[type] = listener; } };
  const status = { textContent: '' };
  let openUrl;
  let timer;
  const originalInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  globalThis.setInterval = fn => { timer = fn; return 1; };
  globalThis.clearInterval = () => {};
  globalThis.document = {
    getElementById(id) { return id === 'paBoardAccountButton' ? button : status; }
  };
  globalThis.window = {
    onlineBoardUrl: () => `${origin}/#profile=KnightAlias`,
    open(url) { openUrl = url; return popup; },
    addEventListener(type, listener) { listeners[type] = listener; }
  };
  try {
    await import('../player-admin-board.mjs');
    listeners.click();
    assert.equal(new URLSearchParams(new URL(openUrl).hash.slice(1)).get('profile'), 'KnightAlias');
    assert.equal(new URLSearchParams(new URL(openUrl).hash.slice(1)).get('admin'), '1');
    assert.deepEqual(sent[0], { data: { type: 'cpc:board-account-request' }, target: origin });
    const account = { type: 'cpc:board-account', guest: false, username: 'Knight', rating: 1450, provisional: false };
    listeners.message({ origin: 'https://example.invalid', source: popup, data: account });
    listeners.message({ origin, source: {}, data: account });
    assert.match(status.textContent, /Connecting/);
    listeners.message({ origin, source: popup, data: { type: 'cpc:board-account', guest: true } });
    assert.match(status.textContent, /Sign in/);
    listeners.message({ origin, source: popup, data: account });
    assert.match(status.textContent, /Knight.*1450/);
    listeners.message({ origin, source: popup, data: { ...account, rating: 'invalid' } });
    assert.match(status.textContent, /invalid/);
    popup.closed = true;
    timer();
    assert.match(status.textContent, /Reopen/);
  } finally {
    globalThis.setInterval = originalInterval;
    globalThis.clearInterval = originalClearInterval;
    delete globalThis.document;
    delete globalThis.window;
  }
});
