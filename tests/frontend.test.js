const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadFrontend(hash) {
  const elements = new Map();
  const handlers = {};
  class Element {
    constructor() {
      this.hidden = false;
      this.open = false;
      this.dataset = {};
      this.textContent = "";
      this.value = "";
      this.options = [];
      this.children = [];
      this.attributes = {};
      this.elements = { boardTheme: {}, showLegal: {}, showCoordinates: {}, sound: {},
        pieceStyle: {}, coordinatePosition: {}, highlightLastMove: {}, moveMethod: {},
        backgroundTheme: {}, pieceAnimation: {}, winCelebration: {}, resultAnimations: {}, specialThemes: {}, soundTheme: {},
        autoQueen: {}, confirmResignOrDraw: {}, confirmMove: {}, focusMode: {}, whiteOnBottom: {}, castlingMethod: {}, showTimestamps: {},
        darkMode: {}, showPieceIcons: {}, siteBackground: {},
        username: {}, firstName: {}, lastName: {}, location: {}, country: {}, timeZone: {}, aboutMe: {}, avatar: {}, flair: {} };
      this.submit = {};
    }
    addEventListener(type, handler) { this[type] = handler; }
    setAttribute(name, value) { this.attributes[name] = value; }
    getAttribute(name) { return this.attributes[name] ?? null; }
    removeAttribute(name) { delete this.attributes[name]; }
    replaceChildren(...children) { this.children = [...children]; }
    append(...children) { this.children.push(...children); }
    appendChild(child) { this.children.push(child); }
    querySelector() { return this.submit; }
    closest() { return null; }
    reset() {}
    focus() {}
    scrollIntoView() {}
    showModal() {
      if (this.open) throw new Error("Dialog is already open");
      this.open = true;
    }
    close() { this.open = false; }
  }
  const getElement = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  for (const key of ["username", "firstName", "lastName", "location", "country", "timeZone", "aboutMe", "avatar", "flair"]) {
    getElement("profile-form").elements[key] = new Element();
  }
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const menuPageLinks = [...html.match(/<nav id="site-menu"[\s\S]*?<\/nav>/)[0].matchAll(/<a href="(#[^"]+)">([^<]+)<\/a>/g)].map(([, href, label]) => {
    const element = new Element();
    element.setAttribute("href", href);
    element.textContent = label;
    return element;
  });
  const pageSections = [...html.matchAll(/<section\b([^>]*data-page="(outside|inside)"[^>]*)>/g)].map(([, attributes, page]) => {
    const id = attributes.match(/\bid="([^"]+)"/)?.[1];
    const element = id ? getElement(id) : new Element();
    element.id = id || "";
    element.dataset.page = page;
    return element;
  });
  const sharedControls = [...html.matchAll(/<(input|select) id="([^"]+)"[^>]*data-shared-preference="([^"]+)"[^>]*>/g)].map(([tag, kind, id, key]) => {
    const element = getElement(id);
    element.dataset.sharedPreference = key;
    element.tagName = kind.toUpperCase();
    element.type = tag.match(/type="([^"]+)"/)?.[1] || "select-one";
    if (!(getElement("settings-form").elements[key] instanceof Element)) {
      getElement("settings-form").elements[key] = new Element();
    }
    return element;
  });
  const categories = [...html.matchAll(/<button type="button" data-settings-category="([^"]+)"[^>]*data-settings-keywords="([^"]+)"[^>]*>([^<]+)<\/button>/g)].map(([, category, keywords, text]) => {
    const element = new Element();
    element.dataset = { settingsCategory: category, settingsKeywords: keywords };
    element.textContent = text.replace("&amp;", "&");
    return element;
  });
  const courseCategories = [...html.matchAll(/<button[^>]*data-course-category="([^"]+)"[^>]*>([^<]+)<\/button>/g)].map(([, category, text]) => {
    const element = new Element();
    element.dataset.courseCategory = category;
    element.textContent = text;
    return element;
  });
  const panels = [...html.matchAll(/<section id="(settings-[^"]+)"[^>]*data-settings-panel="([^"]+)"/g)].map(([, id, category]) => {
    const element = getElement(id);
    element.dataset.settingsPanel = category;
    return element;
  });
  const looks = [...html.matchAll(/<button type="button" data-look="([^"]+)"/g)].map(([, name]) => {
    const element = new Element();
    element.dataset.look = name;
    return element;
  });
  const lookPanels = [...html.matchAll(/<div id="(look-[^"]+)"[^>]*data-look-panel="([^"]+)"/g)].map(([, id, name]) => {
    const element = getElement(id);
    element.dataset.lookPanel = name;
    return element;
  });
  const presets = [...html.matchAll(/<button class="secondary-button" type="button" data-board-preset="([^"]+)"/g)].map(([, name]) => {
    const element = new Element();
    element.dataset.boardPreset = name;
    return element;
  });
  const location = { hash, pathname: "/", search: "" };
  const window = {
    addEventListener: (type, handler) => { handlers[type] = handler; },
    history: { replaceState: (_state, _title, url) => { location.hash = new URL(url, "http://localhost").hash; } }
  };
  const context = vm.createContext({
    document: {
      getElementById: getElement,
      createElement: () => new Element(),
      querySelectorAll: selector => selector === "[data-settings-category]" ? categories
        : selector === "[data-settings-panel]" ? panels
        : selector === "[data-shared-preference]" ? sharedControls
        : selector === "[data-course-category]" ? courseCategories
        : selector === "[data-look]" ? looks : selector === "[data-look-panel]" ? lookPanels
        : selector === "[data-board-preset]" ? presets
        : selector === '[data-page="outside"]' ? pageSections.filter(section => section.dataset.page === "outside")
        : selector === '[data-page="inside"]' ? pageSections.filter(section => section.dataset.page === "inside")
        : selector === '#site-menu a[href^="#"]' ? menuPageLinks : [],
      addEventListener: () => {}
    },
    window,
    location,
    URLSearchParams,
    fetch: async url => url === "/api/membership/plans"
      ? { ok: true, json: async () => ({ plans: [] }) }
      : { status: 401 },
    console,
    stopOnlineGame: () => {},
    restoreOnlineGame: async () => {}
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../frontend.js"), "utf8"), context);
  return { elements, location, handlers, context, categories, courseCategories, panels, looks, lookPanels, presets, pageSections, menuPageLinks };
}

test("the landing page publishes at least 3500 words of original reading", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const reading = html.match(/<section id="landing-guide"[\s\S]*?<\/section>/)?.[0];
  assert.ok(reading, "Landing-page reading must exist");
  const text = reading.replace(/<[^>]*>/g, " ").replace(/&[^;]+;/g, " ");
  const words = text.match(/\b[A-Za-z0-9]+(?:['-][A-Za-z0-9]+)*\b/g) || [];
  assert.ok(words.length >= 3500, `Expected at least 3500 words; found ${words.length}`);
});

test("the footer formats local dates consistently across year boundaries", () => {
  const app = loadFrontend("");
  const footerDate = app.elements.get("footer-date");
  assert.ok(footerDate.textContent, "The footer date is populated at startup");
  vm.runInContext("updateFooterDate(new Date(2026, 0, 1, 0, 30))", app.context);
  assert.equal(footerDate.textContent, "January 1, 2026");
  assert.equal(footerDate.attributes.datetime, "2026-01-01");
  vm.runInContext("updateFooterDate(new Date(2026, 11, 31, 0, 30))", app.context);
  assert.equal(footerDate.textContent, "December 31, 2026");
  assert.equal(footerDate.attributes.datetime, "2026-12-31");
});

test("the public homepage advertises chess and sign-in reveals the inside page", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  const outside = app.pageSections.filter(section => section.dataset.page === "outside");
  const inside = app.pageSections.filter(section => section.dataset.page === "inside");
  assert.ok(outside.length > 0 && inside.length > 0);
  assert.ok(outside.every(section => !section.hidden));
  assert.ok(inside.every(section => section.hidden));
  vm.runInContext('setUser({id:"player",role:"user"})', app.context);
  assert.ok(outside.every(section => section.hidden));
  assert.deepEqual(inside.filter(section => !section.hidden).map(section => section.id), ["inside"]);
  assert.equal(app.location.hash, "#inside");
  assert.equal(app.elements.get("home-link").attributes.href, "#inside");
  vm.runInContext("setUser(null)", app.context);
  assert.ok(outside.every(section => !section.hidden));
  assert.ok(inside.every(section => section.hidden));
  assert.equal(app.elements.get("home-link").attributes.href, "#home");
});

test("inside href links open settings and navigate sections without resetting a game", async () => {
  const app = loadFrontend("#inside");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext(`
    currentUser={id:"player"};gameReady=true;
    let openedCategory=null;let resets=0;let focusActive=true;
    function openSettings(category){openedCategory=category;}
    function setFocusMode(value){focusActive=value;}
    function resetGame(){resets++;}
  `, app.context);
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  const dashboard = html.match(/<nav class="inside-links" aria-label="Your chess features"[\s\S]*?<\/nav>/)[0];
  const links = [...dashboard.matchAll(/href="(#[^"]+)"/g)].map(([, href]) => href);
  for (const hash of links) {
    app.location.hash = hash;
    let scrolled = false;
    const target = app.pageSections.find(section => `#${section.id}` === hash);
    if (target) target.scrollIntoView = () => { scrolled = true; };
    app.handlers.hashchange();
    if (hash.startsWith("#settings-")) {
      assert.equal(vm.runInContext("openedCategory", app.context), hash.slice("#settings-".length));
    } else {
      assert.equal(scrolled, true, hash);
    }
    assert.equal(vm.runInContext("resets", app.context), 0);
  }
  assert.equal(vm.runInContext("focusActive", app.context), false);
});

test("signed-in page views preserve games and history navigation", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext(`
    currentUser={id:"player",role:"user"};
    gameReady=true;gameScriptPromise=Promise.resolve();
    let resets=0;let moves=[];
    function setGamePreferences(){}
    function resetGame(){resets++;moves=[];}
    function setFocusMode(){}
  `, app.context);
  app.location.hash = "#play";
  app.handlers.hashchange();
  await new Promise(resolve => setImmediate(resolve));
  const resets = vm.runInContext("resets", app.context);
  vm.runInContext('moves=["e4","e5"]', app.context);
  for (const link of app.menuPageLinks) {
    const hash = link.getAttribute("href");
    app.location.hash = hash;
    app.handlers.hashchange();
    assert.deepEqual(app.pageSections.filter(section => !section.hidden).map(section => section.id), [hash.slice(1)]);
    assert.equal(link.attributes["aria-current"], "page");
    assert.equal(app.elements.get("site-header").attributes["data-inside"], "true");
    assert.equal(app.menuPageLinks.filter(item => item.attributes["aria-current"] === "page").length, 1);
    assert.equal(app.context.document.title, `${link.textContent} | Can Play Chess`);
    assert.equal(vm.runInContext("resets", app.context), resets);
    assert.equal(vm.runInContext('moves.join(",")', app.context), "e4,e5");
  }
  app.location.hash = "#home";
  app.handlers.hashchange();
  assert.ok(app.pageSections.filter(section => section.dataset.page === "outside").every(section => !section.hidden));
  assert.ok(app.pageSections.filter(section => section.dataset.page === "inside").every(section => section.hidden));
  assert.equal(app.elements.get("menu-toggle").hidden, true);
  assert.equal(app.elements.get("site-header").attributes["data-inside"], "false");
  assert.ok(app.menuPageLinks.every(link => !link.attributes["aria-current"]));
  app.location.hash = "#play";
  app.handlers.hashchange();
  assert.equal(app.elements.get("play").hidden, false);
  assert.equal(vm.runInContext("resets", app.context), resets);
  assert.equal(vm.runInContext('moves.join(",")', app.context), "e4,e5");
});

test("public account href links open the requested form", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  for (const view of ["register", "login"]) {
    app.location.hash = `#${view}`;
    app.handlers.hashchange();
    assert.equal(app.elements.get("account-dialog").open, true);
    assert.equal(app.elements.get(`${view}-form`).hidden, false);
  }
});

