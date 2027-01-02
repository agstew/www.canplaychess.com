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
let manualResult = null;
let turnStartedAt = Date.now();
let engineWorker = null;
let engineTimeout = null;
let engineError = "";
let promotionPending = false;
let pendingPromotionSnapshot = null;
let interactionPending = false;
let viewOnlyFlipped = false;
const initialGamePreferences = {
  boardTheme: "blue", showLegal: true, showCoordinates: false, sound: false,
  pieceStyle: "classic", coordinatePosition: "inside", highlightLastMove: true, moveMethod: "both",
  backgroundTheme: "none", pieceAnimation: "medium", winCelebration: "none",
  resultAnimations: false, specialThemes: false, soundTheme: "default",
  autoQueen: false, confirmResignOrDraw: true, confirmMove: false, focusMode: false,
  whiteOnBottom: true, castlingMethod: "normal", showTimestamps: false,
  darkMode: false, showPieceIcons: false, siteBackground: "none"
};
let gamePreferences = { ...initialGamePreferences };
let onlineGame = null;
let onlineBusy = false;
let onlineTimer = null;
let onlineGeneration = 0;
let pieceDrag = null;
let suppressBoardClick = false;
let audioContext = null;
const effectTimers = new Map();
const effectAnimations = new Map();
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
  cancelPieceDrag();
  clearBoardEffects("game-board");
  gamePreferences = { ...initialGamePreferences, ...settings };
  document.body.classList.toggle("dark-mode", gamePreferences.darkMode);
  document.body.dataset.siteBackground = gamePreferences.siteBackground;
  setFocusMode(gamePreferences.focusMode);
  if (board) render();
}

function boardIsFlipped(preferences) {
  if (gameMode.value === "online" && onlineGame) return onlineGame.color === "black";
  if (gameMode.value === "view-only") return viewOnlyFlipped;
  return !preferences.whiteOnBottom && gameMode.value === "local" && turn === "black";
}

function setFocusMode(focus) {
  document.body.classList.toggle("focus-mode", focus);
  document.getElementById("focus-exit").hidden = !focus;
}

function applyBoardAppearance(element, preferences) {
  element.dataset.theme = preferences.boardTheme;
  element.dataset.pieceStyle = preferences.pieceStyle;
  element.dataset.moveMethod = preferences.moveMethod;
  element.dataset.orientation = boardIsFlipped(preferences) ? "black" : "white";
  element.dataset.specialTheme = preferences.specialThemes && gameMode.value === "stockfish" ? "stockfish" : "none";
  const prefix = element === boardElement ? "game-board" : "settings-board";
  document.getElementById(`${prefix}-wrap`).dataset.background = preferences.backgroundTheme;
}

function renderOutsideCoordinates(prefix, preferences) {
  const outside = preferences.showCoordinates && preferences.coordinatePosition === "outside";
  document.getElementById(`${prefix}-wrap`).dataset.coordinates = outside ? "outside" : "none";
  const flipped = boardIsFlipped(preferences);
  const ranks = ["8", "7", "6", "5", "4", "3", "2", "1"];
  for (const [suffix, labels] of [["ranks", flipped ? ranks.slice().reverse() : ranks], ["files", flipped ? files.slice().reverse() : files]]) {
    const element = document.getElementById(`${prefix}-${suffix}`);
    element.hidden = !outside;
    element.innerHTML = "";
    if (outside) for (const label of labels) {
      const span = document.createElement("span");
      span.textContent = label;
      element.appendChild(span);
    }
  }
}

function addSquareContents(square, piece, row, col, preferences) {
  if (preferences.showCoordinates && preferences.coordinatePosition === "inside") {
    const flipped = boardIsFlipped(preferences);
    for (const [show, className, label] of [[col === (flipped ? 7 : 0), "rank", String(8 - row)], [row === (flipped ? 0 : 7), "file", files[col]]]) {
      if (!show) continue;
      const coordinate = document.createElement("span");
      coordinate.className = `coordinate ${className}`;
      coordinate.setAttribute("aria-hidden", "true");
      coordinate.textContent = label;
      square.appendChild(coordinate);
    }
  }
  if (piece) {
    const pieceElement = document.createElement("span");
    pieceElement.className = `piece ${piece.color}`;
    pieceElement.setAttribute("aria-hidden", "true");
    const letters = { king: "K", queen: "Q", rook: "R", bishop: "B", knight: "N", pawn: "P" };
    pieceElement.textContent = preferences.pieceStyle === "letters" ? letters[piece.type] : symbols[piece.color][piece.type];
    square.appendChild(pieceElement);
  }
}

