const boardElement = document.getElementById("chessboard");
const moveListElement = document.getElementById("move-list");
const turnLabel = document.getElementById("turn-label");
const gameStatus = document.getElementById("game-status");
const blackStatus = document.getElementById("black-status");
const whiteStatus = document.getElementById("white-status");
const promotionDialog = document.getElementById("promotion-dialog");
const promotionOptions = document.getElementById("promotion-options");
const gameMode = document.getElementById("game-mode");
const blackName = document.getElementById("black-name");
const retryEngine = document.getElementById("retry-engine");

const symbols = {
  white: { king: "♚", queen: "♛", rook: "♜", bishop: "♝", knight: "♞", pawn: "♟" },
  black: { king: "♚", queen: "♛", rook: "♜", bishop: "♝", knight: "♞", pawn: "♟" }
};

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];
let board;
let turn = "white";
let selected = null;
let legalMoves = [];
let lastMove = null;
let history = [];
let enPassant = null;
let gameOver = false;
let engineWorker = null;
let engineTimeout = null;
let engineError = "";
let promotionPending = false;
let interactionPending = false;
let gamePreferences = { boardTheme: "blue", showLegal: true, showCoordinates: false, sound: false };
let audioContext = null;
let castlingRights = {
  whiteKing: true,
  whiteQueen: true,
  blackKing: true,
  blackQueen: true
};

function createInitialBoard() {
  const empty = () => Array.from({ length: 8 }, () => Array(8).fill(null));
  const result = empty();
  const backRank = ["rook", "knight", "bishop", "queen", "king", "bishop", "knight", "rook"];

  for (let col = 0; col < 8; col++) {
    result[0][col] = { type: backRank[col], color: "black" };
    result[1][col] = { type: "pawn", color: "black" };
    result[6][col] = { type: "pawn", color: "white" };
    result[7][col] = { type: backRank[col], color: "white" };
  }
  return result;
}

function setGamePreferences(settings) {
  gamePreferences = { ...settings };
  boardElement.dataset.theme = settings.boardTheme;
  if (board) render();
}

function prepareMoveSound() {
  if (!gamePreferences.sound) return;
  try {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    audioContext.resume().catch(() => {
      document.getElementById("position-feedback").textContent = "Move sound is unavailable in this browser.";
    });
  } catch {
    document.getElementById("position-feedback").textContent = "Move sound is unavailable in this browser.";
  }
}

function playMoveSound() {
  if (!gamePreferences.sound || !audioContext) return;
  try {
    if (audioContext.state !== "running") throw new Error("Audio is suspended.");
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.frequency.value = 440;
    gain.gain.setValueAtTime(0.06, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.1);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.1);
  } catch {
    document.getElementById("position-feedback").textContent = "Move sound is unavailable in this browser.";
  }
}

function resetGame() {
  stopEngine();
  document.getElementById("position-feedback").textContent = "";
  engineError = "";
  promotionPending = false;
  promotionDialog.hidden = true;
  board = createInitialBoard();
  turn = "white";
  selected = null;
  legalMoves = [];
  lastMove = null;
  history = [];
  enPassant = null;
  gameOver = false;
  castlingRights = {
    whiteKing: true,
    whiteQueen: true,
    blackKing: true,
    blackQueen: true
  };
  render();
}

function cloneBoard(source) {
  return source.map(row => row.map(piece => piece ? { ...piece } : null));
}

function inBounds(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

function opponent(color) {
  return color === "white" ? "black" : "white";
}

function isInsideCheck(color, testBoard = board) {
  let kingRow = -1;
  let kingCol = -1;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if (testBoard[row][col]?.type === "king" && testBoard[row][col].color === color) {
        kingRow = row;
        kingCol = col;
      }
    }
  }

  if (kingRow === -1) return true;

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = testBoard[row][col];
      if (piece && piece.color !== color && pieceAttacks(testBoard, row, col, piece, kingRow, kingCol)) {
        return true;
      }
    }
  }
  return false;
}