test("private settings links open registration while keeping their destination", async () => {
  for (const hash of ["#settings-account", "#settings-profile"]) {
    const app = loadFrontend(hash);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(app.elements.get("account-dialog").open, true, hash);
    assert.equal(app.elements.get("register-form").hidden, false, hash);
    assert.equal(app.location.hash, hash);
    assert.ok(app.pageSections.filter(section => section.dataset.page === "inside").every(section => section.hidden));
    app.elements.get("account-dialog").close();
    app.handlers.hashchange();
    assert.equal(app.elements.get("account-dialog").open, true, hash);
  }
});

test("all signed-out internal links require registration without loading chess", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  app.context.fetch = async url => { throw new Error(`Signed-out visitor requested ${url}`); };
  vm.runInContext(`
    let gameLoads=0;
    function loadGame(){gameLoads++;}
    function setFocusMode(){}
  `, app.context);
  for (const hash of ["#inside", "#play", "#features", "#learn", "#courses", "#membership", "#connect", "#guide-board", "#settings-profile"]) {
    app.location.hash = hash;
    app.handlers.hashchange();
    assert.equal(app.elements.get("account-dialog").open, true, hash);
    assert.equal(app.elements.get("register-form").hidden, false, hash);
    assert.equal(app.location.hash, hash);
    assert.ok(app.pageSections.filter(section => section.dataset.page === "inside").every(section => section.hidden), hash);
    assert.ok(app.pageSections.filter(section => section.dataset.page === "outside").every(section => !section.hidden), hash);
    assert.equal(app.elements.get("game-content").hidden, true);
    assert.equal(app.elements.get("menu-toggle").hidden, true);
  }
  assert.equal(vm.runInContext("gameLoads", app.context), 0);
});

