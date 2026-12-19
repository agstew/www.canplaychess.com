import test from 'node:test';
import assert from 'node:assert/strict';

test('ad slots wait for consent, the script and a nonzero width', async () => {
  const slots = [makeSlot(200), makeSlot(0)];
  let consent = 'essential_only';
  let loader;
  let observer;
  let pushes = 0;
  const row = {
    style: {},
    setAttribute() {},
    append() {},
    remove() { this.isConnected = false; }
  };
  globalThis.document = {
    createElement(tag) {
      if (tag === 'aside') return row;
      if (tag === 'script') return {};
      return { dataset: {}, set innerHTML(value) {} };
    },
    head: { append(script) { loader = script; } },
    body: { classList: { toggle() {} } },
    querySelector(selector) {
      if (selector === '.home-footer') return { before() { row.isConnected = true; } };
      return null;
    },
    querySelectorAll(selector) {
      if (selector.startsWith('ins[data-ad-slot]')) {
        return slots.filter(slot => !slot.dataset.adsenseInitialized && !slot.status);
      }
      return [];
    }
  };
  globalThis.localStorage = { getItem: () => consent };
  globalThis.window = {
    adsbygoogle: {
      push() {
        const slot = slots.find(item => item.classes.has('adsbygoogle') && !item.status);
        assert.ok(slot);
        assert.ok(slot.offsetWidth > 0);
        slot.status = 'done';
        pushes++;
      }
    }
  };
  globalThis.ResizeObserver = class {
    constructor(callback) { this.callback = callback; observer = this; }
    observe() {}
    unobserve() {}
  };
  const originalSetInterval = globalThis.setInterval;
  globalThis.setInterval = () => 0;
  try {
    const ads = await import('../site-ads.mjs');
    ads.setAdAudience(null);
    assert.equal(loader, undefined);
    consent = 'accepted_all';
    ads.initGoogleAdsenseUnit();
    assert.ok(loader);
    assert.equal(pushes, 0);
    assert.equal(slots[0].classes.has('adsbygoogle'), false);

    slots[0].offsetWidth = 0;
    loader.onload();
    assert.equal(pushes, 0);
    slots[0].offsetWidth = 200;
    observer.callback();
    assert.equal(pushes, 1);
    observer.callback();
    assert.equal(pushes, 1);

    slots[1].offsetWidth = 300;
    observer.callback();
    assert.equal(pushes, 2);
  } finally {
    globalThis.setInterval = originalSetInterval;
    delete globalThis.document;
    delete globalThis.localStorage;
    delete globalThis.window;
    delete globalThis.ResizeObserver;
  }
});

function makeSlot(width) {
  const classes = new Set();
  return {
    offsetWidth: width,
    dataset: {},
    classes,
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); }
    }
  };
}