function pieceAttacks(testBoard, row, col, piece, targetRow, targetCol) {
  const dr = targetRow - row;
  const dc = targetCol - col;

  if (piece.type === "pawn") {
    return Math.abs(dc) === 1 && dr === (piece.color === "white" ? -1 : 1);
  }
  if (piece.type === "king") {
    return Math.max(Math.abs(dr), Math.abs(dc)) === 1;
  }
  if (piece.type === "knight") {
    return (Math.abs(dr) === 2 && Math.abs(dc) === 1) || (Math.abs(dr) === 1 && Math.abs(dc) === 2);
  }

  if (piece.type === "bishop" || piece.type === "rook" || piece.type === "queen") {
    const diagonal = Math.abs(dr) === Math.abs(dc);
    const straight = dr === 0 || dc === 0;
    if (!((piece.type === "bishop" && diagonal) ||
          (piece.type === "rook" && straight) ||
          (piece.type === "queen" && (diagonal || straight)))) {
      return false;
    }

    const rowStep = Math.sign(dr);
    const colStep = Math.sign(dc);
    let currentRow = row + rowStep;
    let currentCol = col + colStep;
    while (currentRow !== targetRow || currentCol !== targetCol) {
      if (!inBounds(currentRow, currentCol) || testBoard[currentRow][currentCol]) return false;
      currentRow += rowStep;
      currentCol += colStep;
    }
    return true;
  }
  return false;
}

function hasCastlingRights(color, side) {
  if (gameOver) return false;
  const rightsKey = `${color}${side === "king" ? "King" : "Queen"}`;
  if (!castlingRights[rightsKey]) return false;
  const kingRow = color === "white" ? 7 : 0;
  const king = board[kingRow][4];
  if (king?.type !== "king" || king.color !== color) return false;

  const rookCol = side === "king" ? 7 : 0;
  const rook = board[kingRow][rookCol];
  return rook?.type === "rook" && rook.color === color;
}

function pseudoMoves(row, col) {
  const piece = board[row][col];
  if (!piece) return [];
  const moves = [];
  const add = (toRow, toCol, extra = {}) => {
    if (inBounds(toRow, toCol)) moves.push({ row: toRow, col: toCol, ...extra });
  };

  if (piece.type === "pawn") {
    const direction = piece.color === "white" ? -1 : 1;
    const startRow = piece.color === "white" ? 6 : 1;
    if (inBounds(row + direction, col) && !board[row + direction][col]) {
      add(row + direction, col);
      if (row === startRow && !board[row + 2 * direction][col]) add(row + 2 * direction, col);
    }
    for (const dc of [-1, 1]) {
      const toRow = row + direction;
      const toCol = col + dc;
      if (!inBounds(toRow, toCol)) continue;
      if (board[toRow][toCol] && board[toRow][toCol].color !== piece.color) {
        add(toRow, toCol);
      } else if (enPassant && enPassant.row === toRow && enPassant.col === toCol) {
        add(toRow, toCol, { enPassant: true });
      }
    }
  }

  if (piece.type === "knight") {
    for (const [dr, dc] of [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]]) {
      const toRow = row + dr;
      const toCol = col + dc;
      if (inBounds(toRow, toCol) && board[toRow][toCol]?.color !== piece.color) add(toRow, toCol);
    }
  }

  if (piece.type === "bishop" || piece.type === "rook" || piece.type === "queen") {
    const directions = piece.type === "bishop" ? [[-1,-1],[-1,1],[1,-1],[1,1]]
      : piece.type === "rook" ? [[-1,0],[1,0],[0,-1],[0,1]]
      : [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]];
    for (const [dr, dc] of directions) {
      let toRow = row + dr;
      let toCol = col + dc;
      while (inBounds(toRow, toCol)) {
        if (!board[toRow][toCol]) {
          add(toRow, toCol);
        } else {
          if (board[toRow][toCol].color !== piece.color) add(toRow, toCol);
          break;
        }
        toRow += dr;
        toCol += dc;
      }
    }
  }

  if (piece.type === "king") {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const toRow = row + dr;
        const toCol = col + dc;
        if (inBounds(toRow, toCol) && board[toRow][toCol]?.color !== piece.color) add(toRow, toCol);
      }
    }

    if (!isInsideCheck(piece.color)) {
      if (hasCastlingRights(piece.color, "king") &&
          !board[row][5] && !board[row][6] &&
          !isSquareAttacked(row, 5, opponent(piece.color)) &&
          !isSquareAttacked(row, 6, opponent(piece.color))) {
        add(row, 6, { castle: "king" });
      }
      if (hasCastlingRights(piece.color, "queen") &&
          !board[row][1] && !board[row][2] && !board[row][3] &&
          !isSquareAttacked(row, 3, opponent(piece.color)) &&
          !isSquareAttacked(row, 2, opponent(piece.color))) {
        add(row, 2, { castle: "queen" });
      }
    }
  }

  return moves;
}