test("play authorization requires an active session even when chess is already loaded", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext(`
    gameReady=true;
    function setGamePreferences(){}
    function resetGame(){}
  `, app.context);
  assert.equal(await vm.runInContext("authorizePlay()", app.context), false);
  assert.match(app.elements.get("play-gate-message").textContent, /Create an account or sign in/);
  vm.runInContext('currentUser={id:"player"}', app.context);
  app.context.fetch = async () => ({ ok: true, json: async () => ({ user: { id: "player" } }) });
  assert.equal(await vm.runInContext("authorizePlay()", app.context), true);
  app.context.fetch = async () => ({ ok: false, status: 401 });
  assert.equal(await vm.runInContext("authorizePlay()", app.context), false);
  assert.equal(vm.runInContext("currentUser", app.context), null);
  assert.equal(app.elements.get("game-content").hidden, true);
  assert.match(app.elements.get("play-gate-message").textContent, /session has ended/);
});

test("registration or sign-in resumes the requested internal page", async () => {
  const app = loadFrontend("#courses");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.elements.get("account-dialog").open, true);
  app.context.fetch = async () => ({ ok: true, json: async () => ({ membership: null }) });
  vm.runInContext('function loadGame(){};setUser({id:"reader",email:"reader@example.test",role:"user"})', app.context);
  assert.equal(app.location.hash, "#courses");
  assert.equal(app.elements.get("courses").hidden, false);
  assert.equal(app.elements.get("menu-toggle").hidden, false);
});

test("online invitation links require registration and retain the game identifier after sign-in", async () => {
  const hash = "#play&game=12345678-1234-4123-8123-123456789abc";
  const app = loadFrontend(hash);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.elements.get("register-form").hidden, false);
  assert.equal(app.elements.get("play").hidden, true);
  app.context.fetch = async () => ({ ok: true, json: async () => ({ membership: null }) });
  vm.runInContext('function loadGame(){};setUser({id:"reader",email:"reader@example.test",role:"user"})', app.context);
  assert.equal(app.location.hash, hash);
  assert.equal(app.elements.get("play").hidden, false);
});

