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
    }
    addEventListener(type, handler) { this[type] = handler; }
    setAttribute() {}
    replaceChildren() {}
    append() {}
    appendChild() {}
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
  return { elements, location, handlers };
}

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