function isSquareAttacked(row, col, byColor) {
  for (let fromRow = 0; fromRow < 8; fromRow++) {
    for (let fromCol = 0; fromCol < 8; fromCol++) {
      const piece = board[fromRow][fromCol];
      if (piece?.color === byColor && pieceAttacks(board, fromRow, fromCol, piece, row, col)) return true;
    }
  }
  return false;
}

function getLegalMoves(row, col) {
  const piece = board[row][col];
  if (!piece || piece.color !== turn) return [];

  return pseudoMoves(row, col).filter(move => {
    const testBoard = cloneBoard(board);
    testBoard[move.row][move.col] = testBoard[row][col];
    testBoard[row][col] = null;
    if (move.enPassant) testBoard[row][move.col] = null;
    if (move.castle === "king") {
      testBoard[move.row][5] = testBoard[move.row][7];
      testBoard[move.row][7] = null;
    } else if (move.castle === "queen") {
      testBoard[move.row][3] = testBoard[move.row][0];
      testBoard[move.row][0] = null;
    }
    return !isInsideCheck(piece.color, testBoard);
  });
}

function squareName(row, col) {
  return `${files[col]}${8 - row}`;
}

function coordinateNotation(fromRow, fromCol, toRow, toCol, piece, captured) {
  const pieceLetter = piece.type === "pawn" ? "" : piece.type === "knight" ? "N" : piece.type[0].toUpperCase();
  const capture = captured ? "x" : "";
  return `${pieceLetter}${capture}${squareName(toRow, toCol)}`;
}

function makeMove(fromRow, fromCol, move) {
  const movingPiece = board[fromRow][fromCol];
  const captured = board[move.row][move.col];
  const snapshot = {
    board: cloneBoard(board),
    turn,
    enPassant,
    lastMove,
    castlingRights: { ...castlingRights },
    notation: null
  };

  board[move.row][move.col] = movingPiece;
  board[fromRow][fromCol] = null;

  if (move.enPassant) board[fromRow][move.col] = null;

  if (move.castle === "king") {
    board[move.row][5] = board[move.row][7];
    board[move.row][7] = null;
  } else if (move.castle === "queen") {
    board[move.row][3] = board[move.row][0];
    board[move.row][0] = null;
  }

  snapshot.notation = coordinateNotation(fromRow, fromCol, move.row, move.col, movingPiece, captured || move.enPassant);

  enPassant = null;
  if (movingPiece.type === "pawn" && Math.abs(move.row - fromRow) === 2) {
    enPassant = { row: (move.row + fromRow) / 2, col: move.col };
  }

  if (movingPiece.type === "pawn" && (move.row === 0 || move.row === 7)) {
    if (move.promotion) {
      board[move.row][move.col] = { type: move.promotion, color: movingPiece.color };
      snapshot.uci = `${squareName(fromRow, fromCol)}${squareName(move.row, move.col)}${promotionLetter(move.promotion)}`;
      updateCastlingRights(movingPiece, captured, fromRow, fromCol, move.row, move.col);
      finishMove(snapshot, movingPiece, fromRow, fromCol, move);
      return;
    }
    promotionPending = true;
    showPromotion(movingPiece.color, pieceType => {
      promotionPending = false;
      board[move.row][move.col] = { type: pieceType, color: movingPiece.color };
      snapshot.uci = `${squareName(fromRow, fromCol)}${squareName(move.row, move.col)}${promotionLetter(pieceType)}`;
      updateCastlingRights(movingPiece, captured, fromRow, fromCol, move.row, move.col);
      finishMove(snapshot, movingPiece, fromRow, fromCol, move);
    });
    return;
  }

  snapshot.uci = `${squareName(fromRow, fromCol)}${squareName(move.row, move.col)}`;
  updateCastlingRights(movingPiece, captured, fromRow, fromCol, move.row, move.col);
  finishMove(snapshot, movingPiece, fromRow, fromCol, move);
}

