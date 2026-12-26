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
      document, window, pendingSignInRoute: null, playerAdminBackgroundView: 'home',
      VALID_VIEW_NAMES: new Set(['home', 'auth', 'plans', 'arena']),
      AppState: { user: null, currentView: 'home' }, CustomEvent: class {}, setTimeout() {}
    });
    assert.equal(home.hidden, route === 'plans');
    assert.equal(plans.hidden, route !== 'plans');
    assert.equal(classes.has('route-loading'), false);
    assert.equal(status.style.display, 'none');
  }
});

test('Player Admin sidebar is available only to signed-in players and stays off home', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
  const router = app.match(/function navigateTo\(viewName, updateHash = true\) \{[\s\S]*?\n\}\n\n(?=const navigateToRoute)/)?.[0];
  assert.ok(router);
  assert.match(html, /id="playerAdminSidebarToggle"[^>]*aria-controls="tab-player-admin"[^>]*aria-expanded="false"[^>]*hidden/);
  assert.match(html, /class="player-admin-sidebar-toggle-label"[^>]*>Show \/<br>Hide<\/span>/);
  assert.match(css, /\.player-admin-sidebar\s*\{[^}]*position:\s*fixed;[^}]*left:\s*0;[^}]*width:\s*48px;/);
  assert.match(css, /body:not\(\.view-player-admin\) \.sidebar-nav-label\s*\{\s*display:\s*none;/);
  const element = view => ({
    dataset: { view }, classList: { toggle() {}, add() {}, remove() {} }, style: {}, hidden: false
  });
  const home = element('home');
  const plans = element('plans');
  const admin = element('player-admin');
  const sidebar = { hidden: true };
  const arrow = {};
  const toggle = { hidden: true, attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
  const status = { style: {} };
  const document = {
    documentElement: { classList: { remove() {} } },
    body: { classList: { toggle() {} } },
    getElementById(id) {
      return {
        authGateScreen: home, 'route-loading-status': status,
        playerAdminSidebar: sidebar, playerAdminSidebarToggle: toggle, playerAdminSidebarArrow: arrow,
        paFaceTimeForm: { reset() {} }
      }[id] || null;
    },
    querySelectorAll: selector => selector === '.view' ? [home, plans, admin] : [],
    querySelector: () => null
  };
  const state = { user: { username: 'test' }, currentView: 'home' };
  const window = { location: { hash: '' }, dispatchEvent() {}, scrollTo() {} };
  const context = {
    document, window, AppState: state, pendingSignInRoute: null, playerAdminBackgroundView: 'home',
    VALID_VIEW_NAMES: new Set(['home', 'auth', 'plans', 'player-admin']),
    CustomEvent: class {}, setTimeout() {}, updateLearningAccess() {}, loadMatchHistory() {}
  };
  runInNewContext(`${router}
    navigateTo('home', false);
    if (!document.getElementById('playerAdminSidebarToggle').hidden) throw new Error('toggle visible on home');
    navigateTo('plans', false);
    if (document.getElementById('playerAdminSidebar').hidden) throw new Error('icon rail hidden on plans');
    navigateTo('player-admin', false);`, context);
  assert.equal(plans.hidden, false);
  assert.equal(admin.hidden, false);
  assert.equal(home.hidden, true);
  assert.equal(toggle.hidden, false);
  assert.equal(toggle.attributes['aria-expanded'], 'true');
  assert.equal(arrow.textContent, '←');
  runInNewContext("navigateTo(playerAdminBackgroundView, false);", context);
  assert.equal(plans.hidden, false);
  assert.equal(admin.hidden, true);
  assert.equal(sidebar.hidden, false);
  assert.equal(toggle.attributes['aria-expanded'], 'false');
  assert.equal(arrow.textContent, '→');
  runInNewContext("navigateTo('home', false);", context);
  assert.equal(toggle.hidden, true);
  assert.equal(sidebar.hidden, true);
  state.user = null;
  runInNewContext("navigateTo('auth', false);", context);
  assert.equal(sidebar.hidden, true);
  runInNewContext("navigateTo('plans', false);", context);
  assert.equal(plans.hidden, false);
  assert.equal(sidebar.hidden, true);
  assert.equal(toggle.hidden, true);
  runInNewContext("navigateTo('player-admin', false);", context);
  assert.equal(home.hidden, false);
  assert.equal(admin.hidden, true);
  assert.equal(sidebar.hidden, true);
  assert.equal(toggle.hidden, true);
  assert.equal(state.currentView, 'auth');
  assert.equal(context.pendingSignInRoute, 'player-admin');
});

