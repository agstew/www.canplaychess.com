const PIECE_NAMES = {
  p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king'
};

const PIECE_TIPS = {
  p: 'Pawns move forward and capture diagonally.',
  n: 'Knights move in an L shape and can jump over pieces.',
  b: 'Bishops move diagonally.',
  r: 'Rooks move along ranks and files.',
  q: 'Queens move along ranks, files, and diagonals.',
  k: 'Kings normally move one square in any direction.'
};

export function explainLearningMove(chess, move) {
  const side = move.color === 'w' ? 'White' : 'Black';
  const details = [`${side}'s ${PIECE_NAMES[move.piece]} moves from ${move.from} to ${move.to}.`];
  if (move.san.startsWith('O-O-O')) details.push('This is queenside castling; the rook moves too.');
  else if (move.san.startsWith('O-O')) details.push('This is kingside castling; the rook moves too.');
  if (move.captured) {
    details.push(`It captures a ${PIECE_NAMES[move.captured]}${move.flags.includes('e') ? ' en passant' : ''}.`);
  }
  if (move.promotion) details.push(`The pawn promotes to a ${PIECE_NAMES[move.promotion]}.`);
  if (['d4', 'e4', 'd5', 'e5'].includes(move.to)) details.push('It lands on a central square.');
  if (chess.isCheckmate()) details.push('This is checkmate: the game is over.');
  else if (chess.inCheck()) details.push('This is check: the opposing king must be protected.');
  details.push(PIECE_TIPS[move.piece]);
  return details.join(' ');
}