function promotionLetter(type) {
  return { queen: "q", rook: "r", bishop: "b", knight: "n" }[type];
}

function updateCastlingRights(movingPiece, captured, fromRow, fromCol, toRow, toCol) {
  if (movingPiece.type === "king") {
    castlingRights[`${movingPiece.color}King`] = false;
    castlingRights[`${movingPiece.color}Queen`] = false;
  }

  if (movingPiece.type === "rook") {
    if (fromRow === 7 && fromCol === 0) castlingRights.whiteQueen = false;
    if (fromRow === 7 && fromCol === 7) castlingRights.whiteKing = false;
    if (fromRow === 0 && fromCol === 0) castlingRights.blackQueen = false;
    if (fromRow === 0 && fromCol === 7) castlingRights.blackKing = false;
  }

  if (captured?.type === "rook") {
    if (toRow === 7 && toCol === 0) castlingRights.whiteQueen = false;
    if (toRow === 7 && toCol === 7) castlingRights.whiteKing = false;
    if (toRow === 0 && toCol === 0) castlingRights.blackQueen = false;
    if (toRow === 0 && toCol === 7) castlingRights.blackKing = false;
  }
}

function showPromotion(color, callback) {
  promotionOptions.innerHTML = "";
  for (const type of ["queen", "rook", "bishop", "knight"]) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `promotion-choice ${color}`;
    button.textContent = symbols[color][type];
    button.setAttribute("aria-label", `Promote to ${type}`);
    button.addEventListener("click", () => runAuthorized(() => {
      promotionDialog.hidden = true;
      callback(type);
    }));
    promotionOptions.appendChild(button);
  }
  promotionDialog.hidden = false;
}

function finishMove(snapshot, movingPiece, fromRow, fromCol, move) {
  document.getElementById("position-feedback").textContent = "";
  lastMove = { fromRow, fromCol, toRow: move.row, toCol: move.col };
  turn = opponent(turn);
  history.push(snapshot);

  const currentKingInCheck = isInsideCheck(turn);
  const hasAnyMove = hasLegalMove(turn);
  let suffix = "";
  if (currentKingInCheck) suffix = hasAnyMove ? "+" : "#";

  if (!snapshot.notation) snapshot.notation = "";
  snapshot.notation += suffix;

  if (!hasAnyMove) {
    gameOver = true;
  }

  selected = null;
  legalMoves = [];
  render();
  playMoveSound();
  if (gameMode.value === "stockfish" && turn === "black" && !gameOver) requestEngineMove();
}

function hasLegalMove(color) {
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      if (board[row][col]?.color === color) {
        const originalTurn = turn;
        turn = color;
        const moves = getLegalMoves(row, col);
        turn = originalTurn;
        if (moves.length) return true;
      }
    }
  }
  return false;
}

function undoMove() {
  if (!history.length || promotionPending) return;
  document.getElementById("position-feedback").textContent = "";
  stopEngine();
  engineError = "";
  let snapshot = history.pop();
  if (gameMode.value === "stockfish" && snapshot.turn === "black" && history.length) {
    snapshot = history.pop();
  }
  board = snapshot.board;
  turn = snapshot.turn;
  enPassant = snapshot.enPassant;
  lastMove = snapshot.lastMove;
  castlingRights = { ...snapshot.castlingRights };
  selected = null;
  legalMoves = [];
  gameOver = false;
  render();
}

