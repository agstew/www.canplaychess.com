const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { once } = require("node:events");
const { chromium } = require("playwright");
const { createApp } = require("../server/app");
const { loadConfig } = require("../server/config");
const { openTestDatabase } = require("./database-fixture");

test("two independent browsers register, play by invitation, resume, and find each other through matchmaking", { timeout: 90000 }, async t => {
  assert.ok(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL must point to a dedicated test database");
  const config = loadConfig({
    NODE_ENV: "test", APP_ORIGIN: "http://127.0.0.1:3000",
    JWT_SECRET: randomBytes(48).toString("base64"),
    DATABASE_URL: process.env.TEST_DATABASE_URL, DATABASE_SSL: "false",
    SMTP_HOST: "127.0.0.1", SMTP_FROM: "chess@canplaychess.local",
    PYTHON_PATH: process.env.PYTHON_PATH || "python3"
  });
  const db = await openTestDatabase(t, config.database);
  const app = await createApp({ config, db, mailer: { sendMail: async () => ({ accepted: [] }) } });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  config.origin = `http://127.0.0.1:${server.address().port}`;
  t.after(() => {
    server.closeAllConnections();
    return new Promise(resolve => server.close(resolve));
  });
  const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
  try {
    const whiteContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const blackContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const white = await whiteContext.newPage();
    const black = await blackContext.newPage();
    white.setDefaultTimeout(15000);
    black.setDefaultTimeout(15000);
    async function register(page, url, email) {
      await page.goto(url);
      await page.locator("#register-form").waitFor({ state: "visible" });
      assert.equal(await page.locator("#play").isVisible(), false);
      await page.locator('#register-form input[name="email"]').fill(email);
      await page.locator('#register-form input[name="password"]').fill("Browser-test-strong-password-123!");
      await page.locator('#register-form button[type="submit"]').click();
      await page.locator("#game-content").waitFor({ state: "visible" });
    }
    async function move(page, fromRow, fromCol, toRow, toCol) {
      await page.locator(`#chessboard [data-row="${fromRow}"][data-col="${fromCol}"]`).press("Enter");
      await page.locator("#chessboard .selected").waitFor();
      await page.locator(`#chessboard [data-row="${toRow}"][data-col="${toCol}"]`).press("Enter");
    }
    await register(white, `${config.origin}/#play`, "browser-white@example.invalid");
    await white.locator("#online-invite").click();
    await white.waitForFunction(() => document.querySelector("#online-link").value.includes("&game="));
    const invite = await white.locator("#online-link").inputValue();
    await register(black, invite, "browser-black@example.invalid");
    await white.waitForFunction(() => document.querySelector("#game-status").textContent === "Your turn.");
    assert.equal(await black.locator("#black-name").innerText(), "You (Black)");
    await move(white, 6, 4, 4, 4);
    await black.waitForFunction(() => document.querySelector("#move-list").textContent.includes("e4"));
    await move(black, 1, 4, 3, 4);
    await white.waitForFunction(() => document.querySelector("#move-list").textContent.includes("e5"));
    const id = new URLSearchParams(new URL(invite).hash.slice(1)).get("game");
    const read = async context => {
      const response = await context.request.get(`${config.origin}/api/online/games/${id}`);
      assert.equal(response.status(), 200);
      return (await response.json()).game;
    };
    const [whiteGame, blackGame] = await Promise.all([read(whiteContext), read(blackContext)]);
    assert.deepEqual(whiteGame.moves, ["e2e4", "e7e5"]);
    assert.equal(whiteGame.position.fen, blackGame.position.fen);
    await white.reload();
    await white.locator("#game-content").waitFor({ state: "visible" });
    await white.waitForFunction(() => document.querySelector("#move-list").textContent.includes("e5"));
    await white.locator("#menu-toggle").click();
    await white.locator('#site-menu a[href="#learn"]').click();
    await white.locator("#learn").waitFor({ state: "visible" });
    await white.locator("#menu-toggle").click();
    await white.locator('#site-menu a[href="#play"]').click();
    assert.match(await white.locator("#move-list").innerText(), /e4.*e5/);
    assert.equal(await white.getByRole("button", { name: "New game", exact: true }).count(), 0);
    const mobile = await black.evaluate(() => ({
      width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
      toolsRight: document.querySelector(".online-tools").getBoundingClientRect().right
    }));
    assert.ok(mobile.scrollWidth <= mobile.width, JSON.stringify(mobile));
    assert.ok(mobile.toolsRight <= mobile.width, JSON.stringify(mobile));
    white.once("dialog", dialog => dialog.accept());
    await white.locator("#resign-game").click();
    await black.waitForFunction(() => document.querySelector("#game-status").textContent === "Online game finished.");
    assert.equal((await read(blackContext)).result, "black");
    await white.locator("#online-match").click();
    await white.waitForFunction(() => document.querySelector("#game-status").textContent === "Finding a registered opponent...");
    await black.locator("#online-match").click();
    await white.waitForFunction(() => document.querySelector("#game-status").textContent === "Your turn.");
    const current = async context => (await (await context.request.get(`${config.origin}/api/online/current`)).json()).game;
    const [a, b] = await Promise.all([current(whiteContext), current(blackContext)]);
    assert.equal(a.id, b.id);
    assert.notEqual(a.id, id);
    assert.notEqual(a.color, b.color);
    assert.equal(a.status, "active");
  } finally {
    await browser.close();
  }
});
