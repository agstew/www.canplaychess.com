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
      this.dataset = {};
      this.animations = [];
      this.style = { removeProperty() {} };
      this.tokens = new Set();
      this.classList = {
        add: (...tokens) => {
          if (tokens.some(token => !token)) throw new Error("Empty class token");
          tokens.forEach(token => this.tokens.add(token));
        },
        remove: (...tokens) => tokens.forEach(token => this.tokens.delete(token)),
        toggle: (token, enabled) => enabled ? this.tokens.add(token) : this.tokens.delete(token)
      };
    }
    set innerHTML(value) { this.children = []; }
    setAttribute() {}
    addEventListener(type, handler) { this[type] = handler; }
    appendChild(child) { this.children.push(child); }
    append(child) { this.children.push(child); }
    hasPointerCapture() { return false; }
    getBoundingClientRect() { return { width: 64, height: 64 }; }
    querySelector(selector) {
      if (selector === ".piece") return this.children.find(child => child.className?.split(" ").includes("piece"));
      const match = selector.match(/\[data-row="(\d)"\]\[data-col="(\d)"\]/);
      return match && this.children.find(child => child.dataset.row === match[1] && child.dataset.col === match[2]);
    }
    animate(frames, options) {
      const animation = { frames, options, cancel() { this.cancelled = true; } };
      this.animations.push(animation);
      return animation;
    }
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
      body: getElement("body"),
      getElementById: getElement,
      querySelector: getElement,
      createElement: () => new Element(),
      createTextNode: text => ({ textContent: text })
    },
    Worker: FakeWorker,
    authorizePlay: async () => true,
    location: { origin: "http://localhost:3000", pathname: "/", search: "", hash: "" },
    URLSearchParams,
    window: { history: { replaceState() {} } },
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
  assert.equal(game.elements.get("move-list").children[0].textContent, "e4");
  assert.equal(game.elements.get("move-list").children[0].children[0].textContent, "  e5");
  game.run("handleSquareClick(7, 6); handleSquareClick(5, 5)");
  assert.equal(game.run("history[2].notation"), "Nf3");
  assert.equal(game.elements.get("move-list").children[1].textContent, "Nf3");
  game.run("undoMove()");
  game.run("undoMove()");
  assert.equal(game.run("board[1][4].color"), "black");
  assert.equal(game.run("board[4][4].color"), "white");
  assert.equal(game.elements.get("move-list").children.length, 1);
});

test("online moves wait for authoritative state and cannot be undone or regressed by stale snapshots", async t => {
  const game = createGame();
  t.after(() => game.run("stopOnlineGame()"));
  game.run(`
    const initialOnline={
      id:"online-test",mode:"invite",status:"active",revision:1,color:"white",moves:[],result:null,drawOffer:null,
      position:{fen:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",turn:"white",notation:[],check:false}
    };
    applyOnlineGame(initialOnline);
    let releaseOnlineMove;
    async function api(){return new Promise(resolve=>{releaseOnlineMove=resolve;});}
  `);
  const pending = game.run("makeMove(6,4,{row:4,col:4})");
  assert.equal(game.run("board[6][4].type"), "pawn");
  assert.equal(game.run("history.length"), 0);
  assert.equal(game.run("onlineBusy"), true);
  game.run(`releaseOnlineMove({game:{...initialOnline,revision:2,moves:["e2e4"],
    position:{fen:"rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1",turn:"black",notation:["e4"],check:false}}})`);
  await pending;
  assert.equal(game.run("board[4][4].color"), "white");
  assert.equal(game.run("history[0].notation"), "e4");
  assert.equal(game.run("onlineCanMove()"), false);
  game.run("undoMove();applyOnlineGame(initialOnline)");
  assert.equal(game.run("history.length"), 1);
  assert.equal(game.elements.get("undo").disabled, true);
});