function handleSquareClick(row, col) {
  if (gameOver || promotionPending || (gameMode.value === "stockfish" && turn === "black")) return;
  const piece = board[row][col];

  if (selected) {
    const move = legalMoves.find(candidate => candidate.row === row && candidate.col === col);
    if (move) {
      makeMove(selected.row, selected.col, move);
      return;
    }
  }

  if (piece?.color === turn) {
    selected = { row, col };
    legalMoves = getLegalMoves(row, col);
  } else {
    selected = null;
    legalMoves = [];
  }
  render();
}

async function runAuthorized(action) {
  if (interactionPending) return;
  interactionPending = true;
  try {
    if (await authorizePlay()) action();
  } finally {
    interactionPending = false;
  }
}

function render() {
  boardElement.innerHTML = "";

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const square = document.createElement("button");
      square.type = "button";
      square.className = `square ${(row + col) % 2 === 0 ? "light" : "dark"}`;
      square.setAttribute("role", "gridcell");
      square.setAttribute("aria-label", `${squareName(row, col)}${board[row][col] ? ` ${board[row][col].color} ${board[row][col].type}` : ""}`);

      if (selected?.row === row && selected?.col === col) square.classList.add("selected");
      if (lastMove && ((lastMove.fromRow === row && lastMove.fromCol === col) ||
                       (lastMove.toRow === row && lastMove.toCol === col))) square.classList.add("last-move");

      const move = legalMoves.find(candidate => candidate.row === row && candidate.col === col);
      if (move && gamePreferences.showLegal) {
        square.classList.add("legal");
        if (board[row][col] || move.enPassant) square.classList.add("capture");
      }

      if (board[row][col]?.type === "king" &&
          board[row][col].color === turn &&
          isInsideCheck(turn)) {
        square.classList.add("check");
      }

      const piece = board[row][col];
      if (gamePreferences.showCoordinates && (col === 0 || row === 7)) {
        if (col === 0) {
          const rank = document.createElement("span");
          rank.className = "coordinate rank";
          rank.setAttribute("aria-hidden", "true");
          rank.textContent = String(8 - row);
          square.appendChild(rank);
        }
        if (row === 7) {
          const file = document.createElement("span");
          file.className = "coordinate file";
          file.setAttribute("aria-hidden", "true");
          file.textContent = files[col];
          square.appendChild(file);
        }
      }
      if (piece) {
        const pieceElement = document.createElement("span");
        pieceElement.className = `piece ${piece.color}`;
        pieceElement.setAttribute("aria-hidden", "true");
        pieceElement.textContent = symbols[piece.color][piece.type];
        square.appendChild(pieceElement);
      }

      square.addEventListener("click", () => {
        prepareMoveSound();
        runAuthorized(() => handleSquareClick(row, col));
      });
      boardElement.appendChild(square);
    }
  }

  document.querySelector(".player-black").classList.toggle("active", turn === "black");
  document.querySelector(".player-white").classList.toggle("active", turn === "white");
  renderStatus();
  renderMoves();
}

function renderStatus() {
  const inCheck = isInsideCheck(turn);
  const hasMove = hasLegalMove(turn);
  blackName.textContent = gameMode.value === "stockfish" ? "Stockfish (Black)" : "Black";
  blackStatus.textContent = turn === "black" ? (gameMode.value === "stockfish" ? "Thinking" : "Your turn") : "Waiting";
  whiteStatus.textContent = turn === "white" ? "Your turn" : "Waiting";

  if (gameOver) {
    if (inCheck) {
      const winner = opponent(turn);
      turnLabel.textContent = "Checkmate";
      gameStatus.textContent = `${winner[0].toUpperCase()}${winner.slice(1)} wins`;
    } else {
      turnLabel.textContent = "Draw";
      gameStatus.textContent = "Stalemate";
    }
  } else {
    turnLabel.textContent = `${turn[0].toUpperCase()}${turn.slice(1)} to move`;
    gameStatus.textContent = engineError || (gameMode.value === "stockfish" && turn === "black"
      ? "Stockfish is thinking..." : inCheck ? "King in check" : "Game in progress");
  }
  if (engineError) blackStatus.textContent = "Unavailable";
  retryEngine.hidden = !engineError;

  if (!gameOver && !hasMove) {
    gameOver = true;
  }
}

