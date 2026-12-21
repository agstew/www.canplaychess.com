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

test('membership pricing does not display payment totals or the current plan badge', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const plans = html.match(/<section id="tab-plans"[\s\S]*?<\/section>/)?.[0];
  assert.ok(plans);
  assert.doesNotMatch(plans, /Total Payments:|Current Plan:/);
  assert.match(plans, /class="pricing-grid"/);
});

test('the redesigned home page makes its main tasks and account requirements clear', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const home = html.match(/<section id="authGateScreen"[\s\S]*?(?=<section id="tab-learn")/)?.[0];
  assert.ok(home);
  const navbar = html.match(/<header class="topbar navbar">([\s\S]*?)<\/header>/)?.[1];
  assert.ok(navbar);
  assert.match(navbar, /<button[^>]*class="nav-toggle"[^>]*aria-controls="primarySiteNavigation"[^>]*aria-expanded="false"/);
  assert.match(navbar, /<nav class="nav-quick-links"[^>]*>[\s\S]*?💳 Membership[\s\S]*?ℹ️ About[\s\S]*?<\/nav>/);
  assert.match(navbar, /<div id="primarySiteNavigation" class="navbar-menu">[\s\S]*?<nav class="nav-links nav-tabs"/);
  assert.match(navbar, /<div id="primarySiteNavigation" class="navbar-menu">[\s\S]*?<\/nav>[\s\S]*?class="auth-controls user-bar"/);
  assert.doesNotMatch(navbar.match(/<div id="primarySiteNavigation"[\s\S]*?<\/div>/)?.[0] || '', /💳 Membership|ℹ️ About/);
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
  assert.match(sharedCss, /@media screen\s*\{[\s\S]*?\.navbar:has\(\.nav-toggle\) \.nav-toggle\s*\{\s*display:\s*inline-flex/);
  assert.match(sharedCss, /@media \(min-width:\s*761px\)[\s\S]*?\.navbar:has\(\.nav-toggle\) \.nav-quick-links/);
  assert.match(sharedCss, /\.navbar:has\(\.nav-toggle\) \.nav-toggle\s*\{\s*display:\s*inline-flex/);
  assert.match(sharedCss, /\.navbar:has\(\.nav-toggle\) \.nav-quick-links\s*\{/);
  assert.match(sharedCss, /\.navbar:has\(\.nav-toggle\) \.navbar-menu\.is-open\s*\{\s*display:\s*flex/);
  assert.match(sharedCss, /\.navbar:has\(\.nav-toggle\) \.navbar-menu\s*\{[\s\S]*position:\s*absolute[\s\S]*left:/);
  assert.match(sharedCss, /@media \(max-width:\s*560px\)[\s\S]*#cookie-banner[\s\S]*cookie-banner-actions/);
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  assert.match(app, /const \[menuOpen, setMenuOpen\] = useState\(false\)/);
  assert.match(app, /'aria-expanded': menuOpen/);
  assert.match(app, /REACT_NAV_ITEMS\.filter\(\(item\) => item\.route !== 'plans' && item\.route !== 'about'\)/);
  const reactNavbar = app.match(/function CanPlayChessReactNavbar\(\) \{[\s\S]*?\n\}\n\nlet reactNavbarRootInstance/)?.[0];
  assert.ok(reactNavbar);
  assert.doesNotMatch(reactNavbar, /Sign In \/ Register|homeNavSignInBtn/);
  assert.doesNotMatch(navbar, /Sign In \/ Register|homeNavSignInBtn/);
  assert.match(reactNavbar, /item\.route === 'playing-now'[\s\S]*?className: 'playing-now-icon'[\s\S]*?♟︎/);
  assert.match(sharedCss, /\.navbar:has\(\.nav-toggle\) \.playing-now-icon\s*\{[^}]*background:\s*#263448;[^}]*color:\s*#fff;/);
  assert.match(reactNavbar, /item\.route === 'arena'[\s\S]*?className: 'arena-icon'[\s\S]*?♞/);
  assert.match(navbar, /<span class="arena-icon" aria-hidden="true">♞<\/span> Play Arena/);
  assert.match(sharedCss, /\.arena-icon\s*\{[^}]*color:\s*#fff;[^}]*font-size:\s*1\.5rem;/);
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

test('mobile menu closes on outside click or Escape without blocking the toggle', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const effect = app.match(/  useEffect\(\(\) => \{\n    if \(!menuOpen\) return undefined;[\s\S]*?\n  \}, \[menuOpen\]\);/)?.[0];
  assert.ok(effect);
  const handlers = {};
  const inside = {};
  let open = true;
  let focused = false;
  const document = {
    querySelector(selector) {
      if (selector === '.navbar') return { contains: target => target === inside };
      if (selector === '.navbar .nav-toggle') return { focus() { focused = true; } };
      return null;
    },
    addEventListener(type, handler) { handlers[type] = handler; },
    removeEventListener(type) { delete handlers[type]; }
  };
  let cleanup;
  runInNewContext(effect, {
    document, menuOpen: true,
    setMenuOpen(value) { open = value; },
    useEffect(callback) { cleanup = callback(); }
  });
  handlers.pointerdown({ target: inside });
  assert.equal(open, true);
  handlers.pointerdown({ target: {} });
  assert.equal(open, false);
  open = true;
  handlers.keydown({ key: 'Escape' });
  assert.equal(open, false);
  assert.equal(focused, true);
  cleanup();
  assert.deepEqual(Object.keys(handlers), []);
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