test('standalone pages keep navigation links inside a collapsed disclosure', async () => {
  for (const file of ['membership-application.html', 'about.html', 'terms-of-use.html', 'fair-play-policy.html', 'cookie-policy.html']) {
    const html = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    const menu = html.match(/<details class="navigation-disclosure(?: no-print)?">([\s\S]*?)<\/details>/)?.[1];
    assert.ok(menu, `${file} should have a collapsed navigation disclosure`);
    assert.match(menu, /<summary aria-label="Show or Hide navigation">Show \/<br>Hide<\/summary>/);
    assert.match(menu, /<nav[^>]*>[\s\S]*?href="\.\/index\.html#arena"[\s\S]*?href="\.\/index\.html#player-admin"[\s\S]*?<\/nav>/);
  }
});

test('membership pricing does not display payment totals or the current plan badge', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const plans = html.match(/<section id="tab-plans"[\s\S]*?<\/section>/)?.[0];
  assert.ok(plans);
  assert.doesNotMatch(plans, /Total Payments:|Current Plan:/);
  assert.match(plans, /class="pricing-grid"/);
});

test('paid membership selection fails without recording a payment until checkout is available', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const branch = app.match(/  if \(cleanUrl === '\/api\/subscription\/select'\) \{[\s\S]*?\n  \}(?=\n  if \(cleanUrl === '\/api\/subscription\/cancel-email'\))/)?.[0];
  assert.ok(branch);
  const payments = [];
  const state = { user: { username: 'test' }, token: 'test-token' };
  for (const plan of ['inside_monthly', 'inside_yearly', 'noads_monthly', 'noads_yearly']) {
    const result = runInNewContext(`(async () => { ${branch} })()`, {
      cleanUrl: '/api/subscription/select', body: { plan }, state,
      STATIC_FALLBACK_STATE: { payments }
    });
    await assert.rejects(result, /unavailable.*No payment was taken/);
    assert.match(html, new RegExp(`<button[^>]*data-plan="${plan}"[^>]*disabled[^>]*aria-describedby="paidPlanNotice"`));
  }
  assert.equal(payments.length, 0);
  const free = await runInNewContext(`(async () => { ${branch} })()`, {
    cleanUrl: '/api/subscription/select', body: { plan: 'free_ads' }, state,
    STATIC_FALLBACK_STATE: { payments }
  });
  assert.equal(free.user.plan, 'free_ads');
  assert.equal(payments.length, 0);
  assert.match(html, /Store checkout is temporarily unavailable\. No orders or payments can be accepted\./);
});