function renderBoardPreview(preferences) {
  clearBoardEffects("settings-board");
  const preview = document.getElementById("settings-board-preview");
  const position = createInitialBoard();
  position[4][4] = position[6][4];
  position[6][4] = null;
  applyBoardAppearance(preview, preferences);
  renderOutsideCoordinates("settings-board", preferences);
  preview.innerHTML = "";
  const flipped = boardIsFlipped(preferences);
  for (let displayRow = 0; displayRow < 8; displayRow++) {
    const row = flipped ? 7 - displayRow : displayRow;
    for (let displayCol = 0; displayCol < 8; displayCol++) {
      const col = flipped ? 7 - displayCol : displayCol;
      const square = document.createElement("div");
      square.dataset.row = String(row);
      square.dataset.col = String(col);
      square.className = `square ${(row + col) % 2 === 0 ? "light" : "dark"}`;
      if (preferences.highlightLastMove && col === 4 && (row === 4 || row === 6)) square.classList.add("last-move");
      addSquareContents(square, position[row][col], row, col, preferences);
      preview.appendChild(square);
    }
  }
}

function prefersReducedMotion() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function animatePieceMove(target, fromRow, fromCol, toRow, toCol, preferences) {
  if (preferences.pieceAnimation === "none" || prefersReducedMotion()) return false;
  const square = target.querySelector(`[data-row="${toRow}"][data-col="${toCol}"]`);
  const piece = square?.querySelector(".piece");
  if (!piece || typeof piece.animate !== "function") {
    document.getElementById("position-feedback").textContent = "Piece animations are unavailable in this browser.";
    return false;
  }
  const { width, height } = square.getBoundingClientRect();
  const direction = target.dataset.orientation === "black" ? -1 : 1;
  const dx = (fromCol - toCol) * width * direction;
  const dy = (fromRow - toRow) * height * direction;
  const styles = {
    slow: [600, "ease-in-out"], medium: [280, "ease"], fast: [100, "linear"],
    natural: [360, "cubic-bezier(.2,.8,.2,1)"], arcade: [180, "steps(4,end)"],
    dynamic: [320, "cubic-bezier(.15,1.3,.35,1)"], playful: [440, "ease-in-out"]
  };
  const [duration, easing] = styles[preferences.pieceAnimation];
  const frames = [{ transform: `translate(${dx}px, ${dy}px) translateY(-2%)` }];
  if (preferences.pieceAnimation === "playful") frames.push({ transform: `translate(${dx / 2}px, ${dy / 2}px) rotate(12deg) scale(1.12)` });
  frames.push({ transform: "translateY(-2%)" });
  piece.animate(frames, { duration, easing });
  return true;
}

function clearBoardEffects(prefix) {
  clearTimeout(effectTimers.get(prefix));
  effectTimers.delete(prefix);
  for (const animation of effectAnimations.get(prefix) || []) animation.cancel();
  effectAnimations.delete(prefix);
  document.getElementById(`${prefix}-effects`).innerHTML = "";
}

function playBoardEffects(prefix, preferences, won) {
  clearBoardEffects(prefix);
  const target = document.getElementById(prefix === "game-board" ? "chessboard" : "settings-board-preview");
  if (prefersReducedMotion()) return false;
  if (typeof target.animate !== "function") {
    if (preferences.resultAnimations || (won && preferences.winCelebration === "confetti")) {
      document.getElementById("position-feedback").textContent = "Board effects are unavailable in this browser.";
    }
    return false;
  }
  const animations = [];
  if (preferences.resultAnimations) {
    animations.push(target.animate([{ opacity: 1 }, { opacity: .65 }, { opacity: 1 }], { duration: 700, iterations: 2 }));
  }
  if (won && preferences.winCelebration === "confetti") {
    const container = document.getElementById(`${prefix}-effects`);
    const height = target.getBoundingClientRect().height;
    for (let index = 0; index < 24; index++) {
      const confetti = document.createElement("span");
      confetti.className = "confetti";
      confetti.dataset.color = String(index % 4);
      confetti.style.left = `${(index * 37) % 100}%`;
      container.appendChild(confetti);
      animations.push(confetti.animate([
        { transform: "translateY(-12px) rotate(0deg)", opacity: 1 },
        { transform: `translateY(${height}px) rotate(${index % 2 ? 360 : -360}deg)`, opacity: 0 }
      ], { duration: 1100, delay: (index % 5) * 70, fill: "both" }));
    }
  }
  if (!animations.length) return false;
  effectAnimations.set(prefix, animations);
  effectTimers.set(prefix, setTimeout(() => clearBoardEffects(prefix), 1600));
  return true;
}