test("a signed-in learning page remains accessible when the game fails to load", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  app.location.hash = "#learn";
  app.context.fetch = async () => ({ ok: true, json: async () => ({ membership: null }) });
  vm.runInContext(`
    gameScriptPromise=Promise.reject(new Error("Game download failed"));
    setUser({id:"reader",email:"reader@example.test",role:"user"});
  `, app.context);
  assert.equal(app.elements.get("learn").hidden, false);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.elements.get("learn").hidden, false);
  assert.equal(app.elements.get("play").hidden, true);
  assert.equal(app.elements.get("play-gate-message").textContent, "Game download failed");
  assert.equal(app.elements.get("play-retry").hidden, false);
});

test("signing out from an internal section does not reopen sign-in", async () => {
  const app = loadFrontend("#play");
  await new Promise(resolve => setImmediate(resolve));
  app.elements.get("account-dialog").close();
  vm.runInContext('currentUser={id:"player"};setUser(null)', app.context);
  assert.equal(app.elements.get("account-dialog").open, false);
  assert.equal(app.elements.get("play").hidden, true);
});

test("the hamburger is available only on signed-in internal pages and closes on sign-out", () => {
  const app = loadFrontend("");
  const toggle = app.elements.get("menu-toggle");
  const menu = app.elements.get("site-menu");
  vm.runInContext("setUser(null)", app.context);
  assert.equal(toggle.hidden, true);
  assert.equal(menu.hidden, true);
  assert.equal(app.elements.get("player-open").hidden, true);
  assert.equal(app.elements.get("settings-open").hidden, true);
  vm.runInContext('setUser({ id: "player", role: "user" })', app.context);
  assert.equal(toggle.hidden, false);
  toggle.click();
  assert.equal(menu.hidden, false);
  vm.runInContext("setUser(null)", app.context);
  assert.equal(toggle.hidden, true);
  assert.equal(menu.hidden, true);
  assert.equal(toggle.attributes["aria-expanded"], "false");
  assert.equal(app.elements.get("player-open").hidden, true);
  assert.equal(app.elements.get("settings-open").hidden, true);
});

test("public and guest pages cannot display or open the hamburger menu", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext(`
    gameReady=true;gameScriptPromise=Promise.resolve();
    function setGamePreferences(){}
    function resetGame(){}
    function setFocusMode(){}
  `, app.context);
  for (const hash of ["", "#home", "#inside", "#play", "#features", "#learn", "#courses", "#membership"]) {
    app.location.hash = hash;
    app.handlers.hashchange();
    await new Promise(resolve => setImmediate(resolve));
    const toggle = app.elements.get("menu-toggle");
    const menu = app.elements.get("site-menu");
    assert.equal(toggle.hidden, true, hash);
    toggle.click();
    assert.equal(menu.hidden, true, hash);
    assert.equal(toggle.attributes["aria-expanded"], "false", hash);
  }
});

test("menu navigation exits focus except on the Play page", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext('gameReady=true;let focusExits=0;function setFocusMode(value){if(!value)focusExits++;}', app.context);
  const menu = app.elements.get("site-menu");
  menu.click({ target: { closest: () => ({ getAttribute: () => "#play" }) } });
  assert.equal(vm.runInContext("focusExits", app.context), 0);
  menu.click({ target: { closest: () => ({ getAttribute: () => "#inside" }) } });
  assert.equal(vm.runInContext("focusExits", app.context), 1);
  menu.click({ target: { closest: () => ({ getAttribute: () => "#learn" }) } });
  assert.equal(vm.runInContext("focusExits", app.context), 2);
  assert.equal(menu.hidden, true);
});

test("direct learning and legacy Connect links bypass saved focus without changing its preference", async () => {
  for (const hash of ["#inside", "#learn", "#courses", "#connect", "#guide-board", "#play"]) {
    const app = loadFrontend(hash);
    await new Promise(resolve => setImmediate(resolve));
    const settings = vm.runInContext("({...defaultSettings,focusMode:true})", app.context);
    app.context.fetch = async url => ({
      ok: true, json: async () => url === "/api/settings"
        ? { userId: "reader", settings } : { membership: null }
    });
    let scrolled = false;
    app.context.document.getElementById(hash.slice(1)).scrollIntoView = () => { scrolled = true; };
    if (hash.startsWith("#guide-")) {
      app.context.document.getElementById(hash.slice(1)).closest = () => app.elements.get("learn");
    }
    vm.runInContext(`
      gameReady=true;gameScriptPromise=Promise.resolve();
      let focusActive=false;
      function setGamePreferences(settings){focusActive=settings.focusMode;}
      function setFocusMode(value){focusActive=value;}
      function resetGame(){}
      function renderBoardPreview(){}
      setUser({id:"reader",email:"reader@example.test",role:"user"});
    `, app.context);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(vm.runInContext("focusActive", app.context), hash === "#play", hash);
    assert.equal(vm.runInContext("playerSettings.focusMode", app.context), true, hash);
    assert.equal(scrolled, true, hash);
  }
});

test("reset links open the reset form and remove the token from the URL", () => {
  const app = loadFrontend("#reset=first-token");
  assert.equal(app.location.hash, "");
  assert.equal(app.elements.get("reset-form").hidden, false);
  assert.equal(app.elements.get("account-dialog").open, true);

  app.location.hash = "#reset=second-token";
  app.handlers.hashchange();
  assert.equal(app.location.hash, "");
  assert.equal(app.elements.get("reset-form").hidden, false);
  assert.equal(app.elements.get("account-dialog").open, true);
});

