import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

test('deep links hide the home view while routing and report a stalled load', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const script = html.match(/<script id="initial-route">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script);
  assert.match(html, /html\.route-loading #authGateScreen\s*\{\s*display:\s*none\s*!important/);

  for (const hash of ['', '#home', '#auth', '#leaderboard']) {
    const classes = new Set();
    const status = { style: {}, setAttribute(name, value) { this[name] = value; } };
    let timeout;
    const document = {
      documentElement: { classList: {
        add: name => classes.add(name),
        remove: name => classes.delete(name),
        contains: name => classes.has(name)
      } },
      getElementById: () => status
    };
    runInNewContext(script, {
      location: { hash }, document,
      setTimeout: (callback, delay) => { assert.equal(delay, 15000); timeout = callback; }
    });
    assert.equal(classes.has('route-loading'), hash === '#leaderboard');
    if (timeout) {
      timeout();
      assert.equal(classes.has('route-loading'), false);
      assert.match(status.textContent, /Refresh and try again/);
      assert.equal(status.role, 'alert');
    }
  }
});

test('the router reveals the requested view or the sign-in gate', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const router = app.match(/function navigateTo\(viewName, updateHash = true\) \{[\s\S]*?\n\}\n\n(?=const navigateToRoute)/)?.[0];
  assert.ok(router);
  for (const route of ['plans', 'arena']) {
    const classes = new Set(['route-loading']);
    const element = view => ({
      dataset: { view }, classList: { toggle() {}, add() {}, remove() {} }, style: {}, hidden: false
    });
    const home = element('home');
    const plans = element('plans');
    const status = { style: {} };
    const document = {
      documentElement: { classList: { remove: name => classes.delete(name) } },
      body: { classList: { toggle() {} } },
      getElementById: id => ({ authGateScreen: home, 'route-loading-status': status }[id] || null),
      querySelectorAll: selector => selector === '.view' ? [home, plans] : [],
      querySelector: () => null
    };
    const window = { location: { hash: `#${route}` }, dispatchEvent() {}, scrollTo() {} };
    runInNewContext(`${router}\nnavigateTo('${route}', false);`, {
      document, window, pendingSignInRoute: null,
      VALID_VIEW_NAMES: new Set(['home', 'auth', 'plans', 'arena']),
      AppState: { user: null, currentView: 'home' }, CustomEvent: class {}, setTimeout() {}
    });
    assert.equal(home.hidden, route === 'plans');
    assert.equal(plans.hidden, route !== 'plans');
    assert.equal(classes.has('route-loading'), false);
    assert.equal(status.style.display, 'none');
  }
});

test('all main site pages offer the same navigation links and icons', async () => {
  const expected = [
    ['#arena', '♞ Play Arena'], ['#play-ai', '🤖 Play AI'], ['#players', '🌐 Play Online'],
    ['#playing-now', '♟️ Playing Now'], ['#leaderboard', '🏆 Leaderboard'], ['#plans', '💳 Membership'],
    ['membership-application.html', '📝 Membership Application'],
    ['#tournaments', '🏛️ Tournaments & TV'], ['#player-admin', '⚙️ Player Admin'], ['about.html', 'ℹ️ About']
  ];
  for (const page of ['index.html', 'about.html', 'cookie-policy.html', 'fair-play-policy.html', 'terms-of-use.html', 'membership-application.html']) {
    const html = await readFile(new URL(`../${page}`, import.meta.url), 'utf8');
    const nav = html.match(/<nav class="nav-links[^"]*"[^>]*>([\s\S]*?)<\/nav>/);
    assert.ok(nav, `${page} has a main navbar`);
    const links = [...nav[1].matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
      .map(([, href, text]) => [href, text.replace(/<[^>]+>/g, '').replace('&#9822;', '♞').replace('&amp;', '&').trim()]);
    assert.match(nav[1], /<span class="playing-now-icon" aria-hidden="true">♟️<\/span>/, page);
    assert.equal(links.length >= expected.length, true, page);
    for (let i = 0; i < expected.length; i++) {
      const target = expected[i][0] === 'membership-application.html' ? links[i][0].split('#')[0] : links[i][0];
      assert.ok(target.endsWith(expected[i][0]), `${page}: ${expected[i][1]} target`);
      assert.equal(links[i][1], expected[i][1], page);
    }
  }
});