function prepareMoveSound(preferences = gamePreferences) {
  if (!preferences.sound) return Promise.resolve(false);
  try {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    return audioContext.resume().then(() => true).catch(() => {
      document.getElementById("position-feedback").textContent = "Move sound is unavailable in this browser.";
      return false;
    });
  } catch {
    document.getElementById("position-feedback").textContent = "Move sound is unavailable in this browser.";
    return Promise.resolve(false);
  }
}

function playMoveSound(kind = "move", preferences = gamePreferences) {
  if (!preferences.sound) return false;
  if (!audioContext) {
    document.getElementById("position-feedback").textContent = "Move sound is unavailable in this browser.";
    return false;
  }
  try {
    if (audioContext.state !== "running") throw new Error("Audio is suspended.");
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const themes = {
      default: [440, "sine", .1], nature: [660, "sine", .2], metal: [880, "triangle", .12],
      marble: [330, "sine", .16], space: [220, "sawtooth", .24], beat: [110, "triangle", .13],
      silly: [740, "square", .12], lolz: [520, "sawtooth", .15],
      newspaper: [90, "square", .07], pebbles: [310, "triangle", .08]
    };
    const [frequency, type, length] = themes[preferences.soundTheme];
    const duration = length * (kind === "check" ? 1.6 : 1);
    oscillator.type = type;
    oscillator.frequency.value = frequency * ({ move: 1, capture: .7, check: 1.6 }[kind]);
    gain.gain.setValueAtTime(0.06, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + duration);
    return true;
  } catch {
    document.getElementById("position-feedback").textContent = "Move sound is unavailable in this browser.";
    return false;
  }
}

async function previewMoveSound(preferences) {
  const preview = { ...preferences, sound: true };
  if (!await prepareMoveSound(preview)) return false;
  return playMoveSound("move", preview);
}