test("settings and email confirmation handlers are available without resetting a password", () => {
  const app = loadFrontend("#confirm-email=confirm-token");
  assert.equal(app.location.hash, "");
  assert.equal(app.elements.get("confirm-email-form").hidden, false);
  for (const id of ["settings-form", "confirm-email-form", "change-email-form", "change-password-form"]) {
    assert.equal(typeof app.elements.get(id).submit, "function", id);
  }
  assert.equal(typeof app.elements.get("settings-reset").click, "function");
});

test("signed-in My account opens account settings instead of the login dialog", () => {
  const app = loadFrontend("");
  vm.runInContext('currentUser = { id: "player", email: "player@example.test", role: "user" }', app.context);
  app.elements.get("account-dialog").showModal();
  app.elements.get("settings-search").value = "no matches";
  app.elements.get("account-open").click();
  assert.equal(app.elements.get("account-dialog").open, false);
  assert.equal(app.elements.get("settings-dialog").open, true);
  assert.equal(app.elements.get("settings-account").hidden, false);
  assert.equal(app.elements.get("settings-profile").hidden, true);
  assert.equal(app.elements.get("settings-search").value, "");
  assert.equal(app.elements.get("site-menu").hidden, true);
  app.elements.get("account-open").click();
  assert.equal(app.elements.get("settings-dialog").open, true);
});

test("signed-in Player opens profile and Settings keeps category navigation available", () => {
  const app = loadFrontend("");
  vm.runInContext('currentUser = { id: "player", email: "player@example.test", role: "user" }', app.context);
  app.elements.get("player-open").click();
  assert.equal(app.elements.get("settings-profile").hidden, false);
  assert.equal(app.elements.get("settings-email").textContent, "player@example.test");
  assert.equal(app.elements.get("notification-email").textContent, "p***@e***");
  assert.equal(app.elements.get("settings-role").textContent, "user");
  app.elements.get("settings-open").click();
  assert.equal(app.elements.get("settings-dialog").open, true);
  app.categories.find(button => button.dataset.settingsCategory === "board").click();
  assert.equal(app.elements.get("settings-board").hidden, false);
});

test("signed-out account access still opens the sign-in form", () => {
  const app = loadFrontend("");
  app.elements.get("account-open").click();
  assert.equal(app.elements.get("account-dialog").open, true);
  assert.equal(app.elements.get("login-form").hidden, false);
  assert.equal(app.elements.get("settings-dialog").open, false);
});

test("settings navigation switches panels without losing unsaved preferences", () => {
  const app = loadFrontend("");
  assert.equal(app.categories.length, 10);
  const form = app.elements.get("settings-form");
  form.elements.boardTheme.value = "gold";
  for (const category of app.categories) {
    category.click();
    assert.deepEqual(app.panels.filter(panel => !panel.hidden).map(panel => panel.dataset.settingsPanel),
      [category.dataset.settingsCategory]);
    assert.equal(category.attributes["aria-current"], "true");
  }
  assert.equal(form.elements.boardTheme.value, "gold");
  app.categories.find(button => button.dataset.settingsCategory === "account").click();
  assert.equal(form.hidden, true);
  app.categories.find(button => button.dataset.settingsCategory === "board").click();
  assert.equal(form.hidden, false);
});

test("settings search matches labels and keywords and recovers from no results", () => {
  const app = loadFrontend("");
  const search = app.elements.get("settings-search");
  search.value = " PASSWORD ";
  search.input();
  assert.deepEqual(app.categories.filter(button => !button.hidden).map(button => button.dataset.settingsCategory), ["account"]);
  assert.equal(app.elements.get("settings-account").hidden, false);
  search.value = "blog";
  search.input();
  assert.deepEqual(app.categories.filter(button => !button.hidden).map(button => button.dataset.settingsCategory), ["social"]);
  assert.equal(app.elements.get("settings-social").hidden, false);
  assert.equal(app.elements.get("settings-form").hidden, true);
  search.value = "voice";
  search.input();
  assert.deepEqual(app.categories.filter(button => !button.hidden).map(button => button.dataset.settingsCategory), ["coach", "accessibility"]);
  assert.equal(app.elements.get("settings-coach").hidden, false);
  assert.equal(app.elements.get("settings-form").hidden, true);
  search.value = "league";
  search.input();
  assert.deepEqual(app.categories.filter(button => !button.hidden).map(button => button.dataset.settingsCategory), ["notifications"]);
  assert.equal(app.elements.get("settings-notifications").hidden, false);
  assert.equal(app.elements.get("settings-form").hidden, true);
  search.value = "confetti";
  search.input();
  assert.deepEqual(app.categories.filter(button => !button.hidden).map(button => button.dataset.settingsCategory), ["board"]);
  assert.equal(app.elements.get("settings-board").hidden, false);
  search.value = "does-not-exist";
  search.input();
  assert.equal(app.elements.get("settings-search-empty").hidden, false);
  assert.equal(app.panels.every(panel => panel.hidden), true);
  assert.equal(app.elements.get("settings-form").hidden, true);
  search.value = "";
  search.input();
  assert.equal(app.categories.every(button => !button.hidden), true);
  assert.equal(app.elements.get("settings-search-empty").hidden, true);
  assert.equal(app.elements.get("settings-board").hidden, false);
});