function stopEngine() {
  clearTimeout(engineTimeout);
  engineTimeout = null;
  if (engineWorker) engineWorker.terminate();
  engineWorker = null;
}

function requestEngineMove() {
  if (gameMode.value !== "stockfish" || turn !== "black" || gameOver || engineWorker) return;
  engineError = "";
  renderStatus();
  let worker;
  try {
    worker = new Worker("vendor/stockfish/stockfish-19-lite-single.js");
  } catch (error) {
    failEngine(error.message);
    return;
  }
  engineWorker = worker;
  engineTimeout = setTimeout(() => failEngine("Stockfish timed out. Please retry."), 30000);
  worker.onerror = event => {
    if (worker !== engineWorker) return;
    event.preventDefault();
    failEngine("Stockfish could not load. Check your connection and retry.");
  };
  worker.onmessage = async event => {
    if (worker !== engineWorker || typeof event.data !== "string") return;
    for (const line of event.data.split("\n")) {
      if (line.trim() === "uciok") {
        worker.postMessage("isready");
      } else if (line.trim() === "readyok") {
        worker.postMessage(`position startpos moves ${history.map(entry => entry.uci).join(" ")}`);
        worker.postMessage("go movetime 500");
      } else if (line.startsWith("bestmove ")) {
        const match = /^bestmove ([a-h][1-8])([a-h][1-8])([qrbn])?(?:\s|$)/.exec(line);
        if (!match) {
          failEngine("Stockfish returned an invalid move. Please retry.");
          return;
        }
        const fromCol = files.indexOf(match[1][0]);
        const fromRow = 8 - Number(match[1][1]);
        const toCol = files.indexOf(match[2][0]);
        const toRow = 8 - Number(match[2][1]);
        const move = getLegalMoves(fromRow, fromCol).find(candidate => candidate.row === toRow && candidate.col === toCol);
        const promotion = { q: "queen", r: "rook", b: "bishop", n: "knight" }[match[3]];
        const isPromotion = board[fromRow][fromCol]?.type === "pawn" && toRow === 7;
        if (!move || Boolean(promotion) !== isPromotion) {
          failEngine("Stockfish returned an illegal move. Please retry.");
          return;
        }
        if (!(await authorizePlay()) || worker !== engineWorker) return;
        stopEngine();
        makeMove(fromRow, fromCol, { ...move, promotion });
        return;
      }
    }
  };
  worker.postMessage("uci");
}

function failEngine(message) {
  stopEngine();
  engineError = message;
  renderStatus();
}

function renderMoves() {
  moveListElement.innerHTML = "";
  history.forEach((snapshot, index) => {
    if (index % 2 === 0) {
      const item = document.createElement("li");
      item.textContent = `${index / 2 + 1}. ${snapshot.notation || ""}`;
      const blackMove = history[index + 1];
      if (blackMove) item.append(document.createTextNode(`  ${blackMove.notation || ""}`));
      moveListElement.appendChild(item);
    }
  });
  moveListElement.scrollTop = moveListElement.scrollHeight;
}

document.getElementById("new-game").addEventListener("click", () => runAuthorized(resetGame));
document.getElementById("undo").addEventListener("click", () => runAuthorized(undoMove));
gameMode.addEventListener("change", () => runAuthorized(resetGame));
retryEngine.addEventListener("click", () => runAuthorized(requestEngineMove));

resetGame();
