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
      this.attributes = {};
      this.elements = { boardTheme: {}, showLegal: {}, showCoordinates: {}, sound: {} };
      this.submit = {};
    }
    addEventListener(type, handler) { this[type] = handler; }
    setAttribute(name, value) { this.attributes[name] = value; }
    replaceChildren() {}
    append() {}
    appendChild() {}
    querySelector() { return this.submit; }
    reset() {}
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
  const location = { hash, pathname: "/", search: "" };
  const window = {
    addEventListener: (type, handler) => { handlers[type] = handler; },
    history: { replaceState: () => { location.hash = ""; } }
  };
  const context = vm.createContext({
    document: {
      getElementById: getElement,
      createElement: () => new Element(),
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    window,
    location,
    URLSearchParams,
    fetch: async url => url === "/api/membership/plans"
      ? { ok: true, json: async () => ({ plans: [] }) }
      : { status: 401 },
    console
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../frontend.js"), "utf8"), context);
  return { elements, location, handlers, context };
}

test("the menu is available only while signed in and closes when the session ends", () => {
  const app = loadFrontend("");
  const toggle = app.elements.get("menu-toggle");
  const menu = app.elements.get("site-menu");
  vm.runInContext("setUser(null)", app.context);
  assert.equal(toggle.hidden, true);
  assert.equal(menu.hidden, true);
  vm.runInContext('setUser({ id: "player", role: "user" })', app.context);
  assert.equal(toggle.hidden, false);
  toggle.click();
  assert.equal(menu.hidden, false);
  vm.runInContext("setUser(null)", app.context);
  assert.equal(toggle.hidden, true);
  assert.equal(menu.hidden, true);
  assert.equal(toggle.attributes["aria-expanded"], "false");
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