test('the redesigned home page makes its main tasks and account requirements clear', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const home = html.match(/<section id="authGateScreen"[\s\S]*?(?=<section id="tab-learn")/)?.[0];
  assert.ok(home);
  const navbar = html.match(/<header class="topbar navbar">([\s\S]*?)<\/header>/)?.[1];
  assert.ok(navbar);
  assert.doesNotMatch(navbar, /nav-toggle|navbar-menu/);
  assert.match(navbar, /<nav class="nav-quick-links"[^>]*>[\s\S]*?💳 Membership[\s\S]*?ℹ️ About[\s\S]*?<\/nav>/);
  assert.match(html, /<nav class="nav-links nav-tabs player-admin-sidebar-nav"[^>]*>[\s\S]*?Play Arena[\s\S]*?Player Admin[\s\S]*?<\/nav>/);
  const editorial = home
    .replace(/<aside class="auth-gate-card"[\s\S]*?<\/aside>|<aside id="homeAdBannerBar"[\s\S]*?<\/aside>/g, ' ')
    .replace(/<[^>]*>/g, ' ');
  const editorialWordCount = editorial.match(/\b[\w]+\b/g)?.length ?? 0;
  assert.ok(editorialWordCount >= 900 && editorialWordCount <= 1100, `homepage copy has ${editorialWordCount} words`);
  assert.match(html, /<a class="skip-link" href="#app-root">Skip to main content<\/a>/);
  assert.match(html, /name="description" content="Play chess online, challenge Stockfish/);
  assert.match(home, /<h1 id="homeTitle"/);
  assert.equal((home.match(/<h1\b/g) || []).length, 1);
  for (const id of ['home-ways', 'home-steps', 'home-learning', 'home-profile', 'home-faq', 'home-accessibility', 'homeAuthCard']) {
    assert.match(home, new RegExp(`id="${id}"`));
  }
  for (const route of ['players', 'play-ai', 'practice', 'tournaments']) {
    assert.match(home, new RegExp(`href="#${route}" data-route="${route}"`));
  }
  assert.match(home, /aria-controls="socialAuthSection"/);
  assert.match(home, /aria-controls="emailAuthSection"/);
  assert.match(home, /role="tabpanel" aria-labelledby="authMethodSocialTab"/);
  assert.match(home, /role="tabpanel" aria-labelledby="authMethodEmailTab"/);
  assert.match(home, /autocomplete="username"/);
  assert.match(home, /autocomplete="email"/);
  assert.match(home, /autocomplete="new-password"/);
  assert.match(home, /autocomplete="current-password"/);
  assert.match(home, /aria-live="assertive"/);
  assert.match(home, /Read the moves and solution/);

  const css = await readFile(new URL('../home.css', import.meta.url), 'utf8');
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /forced-colors:\s*active/);
  assert.match(css, /@media \(max-width: 560px\)/);
  const sharedCss = await readFile(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(sharedCss, /@media \(max-width:\s*760px\)[\s\S]*?\.navbar:has\(\.nav-quick-links\)/);
  assert.match(sharedCss, /@media \(max-width:\s*560px\)[\s\S]*#cookie-banner[\s\S]*cookie-banner-actions/);
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const reactNavbar = app.match(/function CanPlayChessReactNavbar\(\) \{[\s\S]*?\n\}\n\nlet reactNavbarRootInstance/)?.[0];
  assert.ok(reactNavbar);
  assert.doesNotMatch(reactNavbar, /Sign In \/ Register|homeNavSignInBtn/);
  assert.doesNotMatch(navbar, /Sign In \/ Register|homeNavSignInBtn/);
  assert.doesNotMatch(reactNavbar, /nav-toggle|navbar-menu/);
  assert.match(sharedCss, /\.player-admin-sidebar-nav \.playing-now-icon\s*\{[^}]*background:\s*#263448;[^}]*color:\s*#fff;/);
  assert.match(html, /<span class="arena-icon" aria-hidden="true">♞<\/span>[\s\S]*?<span class="sidebar-nav-label">Play Arena<\/span>/);
  assert.match(sharedCss, /\.arena-icon\s*\{[^}]*color:\s*#fff;[^}]*font-size:\s*1\.5rem;/);
});

test('collapsed sidebar icons have names and destinations for each navigation link', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const nav = html.match(/<nav class="nav-links nav-tabs player-admin-sidebar-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav);
  const links = [...nav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)];
  assert.equal(links.length, 8);
  for (const [, attributes, content] of links) {
    assert.match(attributes, /href="[^"]+"/);
    assert.match(attributes, /aria-label="[^"]+"/);
    assert.match(attributes, /title="[^"]+"/);
    assert.match(content, /class="sidebar-nav-icon"/);
    assert.match(content, /class="sidebar-nav-label"/);
  }
});

test('profile tabs support arrow keys and keep selected panels in sync', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const start = app.indexOf('  function setAuthMethodTab(method) {');
  const end = app.indexOf("  socialTab?.addEventListener('click'", start);
  assert.ok(start >= 0 && end > start);
  const tabHandlers = app.slice(start, end);
  const makeElement = () => {
    const element = {
      attributes: {},
      hidden: false,
      focused: false,
      setAttribute(name, value) { this.attributes[name] = value; },
      focus() { this.focused = true; }
    };
    element.classList = {
      toggle(name, active) { if (name === 'hidden') element.hidden = active; },
      add() {}
    };
    return element;
  };
  const socialTab = makeElement();
  const emailTab = makeElement();
  const socialSection = makeElement();
  const emailSection = makeElement();
  const testState = { prevented: false };
  runInNewContext(`${tabHandlers}\nhandleAuthTabKeydown({currentTarget: socialTab, key: 'ArrowRight', preventDefault() { testState.prevented = true; }});`, {
    socialTab, emailTab, socialSection, emailSection,
    testState,
    authErrorBox: { classList: { add() {} } }
  });
  assert.equal(testState.prevented, true);
  assert.equal(emailTab.focused, true);
  assert.equal(emailTab.attributes['aria-selected'], 'true');
  assert.equal(emailTab.attributes.tabindex, '0');
  assert.equal(socialTab.attributes['aria-selected'], 'false');
  assert.equal(socialTab.attributes.tabindex, '-1');
  assert.equal(socialSection.hidden, true);
  assert.equal(emailSection.hidden, false);
});

test('sidebar toggle and Escape close the sidebar and restore focus', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const handlersCode = app.match(/const playerAdminSidebarToggle = document\.getElementById\('playerAdminSidebarToggle'\);[\s\S]*?document\.addEventListener\('keydown'[\s\S]*?\n\}\);/)?.[0];
  assert.ok(handlersCode);
  const handlers = {};
  let focused = false;
  let destination;
  const toggle = { hidden: false, addEventListener(type, handler) { handlers[type] = handler; }, focus() { focused = true; } };
  const document = {
    getElementById() { return toggle; },
    addEventListener(type, handler) { handlers[type] = handler; }
  };
  const AppState = { currentView: 'plans' };
  runInNewContext(handlersCode, {
    document, AppState, playerAdminBackgroundView: 'plans',
    navigateTo(value) { destination = value; }
  });
  handlers.click();
  assert.equal(destination, 'player-admin');
  AppState.currentView = 'player-admin';
  handlers.keydown({ key: 'Escape' });
  assert.equal(destination, 'plans');
  assert.equal(focused, true);
});