function resetGame() {
  cancelPieceDrag();
  clearBoardEffects("game-board");
  stopEngine();
  document.getElementById("position-feedback").textContent = "";
  engineError = "";
  promotionPending = false;
  pendingPromotionSnapshot = null;
  viewOnlyFlipped = false;
  promotionDialog.hidden = true;
  board = createInitialBoard();
  turn = "white";
  selected = null;
  legalMoves = [];
  lastMove = null;
  history = [];
  enPassant = null;
  gameOver = false;
  manualResult = null;
  turnStartedAt = Date.now();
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

function viewBoard() {
  viewOnlyFlipped = document.querySelector(".game-panel").dataset.orientation === "black";
  gameMode.value = "view-only";
  cancelPieceDrag();
  stopEngine();
  clearBoardEffects("game-board");
  if (pendingPromotionSnapshot) {
    board = pendingPromotionSnapshot.board;
    turn = pendingPromotionSnapshot.turn;
    enPassant = pendingPromotionSnapshot.enPassant;
    lastMove = pendingPromotionSnapshot.lastMove;
    castlingRights = { ...pendingPromotionSnapshot.castlingRights };
  }
  promotionPending = false;
  pendingPromotionSnapshot = null;
  promotionDialog.hidden = true;
  selected = null;
  legalMoves = [];
  engineError = "";
  render();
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
  if (gameMode.value === "view-only") return;
  if (gameMode.value === "online") return makeOnlineMove(fromRow, fromCol, move);
  const movingPiece = board[fromRow][fromCol];
  const captured = board[move.row][move.col];
  const snapshot = {
    board: cloneBoard(board),
    turn,
    enPassant,
    lastMove,
    castlingRights: { ...castlingRights },
    movedPiece: { ...movingPiece },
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
    if (gamePreferences.autoQueen && !move.forcePromotionChoice && !move.promotion) move = { ...move, promotion: "queen" };
    if (move.promotion) {
      board[move.row][move.col] = { type: move.promotion, color: movingPiece.color };
      snapshot.uci = `${squareName(fromRow, fromCol)}${squareName(move.row, move.col)}${promotionLetter(move.promotion)}`;
      updateCastlingRights(movingPiece, captured, fromRow, fromCol, move.row, move.col);
      finishMove(snapshot, movingPiece, fromRow, fromCol, move);
      return;
    }
    promotionPending = true;
    pendingPromotionSnapshot = snapshot;
    showPromotion(movingPiece.color, pieceType => {
      if (gameMode.value === "view-only" || !promotionPending) return;
      promotionPending = false;
      pendingPromotionSnapshot = null;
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
  snapshot.elapsedMs = Math.max(0, Date.now() - turnStartedAt);
  turnStartedAt = Date.now();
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
  animatePieceMove(boardElement, fromRow, fromCol, move.row, move.col, gamePreferences);
  if (move.castle) animatePieceMove(boardElement, move.row, move.castle === "king" ? 7 : 0,
    move.row, move.castle === "king" ? 5 : 3, gamePreferences);
  playMoveSound(currentKingInCheck ? "check" : snapshot.board[move.row][move.col] || move.enPassant ? "capture" : "move");
  if (gameOver) playBoardEffects("game-board", gamePreferences,
    currentKingInCheck && (gameMode.value === "local" || movingPiece.color === "white"));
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
  if (gameMode.value === "online") return;
  if (gameMode.value === "view-only" || promotionPending) return;
  if (manualResult) {
    clearBoardEffects("game-board");
    manualResult = null;
    gameOver = false;
    turnStartedAt = Date.now();
    render();
    if (gameMode.value === "stockfish" && turn === "black") requestEngineMove();
    return;
  }
  if (!history.length) return;
  clearBoardEffects("game-board");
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
  turnStartedAt = Date.now();
  render();
}

function getPlayerLegalMoves(row, col) {
  return getLegalMoves(row, col).map(move => ({
    ...move, inputCol: move.castle && gamePreferences.castlingMethod === "legacy"
      ? move.castle === "king" ? 7 : 0 : move.col
  }));
}

function requestPlayerMove(fromRow, fromCol, move, forcePromotionChoice) {
  if (gamePreferences.confirmMove && !window.confirm(`Play ${squareName(fromRow, fromCol)} to ${squareName(move.row, move.col)}?`)) {
    selected = null;
    legalMoves = [];
    render();
    return;
  }
  makeMove(fromRow, fromCol, { ...move, forcePromotionChoice });
}

function finishManualResult(result) {
  cancelPieceDrag();
  stopEngine();
  engineError = "";
  document.getElementById("position-feedback").textContent = "";
  selected = null;
  legalMoves = [];
  manualResult = result;
  gameOver = true;
  render();
  playBoardEffects("game-board", gamePreferences,
    Boolean(result.winner) && (gameMode.value === "local" || result.winner === "white"));
}

function resignGame() {
  if (gameOver || promotionPending) return;
  if (gameMode.value === "online") {
    if (gamePreferences.confirmResignOrDraw && !window.confirm("Resign this online game?")) return;
    return performOnlineAction("resign");
  }
  const color = gameMode.value === "stockfish" ? "white" : turn;
  if (gamePreferences.confirmResignOrDraw && !window.confirm(`Resign as ${color}?`)) return;
  finishManualResult({ type: "resignation", winner: opponent(color) });
}

function agreeDraw() {
  if (gameMode.value === "online") return performOnlineAction("draw");
  if (gameMode.value !== "local") {
    document.getElementById("position-feedback").textContent = "Draw agreements are available only in shared-device games.";
    return;
  }
  if (gameOver || promotionPending) return;
  if (gamePreferences.confirmResignOrDraw && !window.confirm("Do both players agree to a draw?")) return;
  finishManualResult({ type: "draw", winner: null });
}

function handleSquareClick(row, col, forcePromotionChoice = false) {
  if (gameMode.value === "online" && !onlineCanMove()) return;
  if (gameMode.value === "view-only" || gameOver || promotionPending || (gameMode.value === "stockfish" && turn === "black")) return;
  const piece = board[row][col];

  if (selected) {
    const move = legalMoves.find(candidate => candidate.row === row && candidate.inputCol === col);
    if (move) {
      requestPlayerMove(selected.row, selected.col, move, forcePromotionChoice);
      return;
    }
  }

  if (piece?.color === turn) {
    selected = { row, col };
    legalMoves = getPlayerLegalMoves(row, col);
  } else {
    selected = null;
    legalMoves = [];
  }
  render();
}

function moveDraggedPiece(fromRow, fromCol, toRow, toCol, forcePromotionChoice = false) {
  if (gameMode.value === "online" && !onlineCanMove()) return;
  if (gameMode.value === "view-only" || gameOver || promotionPending || (gameMode.value === "stockfish" && turn === "black")) return;
  if (!inBounds(fromRow, fromCol) || !inBounds(toRow, toCol) || board[fromRow][fromCol]?.color !== turn) return;
  const move = getPlayerLegalMoves(fromRow, fromCol).find(candidate => candidate.row === toRow && candidate.inputCol === toCol);
  if (!move) {
    document.getElementById("position-feedback").textContent = "That piece cannot move to that square.";
    return;
  }
  requestPlayerMove(fromRow, fromCol, move, forcePromotionChoice);
}

function cancelPieceDrag() {
  if (!pieceDrag) return;
  const drag = pieceDrag;
  pieceDrag = null;
  drag.square.classList.remove("dragging");
  drag.piece.style.removeProperty("transform");
  if (boardElement.hasPointerCapture(drag.pointerId)) boardElement.releasePointerCapture(drag.pointerId);
}

boardElement.addEventListener("pointerdown", event => {
  if (gameMode.value === "online" && !onlineCanMove()) return;
  suppressBoardClick = false;
  if (gameMode.value === "view-only" || gamePreferences.moveMethod === "click" || event.button !== 0 || !event.isPrimary ||
      interactionPending || gameOver || promotionPending || (gameMode.value === "stockfish" && turn === "black")) return;
  const square = event.target.closest(".square");
  if (!square || !boardElement.contains(square)) return;
  const row = Number(square.dataset.row);
  const col = Number(square.dataset.col);
  if (board[row][col]?.color !== turn) return;
  cancelPieceDrag();
  pieceDrag = { square, piece: square.querySelector(".piece"), row, col,
    pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
  boardElement.setPointerCapture(event.pointerId);
});

boardElement.addEventListener("pointermove", event => {
  if (!pieceDrag || pieceDrag.pointerId !== event.pointerId) return;
  const dx = event.clientX - pieceDrag.x;
  const dy = event.clientY - pieceDrag.y;
  if (Math.hypot(dx, dy) < 5 && !pieceDrag.moved) return;
  pieceDrag.moved = true;
  pieceDrag.square.classList.add("dragging");
  pieceDrag.piece.style.transform = `translate(${dx}px, ${dy}px)`;
});

boardElement.addEventListener("pointerup", event => {
  if (!pieceDrag || pieceDrag.pointerId !== event.pointerId) return;
  const drag = pieceDrag;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".square");
  cancelPieceDrag();
  suppressBoardClick = true;
  if (!drag.moved) {
    if (gamePreferences.moveMethod === "both" && target === drag.square) {
      prepareMoveSound();
      runAuthorized(() => handleSquareClick(drag.row, drag.col, event.altKey));
    }
    return;
  }
  if (!target || !boardElement.contains(target)) return;
  prepareMoveSound();
  runAuthorized(() => moveDraggedPiece(drag.row, drag.col, Number(target.dataset.row), Number(target.dataset.col), event.altKey));
});
boardElement.addEventListener("pointercancel", cancelPieceDrag);
boardElement.addEventListener("lostpointercapture", cancelPieceDrag);

async function runAuthorized(action) {
  if (gameMode.value === "view-only" || interactionPending) return;
  interactionPending = true;
  try {
    if (await authorizePlay() && gameMode.value !== "view-only") await action();
  } finally {
    interactionPending = false;
  }
}

function render() {
  cancelPieceDrag();
  boardElement.setAttribute("aria-readonly", String(gameMode.value === "view-only"));
  applyBoardAppearance(boardElement, gamePreferences);
  renderOutsideCoordinates("game-board", gamePreferences);
  boardElement.innerHTML = "";

  const flipped = boardIsFlipped(gamePreferences);
  document.querySelector(".game-panel").dataset.orientation = flipped ? "black" : "white";
  for (let displayRow = 0; displayRow < 8; displayRow++) {
    const row = flipped ? 7 - displayRow : displayRow;
    for (let displayCol = 0; displayCol < 8; displayCol++) {
      const col = flipped ? 7 - displayCol : displayCol;
      const square = document.createElement("button");
      square.type = "button";
      square.disabled = gameMode.value === "view-only" || (gameMode.value === "online" && !onlineCanMove());
      square.dataset.row = String(row);
      square.dataset.col = String(col);
      square.className = `square ${(row + col) % 2 === 0 ? "light" : "dark"}`;
      square.setAttribute("role", "gridcell");
      square.setAttribute("aria-label", `${squareName(row, col)}${board[row][col] ? ` ${board[row][col].color} ${board[row][col].type}` : ""}`);

      if (selected?.row === row && selected?.col === col) square.classList.add("selected");
      if (gamePreferences.highlightLastMove && lastMove && ((lastMove.fromRow === row && lastMove.fromCol === col) ||
                       (lastMove.toRow === row && lastMove.toCol === col))) square.classList.add("last-move");

      const move = legalMoves.find(candidate => candidate.row === row && candidate.inputCol === col);
      if (move && gamePreferences.showLegal) {
        square.classList.add("legal");
        if (move.castle) square.classList.add("castle-target");
        else if (board[row][col] || move.enPassant) square.classList.add("capture");
      }

      if (board[row][col]?.type === "king" &&
          board[row][col].color === turn &&
          isInsideCheck(turn)) {
        square.classList.add("check");
      }

      const piece = board[row][col];
      addSquareContents(square, piece, row, col, gamePreferences);

      square.addEventListener("click", event => {
        if (event.detail !== 0 && (suppressBoardClick || gamePreferences.moveMethod === "drag")) return;
        prepareMoveSound();
        runAuthorized(() => handleSquareClick(row, col, event.altKey));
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
  if (gameMode.value === "online" && onlineGame) {
    renderOnlineStatus();
    return;
  }
  document.getElementById("white-name").textContent = "White";
  document.getElementById("agree-draw").textContent = "Agree draw";
  const viewOnly = gameMode.value === "view-only";
  document.getElementById("undo").disabled = viewOnly;
  if (viewOnly) {
    blackName.textContent = "Black";
    blackStatus.textContent = "View only";
    whiteStatus.textContent = "View only";
    document.getElementById("resign-game").disabled = true;
    document.getElementById("agree-draw").disabled = true;
    retryEngine.hidden = true;
    turnLabel.textContent = "View-only board";
    gameStatus.textContent = "Pieces are fixed. Moving and dragging are disabled.";
    return;
  }
  const inCheck = isInsideCheck(turn);
  const hasMove = hasLegalMove(turn);
  blackName.textContent = gameMode.value === "stockfish" ? "Stockfish (Black)" : "Black";
  blackStatus.textContent = turn === "black" ? (gameMode.value === "stockfish" ? "Thinking" : "Your turn") : "Waiting";
  whiteStatus.textContent = turn === "white" ? "Your turn" : "Waiting";
  document.getElementById("resign-game").disabled = gameOver || promotionPending;
  document.getElementById("agree-draw").disabled = gameOver || promotionPending;
  document.getElementById("agree-draw").hidden = gameMode.value !== "local";

  if (manualResult) {
    turnLabel.textContent = manualResult.type === "draw" ? "Draw" : "Resigned";
    gameStatus.textContent = manualResult.winner
      ? `${manualResult.winner[0].toUpperCase()}${manualResult.winner.slice(1)} wins by resignation` : "Draw by agreement";
  } else if (gameOver) {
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
      item.textContent = moveDescription(snapshot);
      const blackMove = history[index + 1];
      if (blackMove) item.append(document.createTextNode(`  ${moveDescription(blackMove)}`));
      moveListElement.appendChild(item);
    }
  });
  moveListElement.scrollTop = moveListElement.scrollHeight;
}

function moveDescription(snapshot) {
  let notation = snapshot.notation || "";
  if (gamePreferences.showPieceIcons && snapshot.movedPiece) {
    const { type, color } = snapshot.movedPiece;
    notation = `${symbols[color][type]} ${type === "pawn" ? notation : notation.slice(1)}`;
  }
  if (!gamePreferences.showTimestamps || gameMode.value === "online") return notation;
  const seconds = Math.floor(snapshot.elapsedMs / 1000);
  return `${notation} (${Math.floor(seconds / 60)}m ${seconds % 60}s)`;
}

document.getElementById("undo").addEventListener("click", () => runAuthorized(undoMove));
document.getElementById("focus-exit").addEventListener("click", () => setFocusMode(false));
document.getElementById("resign-game").addEventListener("click", () => runAuthorized(resignGame));
document.getElementById("agree-draw").addEventListener("click", () => runAuthorized(agreeDraw));
gameMode.addEventListener("change", () => {
  if (onlineGame && ["waiting", "active"].includes(onlineGame.status)) {
    gameMode.value = "online";
    document.getElementById("online-message").textContent = "Finish or cancel your online game before changing modes.";
    return;
  }
  stopOnlineGame();
  if (gameMode.value === "view-only") viewBoard();
  else runAuthorized(resetGame);
});
retryEngine.addEventListener("click", () => runAuthorized(requestEngineMove));

resetGame();

function onlineCanMove() {
  return onlineGame?.status === "active" && onlineGame.color === turn && !onlineBusy;
}

function stopOnlineGame() {
  clearTimeout(onlineTimer);
  onlineTimer = null;
  onlineGeneration++;
  onlineGame = null;
  onlineBusy = false;
  gameMode.disabled = false;
  if (gameMode.value === "online") gameMode.value = "view-only";
  document.getElementById("online-share").hidden = true;
}

function renderOnlineControls() {
  const unfinished = onlineGame && ["waiting", "active"].includes(onlineGame.status);
  for (const id of ["online-invite", "online-match"]) document.getElementById(id).disabled = onlineBusy || unfinished;
  document.getElementById("online-refresh").disabled = onlineBusy;
  document.getElementById("online-cancel").hidden = onlineGame?.status !== "waiting";
  document.getElementById("online-cancel").disabled = onlineBusy;
  document.getElementById("online-share").hidden = !(onlineGame?.mode === "invite" && onlineGame.status === "waiting");
  if (onlineGame) {
    document.getElementById("online-link").value = `${location.origin}${location.pathname}#play&game=${onlineGame.id}`;
  }
  gameMode.disabled = Boolean(unfinished);
}

function renderOnlineStatus() {
  document.getElementById("undo").disabled = true;
  retryEngine.hidden = true;
  blackName.textContent = onlineGame.color === "black" ? "You (Black)" : "Opponent (Black)";
  document.getElementById("white-name").textContent = onlineGame.color === "white" ? "You (White)" : "Opponent (White)";
  blackStatus.textContent = onlineGame.status === "waiting" ? "Waiting" : turn === "black" ? "To move" : "Waiting";
  whiteStatus.textContent = turn === "white" ? "To move" : "Waiting";
  document.getElementById("resign-game").disabled = onlineGame.status !== "active" || onlineBusy;
  const draw = document.getElementById("agree-draw");
  draw.hidden = false;
  draw.disabled = onlineGame.status !== "active" || onlineBusy || onlineGame.drawOffer === onlineGame.color;
  draw.textContent = onlineGame.drawOffer && onlineGame.drawOffer !== onlineGame.color ? "Accept draw" : "Offer draw";
  if (onlineGame.status === "waiting") {
    turnLabel.textContent = "Waiting for an opponent";
    gameStatus.textContent = onlineGame.mode === "invite" ? "Share your invitation link." : "Finding a registered opponent...";
  } else if (onlineGame.status === "cancelled") {
    turnLabel.textContent = "Cancelled";
    gameStatus.textContent = "Start another online game when you are ready.";
  } else if (onlineGame.status === "finished") {
    turnLabel.textContent = onlineGame.result === "draw" ? "Draw" : `${onlineGame.result === "white" ? "White" : "Black"} wins`;
    gameStatus.textContent = "Online game finished.";
  } else {
    turnLabel.textContent = `${turn === "white" ? "White" : "Black"} to move`;
    gameStatus.textContent = onlineBusy ? "Sending your move..." : onlineCanMove() ? "Your turn." : "Your opponent's turn.";
    if (onlineGame.position.check) gameStatus.textContent += " King in check.";
    if (onlineGame.drawOffer) gameStatus.textContent += onlineGame.drawOffer === onlineGame.color
      ? " Draw offered." : " Your opponent offered a draw; accept or play a move to decline.";
  }
  renderOnlineControls();
}

function applyOnlineGame(game) {
  if (onlineGame?.id === game.id && game.revision <= onlineGame.revision) return;
  cancelPieceDrag();
  stopEngine();
  selected = null;
  legalMoves = [];
  promotionPending = false;
  pendingPromotionSnapshot = null;
  promotionDialog.hidden = true;
  const [placement, , rights, ep] = game.position.fen.split(" ");
  const types = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
  board = placement.split("/").map(rank => {
    const squares = [];
    for (const char of rank) {
      if (/\d/.test(char)) squares.push(...Array(Number(char)).fill(null));
      else squares.push({ type: types[char.toLowerCase()], color: char === char.toLowerCase() ? "black" : "white" });
    }
    return squares;
  });
  castlingRights = {
    whiteKing: rights.includes("K"), whiteQueen: rights.includes("Q"),
    blackKing: rights.includes("k"), blackQueen: rights.includes("q")
  };
  enPassant = ep === "-" ? null : { row: 8 - Number(ep[1]), col: files.indexOf(ep[0]) };
  turn = game.position.turn;
  history = game.moves.map((uci, index) => ({ uci, notation: game.position.notation[index] }));
  const last = game.moves.at(-1);
  lastMove = last ? {
    fromRow: 8 - Number(last[1]), fromCol: files.indexOf(last[0]),
    toRow: 8 - Number(last[3]), toCol: files.indexOf(last[2])
  } : null;
  manualResult = null;
  gameOver = !["waiting", "active"].includes(game.status);
  onlineGame = game;
  gameMode.value = "online";
  document.getElementById("online-message").textContent = game.status === "waiting"
    ? game.mode === "match" ? "Keep this tab open while we find an opponent." : "Waiting for your friend to join."
    : "Boards synchronize automatically every two seconds. Games are saved on the server.";
  render();
}

function reportOnlineError(error) {
  document.getElementById("online-message").textContent = error.message;
  if (error.status === 401) {
    setUser(null);
    document.getElementById("homepage-status").textContent = "Your session ended. Sign in to resume your online game.";
  }
}

function scheduleOnlinePoll() {
  clearTimeout(onlineTimer);
  if (!onlineGame || !["waiting", "active"].includes(onlineGame.status)) return;
  const generation = onlineGeneration;
  const id = onlineGame.id;
  onlineTimer = setTimeout(async () => {
    try {
      const { game } = await api(`/api/online/games/${id}`);
      if (generation !== onlineGeneration || onlineGame?.id !== id) return;
      applyOnlineGame(game);
    } catch (error) {
      if (generation !== onlineGeneration) return;
      reportOnlineError(error);
    }
    if (generation === onlineGeneration) scheduleOnlinePoll();
  }, 2000);
}

async function restoreOnlineGame() {
  const invite = new URLSearchParams(location.hash.slice(1)).get("game");
  if (onlineGame && (!invite || invite === onlineGame.id)) return;
  const generation = onlineGeneration;
  try {
    let { game } = await api("/api/online/current");
    if (generation !== onlineGeneration) return;
    if (invite && game && game.id !== invite) {
      applyOnlineGame(game);
      document.getElementById("online-message").textContent = "Finish or cancel your current online game before accepting another invitation.";
    } else {
      if (invite) ({ game } = await api(`/api/online/games/${encodeURIComponent(invite)}/join`, { method: "POST", body: "{}" }));
      if (generation !== onlineGeneration) return;
      if (game) applyOnlineGame(game);
      else renderOnlineControls();
    }
    scheduleOnlinePoll();
  } catch (error) {
    if (generation === onlineGeneration) reportOnlineError(error);
  }
}

async function createOnlineGame(mode) {
  if (onlineBusy) return;
  onlineBusy = true;
  renderOnlineControls();
  const generation = onlineGeneration;
  try {
    const { game } = await api("/api/online/games", { method: "POST", body: JSON.stringify({ mode }) });
    if (generation !== onlineGeneration) return;
    applyOnlineGame(game);
    window.history.replaceState(null, "", `${location.pathname}${location.search}#play&game=${game.id}`);
    scheduleOnlinePoll();
  } catch (error) {
    if (generation === onlineGeneration) reportOnlineError(error);
  } finally {
    if (generation === onlineGeneration) {
      onlineBusy = false;
      if (onlineGame) render();
      else renderOnlineControls();
    }
  }
}

async function performOnlineAction(action, uci) {
  if (!onlineGame || onlineBusy) return;
  onlineBusy = true;
  const generation = onlineGeneration;
  const id = onlineGame.id;
  const body = { action, revision: onlineGame.revision };
  if (uci) body.uci = uci;
  render();
  try {
    const { game } = await api(`/api/online/games/${id}/action`, { method: "POST", body: JSON.stringify(body) });
    if (generation !== onlineGeneration) return;
    applyOnlineGame(game);
    scheduleOnlinePoll();
  } catch (error) {
    if (generation !== onlineGeneration) return;
    if (error.status === 409) {
      try {
        const { game } = await api(`/api/online/games/${id}`);
        if (generation === onlineGeneration) applyOnlineGame(game);
      } catch (refreshError) {
        if (generation === onlineGeneration) reportOnlineError(refreshError);
        return;
      }
    }
    if (generation === onlineGeneration) reportOnlineError(error);
  } finally {
    if (generation === onlineGeneration) {
      onlineBusy = false;
      render();
    }
  }
}

function makeOnlineMove(fromRow, fromCol, move) {
  if (!onlineCanMove()) return;
  const piece = board[fromRow][fromCol];
  if (piece?.color !== onlineGame.color) return;
  const uci = `${squareName(fromRow, fromCol)}${squareName(move.row, move.col)}`;
  if (piece.type === "pawn" && (move.row === 0 || move.row === 7) && !move.promotion) {
    if (gamePreferences.autoQueen && !move.forcePromotionChoice) return performOnlineAction("move", `${uci}q`);
    promotionPending = true;
    const id = onlineGame.id;
    const revision = onlineGame.revision;
    showPromotion(piece.color, type => {
      if (!promotionPending || onlineGame?.id !== id || onlineGame.revision !== revision) return;
      promotionPending = false;
      performOnlineAction("move", `${uci}${promotionLetter(type)}`);
    });
    return;
  }
  return performOnlineAction("move", uci + (move.promotion ? promotionLetter(move.promotion) : ""));
}

document.getElementById("online-invite").addEventListener("click", () => createOnlineGame("invite"));
document.getElementById("online-match").addEventListener("click", () => createOnlineGame("match"));
document.getElementById("online-cancel").addEventListener("click", () => performOnlineAction("cancel"));
document.getElementById("online-refresh").addEventListener("click", async () => {
  if (!onlineGame) return restoreOnlineGame();
  const generation = onlineGeneration;
  try {
    const { game } = await api(`/api/online/games/${onlineGame.id}`);
    if (generation === onlineGeneration) {
      applyOnlineGame(game);
      document.getElementById("online-message").textContent = "Online game refreshed.";
    }
  } catch (error) {
    if (generation === onlineGeneration) reportOnlineError(error);
  }
});
document.getElementById("online-copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(document.getElementById("online-link").value);
    document.getElementById("online-message").textContent = "Invitation link copied.";
  } catch {
    document.getElementById("online-message").textContent = "Copy is unavailable. Select and copy the invitation link above.";
  }
});