test("online Black cannot move White and responses after sign-out cannot restore the board", async () => {
  const game = createGame();
  game.run(`
    const initialOnline={
      id:"online-test",mode:"invite",status:"active",revision:1,color:"black",moves:[],result:null,drawOffer:null,
      position:{fen:"rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",turn:"white",notation:[],check:false}
    };
    applyOnlineGame(initialOnline);
    let releaseOnlineAction;
    async function api(){return new Promise(resolve=>{releaseOnlineAction=resolve;});}
  `);
  assert.equal(game.run("boardIsFlipped(gamePreferences)"), true);
  game.run("handleSquareClick(6,4);handleSquareClick(4,4)");
  assert.equal(game.run("selected"), null);
  assert.equal(game.run("history.length"), 0);
  const pending = game.run("performOnlineAction('resign')");
  game.run("stopOnlineGame();resetGame();releaseOnlineAction({game:{...initialOnline,revision:2,status:'finished',result:'white'}})");
  await pending;
  assert.equal(game.run("onlineGame"), null);
  assert.equal(game.elements.get("game-mode").value, "view-only");
  assert.equal(game.run("history.length"), 0);
});

test("view-only preserves the position and blocks click, keyboard, drag, and undo actions", async () => {
  const game = createGame();
  game.run("handleSquareClick(6,4); handleSquareClick(4,4)");
  game.run('setGamePreferences({...gamePreferences, whiteOnBottom:false})');
  const before = game.run("JSON.stringify({board,history,turn})");
  game.elements.get("game-mode").value = "view-only";
  game.elements.get("game-mode").change();
  assert.equal(game.run("boardIsFlipped(gamePreferences)"), true);
  game.run("handleSquareClick(1,4); handleSquareClick(3,4); moveDraggedPiece(1,4,3,4); makeMove(1,4,{row:3,col:4}); undoMove()");
  game.elements.get("chessboard").pointerdown({button:0,isPrimary:true});
  const square = game.elements.get("chessboard").children.find(item => item.dataset.row === "1" && item.dataset.col === "4");
  await square.click({detail:0});
  assert.equal(game.run("JSON.stringify({board,history,turn})"), before);
  assert.equal(game.run("pieceDrag"), null);
  assert.equal(game.run("selected"), null);
  assert.ok(game.elements.get("chessboard").children.every(item => item.disabled));
  for (const id of ["undo", "resign-game", "agree-draw"]) {
    assert.equal(game.elements.get(id).disabled, true);
  }
  assert.equal(game.elements.get("turn-label").textContent, "View-only board");
});

test("view-only cancels a computer reply already waiting for authorization", async () => {
  const game = createGame();
  game.elements.get("game-mode").value = "stockfish";
  game.run("handleSquareClick(6,4); handleSquareClick(4,4)");
  const worker = game.FakeWorker.last;
  game.run("let releaseAuthorization; authorizePlay = () => new Promise(resolve => { releaseAuthorization = resolve; })");
  const reply = worker.emit("bestmove e7e5");
  const before = game.run("JSON.stringify({board,history,turn})");
  game.run("viewBoard(); releaseAuthorization(true)");
  await reply;
  assert.equal(worker.terminated, true);
  assert.equal(game.run("engineWorker"), null);
  assert.equal(game.run("JSON.stringify({board,history,turn})"), before);
});

test("view-only cancels an unfinished promotion without accepting its stale choice", () => {
  const game = createGame();
  game.run('board = Array.from({length:8}, () => Array(8).fill(null)); board[0][0]={type:"king",color:"black"}; board[7][7]={type:"king",color:"white"}; board[1][4]={type:"pawn",color:"white"}; render()');
  const before = game.run("JSON.stringify(board)");
  game.run("handleSquareClick(1,4); handleSquareClick(0,4)");
  assert.equal(game.run("promotionPending"), true);
  const choice = game.elements.get("promotion-options").children[0];
  game.run("viewBoard()");
  choice.click();
  assert.equal(game.run("JSON.stringify(board)"), before);
  assert.equal(game.run("promotionPending"), false);
  assert.equal(game.run("history.length"), 0);
});