test('all main site pages offer the same navigation links and icons', async () => {
  const expected = [
    ['#arena', '♞ Play Arena'], ['#play-ai', '🤖 Play AI'], ['#players', '🌐 Play Online'],
    ['#playing-now', '♟ Playing Now'], ['#leaderboard', '🏆 Leaderboard'], ['#plans', '💳 Membership'],
    ['membership-application.html', '📝 Membership Application'],
    ['#tournaments', '🏛️ Tournaments & TV'], ['#player-admin', '⚙️ Player Admin'], ['about.html', 'ℹ️ About']
  ];
  for (const page of ['index.html', 'about.html', 'cookie-policy.html', 'fair-play-policy.html', 'terms-of-use.html', 'membership-application.html']) {
    const html = await readFile(new URL(`../${page}`, import.meta.url), 'utf8');
    const navs = [...html.matchAll(/<nav class="(?:nav-links[^"]*|nav-quick-links)"[^>]*>([\s\S]*?)<\/nav>/g)];
    assert.ok(navs.length, `${page} has a main navbar`);
    const navMarkup = navs.map(([, markup]) => markup).join('\n');
    const links = [...navMarkup.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)]
      .map(([, href, text]) => [href, text.replace(/<[^>]+>/g, '').replace('&#9822;', '♞').replace('&amp;', '&').replace(/♟[\uFE0E\uFE0F]/g, '♟').trim()]);
    assert.match(navMarkup, /<span class="playing-now-icon" aria-hidden="true">♟[︎️]<\/span>/, page);
    assert.equal(links.length >= expected.length, true, page);
    for (const [expectedHref, expectedText] of expected) {
      const actual = links.find(([href, text]) => {
        const target = expectedHref === 'membership-application.html' ? href.split('#')[0] : href;
        return target.endsWith(expectedHref) && text === expectedText;
      });
      assert.ok(actual, `${page}: ${expectedText} target`);
    }
  }
});
