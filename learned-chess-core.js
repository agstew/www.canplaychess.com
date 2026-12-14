(function (root, factory) {
  const core = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
  else root.CanPlayChessLearning = core;
})(globalThis, function () {
  const PIECES = 'pnbrqk';
  const FEATURE_COUNT = PIECES.length * 64;

  function createModel() {
    return { format: 'stockfish-imitation-v1', positions: 0, weights: Array(FEATURE_COUNT).fill(0) };
  }

  function validateModel(model) {
    if (!model || model.format !== 'stockfish-imitation-v1' ||
        !Number.isSafeInteger(model.positions) || model.positions < 0 ||
        !Array.isArray(model.weights) || model.weights.length !== FEATURE_COUNT ||
        !model.weights.every(Number.isFinite)) {
      throw new Error('Invalid learned chess model.');
    }
    return model;
  }

  function features(chess, perspective) {
    const result = Array(FEATURE_COUNT).fill(0);
    const board = chess.board();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const piece = board[row][col];
        if (!piece) continue;
        const orientedRow = perspective === 'w' ? row : 7 - row;
        const index = PIECES.indexOf(piece.type) * 64 + orientedRow * 8 + col;
        result[index] += piece.color === perspective ? 1 : -1;
      }
    }
    return result;
  }

  function moveFeatures(chess, move, perspective) {
    chess.move(move);
    try {
      return features(chess, perspective);
    } finally {
      chess.undo();
    }
  }

  function dot(weights, values) {
    let score = 0;
    for (let i = 0; i < FEATURE_COUNT; i++) score += weights[i] * values[i];
    return score;
  }

  function chooseMove(chess, model) {
    validateModel(model);
    const color = chess.turn();
    let best = null;
    let bestScore = -Infinity;
    for (const move of chess.moves({ verbose: true })) {
      chess.move(move);
      let score;
      try {
        score = chess.isCheckmate() ? Infinity : chess.isDraw() ? 0 : dot(model.weights, features(chess, color));
      } finally {
        chess.undo();
      }
      if (best === null || score > bestScore) {
        best = move;
        bestScore = score;
      }
    }
    return best;
  }

  function trainExample(model, chess, teacherMove, learningRate = 0.02) {
    const moves = chess.moves({ verbose: true });
    const teacher = moves.find((move) =>
      move.from === teacherMove.from && move.to === teacherMove.to &&
      (move.promotion || '') === (teacherMove.promotion || '')
    );
    if (!teacher) throw new Error('Stockfish returned an illegal training move.');
    const perspective = chess.turn();
    const preferred = moveFeatures(chess, teacher, perspective);
    for (const move of moves) {
      if (move.from === teacher.from && move.to === teacher.to && move.promotion === teacher.promotion) continue;
      const alternative = moveFeatures(chess, move, perspective);
      let margin = 0;
      for (let i = 0; i < FEATURE_COUNT; i++) margin += model.weights[i] * (preferred[i] - alternative[i]);
      const adjustment = learningRate / (1 + Math.exp(Math.max(-30, Math.min(30, margin))));
      for (let i = 0; i < FEATURE_COUNT; i++) {
        model.weights[i] += adjustment * (preferred[i] - alternative[i]);
      }
    }
  }

  return { createModel, validateModel, chooseMove, trainExample };
});
