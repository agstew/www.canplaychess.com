export function getStockfishMove(chessInstance, skillLevel) {
  const fen = chessInstance.fen();
  const legalMoves = chessInstance.moves({ verbose: true });
  if (!legalMoves.length) return Promise.resolve(null);
  if (typeof Worker === 'undefined') {
    return Promise.reject(new Error('Stockfish requires a browser with Web Worker support.'));
  }

  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = new Worker('./vendor/stockfish-19-lite-single.js');
    } catch (error) {
      reject(new Error(`Unable to start Stockfish: ${error.message}`));
      return;
    }

    let finished = false;
    const timer = setTimeout(() => finish(new Error('Stockfish took too long to respond.')), 30000);
    function finish(error, move) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      worker.terminate();
      if (error) reject(error);
      else resolve(move);
    }
    worker.onerror = () => finish(new Error('Stockfish could not be loaded or stopped unexpectedly.'));
    worker.onmessage = ({ data }) => {
      if (typeof data !== 'string') return;
      if (data === 'uciok') {
        worker.postMessage(`setoption name Skill Level value ${Math.max(0, Math.min(20, skillLevel))}`);
        worker.postMessage('isready');
      } else if (data === 'readyok') {
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage('go movetime 1000');
      } else if (data.startsWith('bestmove ')) {
        const uci = data.split(/\s+/)[1] || '';
        const move = legalMoves.find((item) =>
          item.from === uci.slice(0, 2) &&
          item.to === uci.slice(2, 4) &&
          (!item.promotion || item.promotion === uci[4])
        );
        if (!move) finish(new Error('Stockfish returned an invalid move.'));
        else finish(null, move);
      }
    };
    worker.postMessage('uci');
  });
}
