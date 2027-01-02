const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

async function loadAppearance(fetch) {
  const classes = new Set();
  const body = {
    dataset: {},
    classList: { toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); } }
  };
  const message = { textContent: "" };
  const context = vm.createContext({
    document: { body, getElementById: () => message },
    fetch
  });
  await vm.runInContext(fs.readFileSync(path.join(__dirname, "../connect.js"), "utf8"), context);
  return { context, classes, body, message };
}

test("Connect applies saved appearance and can restore light mode", async () => {
  let settings = { darkMode: true, siteBackground: "mist" };
  const app = await loadAppearance(async (url, options) => {
    assert.equal(url, "/api/settings");
    assert.equal(options.credentials, "same-origin");
    return { ok: true, json: async () => ({ settings }) };
  });
  assert.equal(app.classes.has("dark-mode"), true);
  assert.equal(app.body.dataset.siteBackground, "mist");
  settings = { darkMode: false, siteBackground: "none" };
  await vm.runInContext("loadConnectAppearance()", app.context);
  assert.equal(app.classes.has("dark-mode"), false);
  assert.equal(app.body.dataset.siteBackground, "none");
  assert.equal(app.message.textContent, "");
});

test("anonymous Connect visitors receive a sign-in notice without requiring account data", async () => {
  const app = await loadAppearance(async () => ({ status: 401 }));
  assert.match(app.message.textContent, /Sign in on the chess page/);
  assert.equal(app.classes.has("dark-mode"), false);
});

test("Connect reports appearance delivery and validation failures", async () => {
  for (const [fetch, expected] of [
    [async () => { throw new Error("Network unavailable"); }, /Network unavailable/],
    [async () => ({ ok: false, json: async () => ({ error: "Settings unavailable" }) }), /Settings unavailable/],
    [async () => ({ ok: true, json: async () => ({ settings: { darkMode: "yes", siteBackground: "unknown" } }) }), /Invalid appearance settings/]
  ]) {
    const app = await loadAppearance(fetch);
    assert.match(app.message.textContent, expected);
    assert.equal(app.classes.has("dark-mode"), false);
  }
});