test("Interface preferences change appearance and notation without resetting moves or timestamps", () => {
  const game = createGame();
  game.run("handleSquareClick(6,4);handleSquareClick(4,4);handleSquareClick(1,4);handleSquareClick(3,4);handleSquareClick(7,6);handleSquareClick(5,5)");
  game.run('setGamePreferences({...gamePreferences,darkMode:true,siteBackground:"chess",showPieceIcons:true,showTimestamps:true})');
  assert.equal(game.elements.get("body").tokens.has("dark-mode"), true);
  assert.equal(game.elements.get("body").dataset.siteBackground, "chess");
  assert.equal(game.run("history.length"), 3);
  assert.match(game.run("moveDescription(history[0])"), /^♟ e4 \(/);
  assert.match(game.run("moveDescription(history[2])"), /^♞ f3 \(/);
  assert.equal(game.run("history[2].notation"), "Nf3");
  game.run('setGamePreferences({...gamePreferences,darkMode:false,siteBackground:"none",showPieceIcons:false})');
  assert.equal(game.elements.get("body").tokens.has("dark-mode"), false);
  assert.match(game.run("moveDescription(history[2])"), /^Nf3 \(/);
  game.run("undoMove()");
  assert.equal(game.run("board[7][6].type"), "knight");
});

test("board actions are blocked when account verification fails", async () => {
  const game = createGame();
  game.run("authorizePlay = async () => false");
  await game.run("runAuthorized(() => handleSquareClick(6, 4))");
  assert.equal(game.run("selected"), null);
});

test("Stockfish receives moves, plays its reply, and undo restores the position", async () => {
  const game = createGame();
  game.run(`
    let confirmations = 0;
    window = {confirm: () => {confirmations++;return true;}};
    setGamePreferences({...gamePreferences,confirmMove:true});
    gameMode.value = 'stockfish'; resetGame(); handleSquareClick(6, 4); handleSquareClick(4, 4);
  `);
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
  assert.equal(game.run("confirmations"), 1);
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
    setGamePreferences({...gamePreferences,autoQueen:true});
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

test("preferences change board indicators and coordinates without changing legal moves", () => {
  const game = createGame();
  game.run('setGamePreferences({boardTheme: "green", showLegal: false, showCoordinates: true, sound: false}); handleSquareClick(6, 4)');
  assert.equal(game.elements.get("chessboard").dataset.theme, "green");
  assert.equal(game.run("legalMoves.length"), 2);
  assert.equal(game.elements.get("chessboard").children[36].tokens.has("legal"), false);
  assert.equal(game.elements.get("chessboard").children[0].children[0].textContent, "8");
  assert.equal(game.elements.get("chessboard").children[56].children[1].textContent, "a");
  game.run("handleSquareClick(4, 4)");
  assert.equal(game.run("board[4][4].type"), "pawn");
  game.run('setGamePreferences({boardTheme: "blue", showLegal: true, showCoordinates: false, sound: false})');
  assert.equal(game.elements.get("chessboard").dataset.theme, "blue");
  assert.equal(game.elements.get("chessboard").children[0].children[0].className, "piece black");
  game.run("handleSquareClick(1, 4)");
  assert.equal(game.elements.get("chessboard").children[28].tokens.has("legal"), true);
});

test("move sound plays only when enabled", () => {
  const game = createGame();
  game.run(`
    let sounds = 0;
    window = { AudioContext: class {
      state = "running"; currentTime = 0; destination = {};
      resume() { return Promise.resolve(); }
      createOscillator() { return { frequency: {}, connect() {}, start() { sounds++; }, stop() {} }; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    } };
    prepareMoveSound(); handleSquareClick(6, 4); handleSquareClick(4, 4);
  `);
  assert.equal(game.run("sounds"), 0);
  game.run('setGamePreferences({boardTheme:"blue",showLegal:true,showCoordinates:false,sound:true}); prepareMoveSound(); handleSquareClick(1, 4); handleSquareClick(3, 4)');
  assert.equal(game.run("sounds"), 1);
});

test("outside coordinates, lettered pieces, and last-move preferences preserve the game", () => {
  const game = createGame();
  game.run('setGamePreferences({...gamePreferences,showCoordinates:true,coordinatePosition:"outside",pieceStyle:"letters",highlightLastMove:false}); handleSquareClick(6,4); handleSquareClick(4,4)');
  assert.equal(game.elements.get("game-board-ranks").children.map(child => child.textContent).join(""), "87654321");
  assert.equal(game.elements.get("game-board-files").children.map(child => child.textContent).join(""), "abcdefgh");
  assert.equal(game.elements.get("chessboard").children[0].children[0].textContent, "R");
  assert.equal(game.elements.get("chessboard").children[36].tokens.has("last-move"), false);
  game.run('setGamePreferences({...gamePreferences,highlightLastMove:true,coordinatePosition:"inside"})');
  assert.equal(game.elements.get("game-board-ranks").hidden, true);
  assert.equal(game.elements.get("chessboard").children[36].tokens.has("last-move"), true);
  assert.equal(game.elements.get("chessboard").children[52].tokens.has("last-move"), true);
  assert.equal(game.run("history.length"), 1);
});

test("drag moves obey legal turns, promotion, and undo", () => {
  const game = createGame();
  game.run('moveDraggedPiece(6,4,3,4)');
  assert.equal(game.run("history.length"), 0);
  assert.match(game.elements.get("position-feedback").textContent, /cannot move/);
  game.run('moveDraggedPiece(6,4,4,4); moveDraggedPiece(6,3,4,3)');
  assert.equal(game.run("history.length"), 1);
  game.run('undoMove()');
  assert.equal(game.run("board[6][4].type"), "pawn");
  game.run(`
    board = Array.from({length:8},()=>Array(8).fill(null));
    board[7][4] = {type:"king",color:"white"};
    board[0][4] = {type:"king",color:"black"};
    board[1][0] = {type:"pawn",color:"white"};
    moveDraggedPiece(1,0,0,0);
  `);
  assert.equal(game.run("promotionPending"), true);
});

test("drag-only mode blocks pointer clicks but keeps keyboard selection", async () => {
  const game = createGame();
  game.run('setGamePreferences({...gamePreferences,moveMethod:"drag"})');
  const square = game.elements.get("chessboard").children[52];
  square.click({detail:1});
  assert.equal(game.run("selected"), null);
  square.click({detail:0});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(game.run("selected.row"), 6);
  assert.equal(game.run("selected.col"), 4);
});

test("customization preview does not change the current game", () => {
  const game = createGame();
  game.run('handleSquareClick(6,3); handleSquareClick(4,3); renderBoardPreview({...gamePreferences,boardTheme:"gold",pieceStyle:"letters",highlightLastMove:true})');
  const preview = game.elements.get("settings-board-preview");
  assert.equal(preview.dataset.theme, "gold");
  assert.equal(preview.children.length, 64);
  assert.equal(preview.children[36].tokens.has("last-move"), true);
  assert.equal(game.run("board[4][3].type"), "pawn");
  assert.equal(game.run("board[4][4]"), null);
  assert.equal(game.run("history.length"), 1);
});

test("animation styles animate legal moves and respect reduced motion", () => {
  const game = createGame();
  game.run('setGamePreferences({...gamePreferences,pieceAnimation:"playful"}); handleSquareClick(6,4); handleSquareClick(4,4)');
  const piece = game.elements.get("chessboard").children[36].querySelector(".piece");
  assert.equal(piece.animations[0].options.duration, 440);
  assert.match(piece.animations[0].frames[1].transform, /rotate\(12deg\)/);
  game.run('window = {matchMedia: () => ({matches:true})}; handleSquareClick(1,4); handleSquareClick(3,4)');
  assert.equal(game.elements.get("chessboard").children[28].querySelector(".piece").animations.length, 0);
});

test("winning effects clean up on undo and do not celebrate a draw or a Stockfish win", () => {
  const game = createGame();
  game.run(`
    setGamePreferences({...gamePreferences,winCelebration:"confetti",resultAnimations:true});
    handleSquareClick(6,5);handleSquareClick(5,5);
    handleSquareClick(1,4);handleSquareClick(3,4);
    handleSquareClick(6,6);handleSquareClick(4,6);
    handleSquareClick(0,3);handleSquareClick(4,7);
  `);
  assert.equal(game.run("gameOver"), true);
  assert.equal(game.elements.get("game-board-effects").children.length, 24);
  game.run("undoMove()");
  assert.equal(game.elements.get("game-board-effects").children.length, 0);
  assert.equal(game.run("effectTimers.size"), 0);
  game.run('playBoardEffects("game-board",{...gamePreferences,resultAnimations:false},false)');
  assert.equal(game.elements.get("game-board-effects").children.length, 0);
  game.run(`
    resetGame();
    handleSquareClick(6,5);handleSquareClick(5,5);
    handleSquareClick(1,4);handleSquareClick(3,4);
    handleSquareClick(6,6);handleSquareClick(4,6);
    gameMode.value = "stockfish";
    makeMove(0,3,{row:4,col:7});
  `);
  assert.equal(game.run("gameOver"), true);
  assert.equal(game.elements.get("game-board-effects").children.length, 0);
  game.run('clearBoardEffects("game-board")');
  game.run('window = {matchMedia: () => ({matches:true})}; playBoardEffects("game-board",gamePreferences,true)');
  assert.equal(game.elements.get("game-board-effects").children.length, 0);
});

test("generated sound themes distinguish moves, captures, and check", async () => {
  const game = createGame();
  game.run(`
    let tones = [];
    window = { AudioContext: class {
      state = "running"; currentTime = 0; destination = {};
      resume() {return Promise.resolve();}
      createOscillator() {const tone={frequency:{},connect(){},start(){tones.push(this.frequency.value);},stop(){}};return tone;}
      createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
    }};
    setGamePreferences({...gamePreferences,sound:true,soundTheme:"metal"});
  `);
  await game.run("prepareMoveSound()");
  game.run('playMoveSound("move");playMoveSound("capture");playMoveSound("check")');
  assert.equal(game.run("tones[0]"), 880);
  assert.equal(game.run("tones[1]"), 616);
  assert.equal(game.run("tones[2]"), 1408);
  await game.run('previewMoveSound({...gamePreferences,sound:false,soundTheme:"nature"})');
  assert.equal(game.run("tones[3]"), 660);
  assert.equal(game.run("gamePreferences.soundTheme"), "metal");
});

test("missing audio support is reported after a move without blocking play", () => {
  const game = createGame();
  game.run('setGamePreferences({...gamePreferences,sound:true}); handleSquareClick(6,4); handleSquareClick(4,4)');
  assert.equal(game.run("board[4][4].type"), "pawn");
  assert.equal(game.elements.get("position-feedback").textContent, "Move sound is unavailable in this browser.");
});

test("auto-queen promotes immediately while ALT keeps the promotion picker", async () => {
  const game = createGame();
  const position = `
    board = Array.from({length:8},()=>Array(8).fill(null));
    board[7][4]={type:"king",color:"white"};
    board[0][4]={type:"king",color:"black"};
    board[1][0]={type:"pawn",color:"white"};
    turn="white";selected=null;legalMoves=[];history=[];gameOver=false;
  `;
  game.run(`setGamePreferences({...gamePreferences,autoQueen:true});${position}handleSquareClick(1,0);handleSquareClick(0,0);`);
  assert.equal(game.run("board[0][0].type"), "queen");
  assert.equal(game.run("promotionPending"), false);
  assert.equal(game.run("history[0].uci"), "a7a8q");
  game.run(`${position}handleSquareClick(1,0);handleSquareClick(0,0,true);`);
  assert.equal(game.run("promotionPending"), true);
  await game.elements.get("promotion-options").children[3].click();
  assert.equal(game.run("board[0][0].type"), "knight");
});

test("move confirmation cancels click and drag moves without changing the board", () => {
  const game = createGame();
  game.run(`
    window={confirm:()=>false};
    setGamePreferences({...gamePreferences,confirmMove:true});
    handleSquareClick(6,4);handleSquareClick(4,4);
    moveDraggedPiece(6,3,4,3);
  `);
  assert.equal(game.run("history.length"), 0);
  assert.equal(game.run("board[6][4].type"), "pawn");
  assert.equal(game.run("board[6][3].type"), "pawn");
  game.run('window.confirm=()=>true;handleSquareClick(6,4);handleSquareClick(4,4)');
  assert.equal(game.run("history.length"), 1);
  assert.equal(game.run("board[4][4].type"), "pawn");
});

test("shared-device orientation flips coordinates and input squares together", () => {
  const game = createGame();
  game.run('setGamePreferences({...gamePreferences,whiteOnBottom:false,showCoordinates:true,coordinatePosition:"outside"});handleSquareClick(6,4);handleSquareClick(4,4)');
  const chessboard = game.elements.get("chessboard");
  assert.equal(chessboard.dataset.orientation, "black");
  assert.equal(chessboard.children[0].dataset.row, "7");
  assert.equal(chessboard.children[0].dataset.col, "7");
  assert.equal(game.elements.get("game-board-ranks").children[0].textContent, "1");
  assert.equal(game.elements.get("game-board-files").children[0].textContent, "h");
  game.run('handleSquareClick(1,4);handleSquareClick(3,4)');
  assert.equal(chessboard.dataset.orientation, "white");
  assert.equal(chessboard.children[0].dataset.row, "0");
  game.run('gameMode.value="stockfish";turn="black";render()');
  assert.equal(chessboard.dataset.orientation, "white");
});

test("legacy castling uses the rook square and still enforces castling rules", () => {
  const game = createGame();
  game.run('board[7][5]=null;board[7][6]=null;moveDraggedPiece(7,4,7,7)');
  assert.equal(game.run("history.length"), 0);
  game.run('setGamePreferences({...gamePreferences,castlingMethod:"legacy"});handleSquareClick(7,4)');
  assert.equal(game.elements.get("chessboard").children[63].tokens.has("castle-target"), true);
  assert.equal(game.elements.get("chessboard").children[63].tokens.has("capture"), false);
  game.run('handleSquareClick(7,7)');
  assert.equal(game.run("board[7][6].type"), "king");
  assert.equal(game.run("board[7][5].type"), "rook");
  assert.equal(game.run("history[0].uci"), "e1g1");
  game.run('undoMove();moveDraggedPiece(7,4,7,6)');
  assert.equal(game.run("history.length"), 0);
  game.run('moveDraggedPiece(7,4,7,7)');
  assert.equal(game.run("board[7][6].type"), "king");
  game.run('resetGame();moveDraggedPiece(7,4,7,7)');
  assert.equal(game.run("history.length"), 0);
});

test("focus mode can be exited without replacing the saved preference", () => {
  const game = createGame();
  game.run('setGamePreferences({...gamePreferences,focusMode:true})');
  assert.equal(game.elements.get("body").tokens.has("focus-mode"), true);
  assert.equal(game.elements.get("focus-exit").hidden, false);
  game.elements.get("focus-exit").click();
  assert.equal(game.elements.get("body").tokens.has("focus-mode"), false);
  assert.equal(game.run("gamePreferences.focusMode"), true);
  game.run('setGamePreferences({...gamePreferences,focusMode:false})');
  assert.equal(game.elements.get("focus-exit").hidden, true);
});

test("move timestamps measure each turn and undo starts a fresh timer", () => {
  const game = createGame();
  game.run(`
    let now=0;Date.now=()=>now;resetGame();
    setGamePreferences({...gamePreferences,showTimestamps:true});
    now=3500;handleSquareClick(6,4);handleSquareClick(4,4);
    now=12500;handleSquareClick(1,4);handleSquareClick(3,4);
  `);
  assert.equal(game.run("history[0].elapsedMs"), 3500);
  assert.equal(game.run("history[1].elapsedMs"), 9000);
  assert.match(game.elements.get("move-list").children[0].textContent, /0m 3s/);
  assert.match(game.elements.get("move-list").children[0].children[0].textContent, /0m 9s/);
  game.run('undoMove();now=20000;handleSquareClick(1,4);handleSquareClick(3,4)');
  assert.equal(game.run("history[1].elapsedMs"), 7500);
  game.run('setGamePreferences({...gamePreferences,showTimestamps:false})');
  assert.doesNotMatch(game.elements.get("move-list").children[0].textContent, /\(/);
});

test("resign and draw confirmation can be cancelled and results can be undone", () => {
  const game = createGame();
  game.run('window={confirm:()=>false};resignGame();agreeDraw()');
  assert.equal(game.run("gameOver"), false);
  game.run('window.confirm=()=>true;resignGame()');
  assert.equal(game.run("manualResult.winner"), "black");
  assert.equal(game.elements.get("game-status").textContent, "Black wins by resignation");
  game.run('undoMove();agreeDraw()');
  assert.equal(game.elements.get("game-status").textContent, "Draw by agreement");
  game.run('undoMove();gameMode.value="stockfish";resetGame();agreeDraw()');
  assert.match(game.elements.get("position-feedback").textContent, /shared-device games/);
  game.run('turn="black";resignGame()');
  assert.equal(game.run("manualResult.winner"), "black");
});
