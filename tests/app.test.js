const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

function createGame() {
  class Element {
    constructor() {
      this.value = "";
      this.hidden = false;
      this.textContent = "";
      this.children = [];
      this.classList = {
        add: (...tokens) => {
          if (tokens.some(token => !token)) throw new Error("Empty class token");
        },
        toggle: () => {}
      };
    }
    set innerHTML(value) { this.children = []; }
    setAttribute() {}
    addEventListener(type, handler) { this[type] = handler; }
    appendChild(child) { this.children.push(child); }
    append(child) { this.children.push(child); }
  }

  const elements = new Map();
  const getElement = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  getElement("game-mode").value = "local";
  class FakeWorker {
    constructor() { this.commands = []; FakeWorker.last = this; }
    postMessage(command) { this.commands.push(command); }
    terminate() { this.terminated = true; }
    emit(data) { return this.onmessage({ data }); }
  }
  const context = vm.createContext({
    document: {
      getElementById: getElement,
      querySelector: getElement,
      createElement: () => new Element(),
      createTextNode: text => ({ textContent: text })
    },
    Worker: FakeWorker,
    authorizePlay: async () => true,
    setTimeout,
    clearTimeout
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../app.js"), "utf8"), context);
  return { run: code => vm.runInContext(code, context), elements, FakeWorker };
}

test("local two-player turns and undo remain available", () => {
  const game = createGame();
  game.run("handleSquareClick(6, 4); handleSquareClick(4, 4); handleSquareClick(1, 4); handleSquareClick(3, 4)");
  assert.equal(game.run("board[4][4].color"), "white");
  assert.equal(game.run("board[3][4].color"), "black");
  game.run("handleSquareClick(7, 6); handleSquareClick(5, 5)");
  assert.equal(game.run("history[2].notation"), "Nf3");
  game.run("undoMove()");
  game.run("undoMove()");
  assert.equal(game.run("board[1][4].color"), "black");
  assert.equal(game.run("board[4][4].color"), "white");
});

test("board actions are blocked when account verification fails", async () => {
  const game = createGame();
  game.run("authorizePlay = async () => false");
  await game.run("runAuthorized(() => handleSquareClick(6, 4))");
  assert.equal(game.run("selected"), null);
});

test("Stockfish receives moves, plays its reply, and undo restores the position", async () => {
  const game = createGame();
  game.run("gameMode.value = 'stockfish'; resetGame(); handleSquareClick(6, 4); handleSquareClick(4, 4)");
  const worker = game.FakeWorker.last;
  assert.deepEqual(worker.commands, ["uci"]);
  worker.emit("uciok");
  worker.emit("readyok");
  assert.deepEqual(worker.commands, ["uci", "isready", "position startpos moves e2e4", "go movetime 500"]);
  game.run("handleSquareClick(1, 4); handleSquareClick(3, 4)");
  assert.equal(game.run("board[1][4].type"), "pawn");
  await worker.emit("bestmove e7e5");
  assert.equal(game.run("board[3][4].color"), "black");
  assert.equal(game.run("turn"), "white");
  game.run("undoMove()");
  assert.equal(game.run("board[6][4].color"), "white");
  assert.equal(game.run("board[1][4].color"), "black");
  assert.equal(game.run("history.length"), 0);
});

test("reset ignores stale engine results and errors", () => {
  const game = createGame();
  game.run("gameMode.value = 'stockfish'; resetGame(); handleSquareClick(6, 4); handleSquareClick(4, 4)");
  const worker = game.FakeWorker.last;
  game.run("resetGame()");
  worker.emit("bestmove e7e5");
  worker.onerror({ preventDefault() {} });
  assert.equal(worker.terminated, true);
  assert.equal(game.run("board[6][4].color"), "white");
  assert.equal(game.run("engineError"), "");
});

test("Stockfish underpromotion is applied and recorded in UCI notation", async () => {
  const game = createGame();
  game.run(`
    gameMode.value = "stockfish";
    board = Array.from({length: 8}, () => Array(8).fill(null));
    board[7][4] = {type: "king", color: "white"};
    board[0][4] = {type: "king", color: "black"};
    board[6][0] = {type: "pawn", color: "black"};
    turn = "black";
    requestEngineMove();
  `);
  await game.FakeWorker.last.emit("bestmove a2a1n");
  assert.equal(game.run("board[7][0].type"), "knight");
  assert.equal(game.run("history[0].uci"), "a2a1n");
});

test("a human promotion is recorded for the next Stockfish position", async () => {
  const game = createGame();
  game.run(`
    board = Array.from({length: 8}, () => Array(8).fill(null));
    board[7][4] = {type: "king", color: "white"};
    board[0][4] = {type: "king", color: "black"};
    board[1][0] = {type: "pawn", color: "white"};
    makeMove(1, 0, {row: 0, col: 0});
  `);
  assert.equal(game.run("promotionPending"), true);
  await game.elements.get("promotion-options").children[3].click();
  assert.equal(game.run("board[0][0].type"), "knight");
  assert.equal(game.run("history[0].uci"), "a7a8n");
  assert.equal(game.run("promotionPending"), false);
});

test("an invalid engine reply is reported and can be retried", async () => {
  const game = createGame();
  game.run("gameMode.value = 'stockfish'; resetGame(); handleSquareClick(6, 4); handleSquareClick(4, 4)");
  game.FakeWorker.last.emit("bestmove e7e4");
  assert.match(game.run("engineError"), /illegal move/);
  assert.equal(game.run("retryEngine.hidden"), false);
  game.run("requestEngineMove()");
  assert.equal(game.run("engineError"), "");
  await game.FakeWorker.last.emit("bestmove e7e5");
  assert.equal(game.run("turn"), "white");
});