test("cancelling restores saved customizations without changing the game or saving", () => {
  const app = loadFrontend("");
  vm.runInContext(`
    playerSettings = { ...defaultSettings, pieceStyle: "letters", coordinatePosition: "outside" };
    fillPreferencesForm(playerSettings);
  `, app.context);
  const form = app.elements.get("settings-form");
  form.elements.pieceStyle.value = "outline";
  form.elements.highlightLastMove.checked = false;
  form.elements.moveMethod.value = "drag";
  form.elements.focusMode.checked = true;
  form.elements.castlingMethod.value = "legacy";
  app.elements.get("settings-cancel").click();
  assert.equal(form.elements.pieceStyle.value, "letters");
  assert.equal(form.elements.coordinatePosition.value, "outside");
  assert.equal(form.elements.highlightLastMove.checked, true);
  assert.equal(form.elements.moveMethod.value, "both");
  assert.equal(form.elements.focusMode.checked, false);
  assert.equal(form.elements.castlingMethod.value, "normal");
  assert.equal(app.elements.get("settings-message").textContent, "Unsaved changes cancelled.");
});

test("appearance navigation and presets update the draft without replacing play preferences", () => {
  const app = loadFrontend("");
  vm.runInContext('playerSettings = {...defaultSettings,moveMethod:"drag"}; fillPreferencesForm(playerSettings)', app.context);
  const form = app.elements.get("settings-form");
  app.looks.find(button => button.dataset.look === "presets").click();
  assert.equal(app.elements.get("look-presets").hidden, false);
  assert.equal(app.elements.get("look-boards").hidden, true);
  app.presets.find(button => button.dataset.boardPreset === "club").click();
  assert.equal(form.elements.boardTheme.value, "gold");
  assert.equal(form.elements.pieceStyle.value, "letters");
  assert.equal(form.elements.backgroundTheme.value, "midnight");
  assert.equal(form.elements.moveMethod.value, "drag");
  assert.equal(vm.runInContext("playerSettings.boardTheme", app.context), "blue");
  app.elements.get("settings-cancel").click();
  assert.equal(form.elements.backgroundTheme.value, "none");
});

const privateProfile = {
  username: "test_player", firstName: "", lastName: "", location: "", country: "",
  timeZone: "UTC", aboutMe: "", avatar: "", flair: "", joinedAt: "2026-06-05T12:00:00.000Z"
};
const privateProfileOptions = {
  avatars: [{ key: "", label: "No avatar", src: "" }, { key: "board", label: "Chessboard", src: "/assets/chess-board.png" }],
  flairs: [{ key: "", label: "No flair" }, { key: "knight", label: "Knight" }],
  countries: [{ code: "US", label: "United States" }], timeZones: ["UTC", "America/Los_Angeles"]
};

async function loadPrivateProfile(app) {
  await new Promise(resolve => setImmediate(resolve));
  app.context.fetch = async () => ({ ok: true, json: async () => ({
    userId: "player", profile: { ...privateProfile }, options: privateProfileOptions
  }) });
  vm.runInContext('currentUser={id:"player",email:"player@example.test",role:"user"}', app.context);
  await vm.runInContext("loadProfile()", app.context);
}

test("private profile previews and Cancel restore saved details without changing board drafts", async () => {
  const app = loadFrontend("");
  await loadPrivateProfile(app);
  const form = app.elements.get("profile-form");
  const board = app.elements.get("settings-form");
  board.elements.moveMethod.value = "drag";
  form.elements.username.value = "changed_name";
  form.elements.avatar.value = "board";
  form.elements.flair.value = "knight";
  form.elements.aboutMe.value = " two\nwords ";
  form.input();
  assert.equal(app.elements.get("profile-player-name").textContent, "changed_name");
  assert.equal(app.elements.get("profile-avatar").src, "/assets/chess-board.png");
  assert.equal(app.elements.get("profile-flair").attributes["aria-label"], "Knight flair");
  assert.equal(app.elements.get("profile-word-count").textContent, "Words: 2 · 11/1000 characters");
  app.elements.get("profile-cancel").click();
  assert.equal(form.elements.username.value, "test_player");
  assert.equal(form.elements.avatar.value, "");
  assert.equal(app.elements.get("profile-avatar").hidden, true);
  assert.equal(board.elements.moveMethod.value, "drag");
  assert.equal(app.elements.get("profile-message").textContent, "Unsaved profile changes cancelled.");
});

test("Interface preview and Special themes share drafts and Cancel restores saved preferences", () => {
  const app = loadFrontend("");
  vm.runInContext("playerSettings={...defaultSettings};fillPreferencesForm(playerSettings)", app.context);
  const form = app.elements.get("settings-form");
  form.elements.darkMode.checked = true;
  form.elements.showPieceIcons.checked = true;
  form.elements.siteBackground.value = "chess";
  form.change();
  assert.equal(app.elements.get("interface-preview").dataset.mode, "dark");
  assert.equal(app.elements.get("interface-preview").dataset.siteBackground, "chess");
  assert.match(app.elements.get("interface-notation-preview").textContent, /♞/);
  const special = app.elements.get("interface-special-themes");
  special.checked = true;
  special.change({ currentTarget: special });
  assert.equal(form.elements.specialThemes.checked, true);
  app.elements.get("settings-cancel").click();
  assert.equal(form.elements.darkMode.checked, false);
  assert.equal(form.elements.showPieceIcons.checked, false);
  assert.equal(form.elements.siteBackground.value, "none");
  assert.equal(special.checked, false);
  assert.equal(app.elements.get("interface-preview").dataset.mode, "light");
});

test("Accessibility sound and appearance controls share drafts and Cancel with the existing categories", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext("playerSettings={...defaultSettings};fillPreferencesForm(playerSettings)", app.context);
  const form = app.elements.get("settings-form");
  form.elements.boardTheme.value = "green";
  for (const id of ["accessibility-sound", "accessibility-dark-mode", "accessibility-special-themes"]) {
    const control = app.elements.get(id);
    control.checked = true;
    control.change();
  }
  const soundTheme = app.elements.get("accessibility-sound-theme");
  soundTheme.value = "nature";
  soundTheme.change();
  assert.equal(form.elements.sound.checked, true);
  assert.equal(form.elements.darkMode.checked, true);
  assert.equal(form.elements.specialThemes.checked, true);
  assert.equal(form.elements.soundTheme.value, "nature");
  assert.equal(form.elements.boardTheme.value, "green");
  assert.equal(app.elements.get("interface-special-themes").checked, true);
  assert.equal(app.elements.get("interface-preview").dataset.mode, "dark");
  app.categories.find(button => button.dataset.settingsCategory === "board").click();
  form.elements.soundTheme.value = "pebbles";
  form.elements.specialThemes.checked = false;
  form.change();
  app.categories.find(button => button.dataset.settingsCategory === "accessibility").click();
  assert.equal(soundTheme.value, "pebbles");
  assert.equal(app.elements.get("accessibility-special-themes").checked, false);
  assert.equal(vm.runInContext("playerSettings.sound", app.context), false);
  app.elements.get("settings-cancel").click();
  assert.equal(soundTheme.value, "default");
  assert.equal(app.elements.get("accessibility-sound").checked, false);
  assert.equal(app.elements.get("accessibility-dark-mode").checked, false);
  assert.equal(form.elements.boardTheme.value, "blue");
});

test("profile Save reports failures, keeps drafts, and updates the saved profile on retry", async () => {
  const app = loadFrontend("");
  await loadPrivateProfile(app);
  const form = app.elements.get("profile-form");
  form.elements.username.value = "new_name";
  let fail = true;
  app.context.fetch = async (url, options) => {
    assert.equal(url, "/api/profile");
    assert.equal(options.method, "POST");
    const body = JSON.parse(options.body);
    assert.equal(Object.hasOwn(body, "userId"), false);
    assert.equal(Object.hasOwn(body, "joinedAt"), false);
    return { ok: !fail, status: fail ? 400 : 200, json: async () => fail
      ? { error: "Invalid profile choice." }
      : { userId: "player", profile: { ...body, joinedAt: privateProfile.joinedAt } } };
  };
  const event = { preventDefault() {} };
  await form.submit(event);
  assert.match(app.elements.get("profile-message").textContent, /could not be saved: Invalid profile choice/);
  assert.equal(form.elements.username.value, "new_name");
  assert.equal(vm.runInContext("playerProfile.username", app.context), "test_player");
  assert.equal(app.elements.get("profile-fields").disabled, false);
  fail = false;
  await form.submit(event);
  assert.equal(vm.runInContext("playerProfile.username", app.context), "new_name");
  assert.equal(app.elements.get("profile-message").textContent, "Private profile saved.");
  form.elements.username.value = "unsaved_name";
  app.elements.get("profile-cancel").click();
  assert.equal(form.elements.username.value, "new_name");
});

test("profile responses arriving after sign-out cannot restore private details", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  let resolveRequest;
  app.context.fetch = () => new Promise(resolve => { resolveRequest = resolve; });
  vm.runInContext('currentUser={id:"player",email:"player@example.test",role:"user"}', app.context);
  const pending = vm.runInContext("loadProfile()", app.context);
  vm.runInContext("setUser(null)", app.context);
  resolveRequest({ ok: true, json: async () => ({
    userId: "player", profile: privateProfile, options: privateProfileOptions
  }) });
  await pending;
  assert.equal(vm.runInContext("playerProfile", app.context), null);
  assert.equal(app.elements.get("profile-form").hidden, true);
  assert.equal(app.elements.get("profile-message").textContent, "");
  await loadPrivateProfile(app);
  app.context.fetch = () => new Promise(resolve => { resolveRequest = resolve; });
  const pendingSave = app.elements.get("profile-form").submit({ preventDefault() {} });
  vm.runInContext("setUser(null)", app.context);
  resolveRequest({ ok: true, json: async () => ({ userId: "player", profile: privateProfile }) });
  await pendingSave;
  assert.equal(vm.runInContext("playerProfile", app.context), null);
  assert.equal(app.elements.get("profile-form").hidden, true);
  assert.equal(app.elements.get("profile-player-name").textContent, "Your player profile");
  assert.equal(app.elements.get("profile-message").textContent, "");
});

test("notification and contact email masks update for the current account and clear on sign-out", () => {
  const app = loadFrontend("");
  vm.runInContext('currentUser={id:"one",email:"alice@example.test",role:"user"};openSettings("notifications")', app.context);
  assert.equal(app.elements.get("notification-email").textContent, "a***@e***");
  assert.equal(app.elements.get("account-contact-email").textContent, "a***@e***");
  vm.runInContext('currentUser={id:"two",email:"bob@other.test",role:"user"};openSettings("notifications")', app.context);
  assert.equal(app.elements.get("notification-email").textContent, "b***@o***");
  assert.equal(app.elements.get("account-contact-email").textContent, "b***@o***");
  vm.runInContext("setUser(null)", app.context);
  assert.equal(app.elements.get("notification-email").textContent, "");
  assert.equal(app.elements.get("account-contact-email").textContent, "");
});

test("password confirmation blocks mismatches and matching passwords retain the API contract and sign out", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext('currentUser={id:"player",email:"player@example.test",role:"user"};openSettings("account")', app.context);
  const values = { currentPassword: "Current-password-123!", newPassword: "New-password-456!", confirmPassword: "Different-password-789!" };
  app.context.FormData = class { get(key) { return values[key]; } };
  const requests = [];
  app.context.fetch = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    return { ok: true, json: async () => ({ message: "Password changed. Please sign in again." }) };
  };
  const form = app.elements.get("change-password-form");
  let resets = 0;
  form.reset = () => { resets++; };
  await form.submit({ preventDefault() {}, currentTarget: form });
  assert.equal(app.elements.get("settings-message").textContent, "New passwords do not match.");
  assert.equal(requests.length, 0);
  assert.equal(resets, 0);
  assert.equal(vm.runInContext("currentUser.id", app.context), "player");
  values.confirmPassword = values.newPassword;
  await form.submit({ preventDefault() {}, currentTarget: form });
  assert.deepEqual(requests, [{
    url: "/api/account/password",
    body: { userId: "player", currentPassword: values.currentPassword, newPassword: values.newPassword }
  }]);
  assert.equal(vm.runInContext("currentUser", app.context), null);
  assert.equal(app.elements.get("settings-dialog").open, false);
  assert.equal(app.elements.get("account-dialog").open, true);
  assert.equal(app.elements.get("login-form").hidden, false);
  assert.equal(app.elements.get("account-message").textContent, "Password changed. Please sign in again.");
});

test("Membership settings use the existing status API for Free, verified Sandbox, and unavailable states", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext('currentUser={id:"player",email:"player@example.test",role:"user"}', app.context);
  let membership = null;
  const requests = [];
  app.context.fetch = async (url, options) => {
    requests.push({ url, method: options.method || "GET" });
    return { ok: true, json: async () => ({ membership }) };
  };
  app.categories.find(button => button.dataset.settingsCategory === "membership").click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.elements.get("settings-membership").hidden, false);
  assert.equal(app.elements.get("settings-form").hidden, true);
  assert.equal(app.elements.get("settings-membership-status").textContent, "Current membership: Free.");
  await vm.runInContext("refreshMembership()", app.context);
  assert.equal(app.elements.get("membership-status").textContent, "Current membership: Free.");
  membership = { plan: "diamond_yearly", status: "ACTIVE", verifiedAt: "2027-01-01T00:00:00.000Z" };
  app.categories.find(button => button.dataset.settingsCategory === "membership").click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.elements.get("settings-membership-status").textContent, "diamond yearly: active (verified 2027-01-01T00:00:00.000Z).");
  assert.deepEqual(requests, Array(3).fill({ url: "/api/membership", method: "GET" }));
  app.context.fetch = async () => ({ ok: false, status: 503, json: async () => ({ error: "PayPal Sandbox unavailable." }) });
  app.categories.find(button => button.dataset.settingsCategory === "membership").click();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app.elements.get("settings-membership-status").textContent, "Could not verify membership: PayPal Sandbox unavailable.");
});

test("Membership responses arriving after sign-out cannot restore account status", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  vm.runInContext('currentUser={id:"player",email:"player@example.test",role:"user"}', app.context);
  let resolveRequest;
  app.context.fetch = () => new Promise(resolve => { resolveRequest = resolve; });
  const pending = vm.runInContext('refreshMembership(document.getElementById("settings-membership-status"))', app.context);
  assert.equal(app.elements.get("settings-membership-status").textContent, "Checking your membership...");
  vm.runInContext("setUser(null)", app.context);
  resolveRequest({ ok: true, json: async () => ({
    membership: { plan: "diamond_yearly", status: "ACTIVE", verifiedAt: "2027-01-01T00:00:00.000Z" }
  }) });
  await pending;
  assert.equal(app.elements.get("settings-membership-status").textContent, "");
  assert.equal(app.elements.get("membership-status").textContent, "Sign in to view or choose a membership.");
});

test("course categories select existing guide destinations without enrollment requests", async () => {
  const app = loadFrontend("");
  await new Promise(resolve => setImmediate(resolve));
  const requests = [];
  app.context.fetch = async url => { requests.push(url); return { ok: true, json: async () => ({}) }; };
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../guide.js"), "utf8"), app.context);
  const articles = app.elements.get("chess-guide").children;
  const cards = app.elements.get("course-cards");
  const continueLink = app.elements.get("course-continue");
  for (const category of app.courseCategories) {
    category.click();
    assert.equal(category.attributes["aria-pressed"], "true");
    assert.ok(cards.children.length > 0);
    assert.equal(continueLink.href, `#${cards.children[0].children[0].value}`);
    for (const card of cards.children) {
      const input = card.children[0];
      const article = articles.find(item => item.id === input.value);
      assert.ok(article, `Guide destination exists for ${input.value}`);
      assert.equal(article.tabIndex, -1);
      input.change();
      assert.equal(continueLink.href, `#${article.id}`);
    }
  }
  assert.deepEqual(requests, []);
});
