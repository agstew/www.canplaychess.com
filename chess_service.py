"""Validate a sequence of UCI chess moves and describe the resulting position."""

import json
import re
import sys

import chess


def describe_position(payload):
    moves = payload.get("moves") if isinstance(payload, dict) else None
    if not isinstance(moves, list) or len(moves) > 512:
        raise ValueError("Moves must be an array of at most 512 UCI moves.")
    board = chess.Board()
    notation = []
    for index, value in enumerate(moves):
        if not isinstance(value, str) or not re.fullmatch(r"[a-h][1-8][a-h][1-8][qrbn]?", value):
            raise ValueError(f"Invalid UCI move at position {index + 1}.")
        try:
            move = chess.Move.from_uci(value)
            if move not in board.legal_moves:
                raise ValueError("Illegal move.")
            notation.append(board.san(move))
            board.push(move)
        except ValueError as exc:
            raise ValueError(f"Illegal move at position {index + 1}.") from exc
    outcome = board.outcome()
    return {
        "fen": board.fen(),
        "turn": "white" if board.turn == chess.WHITE else "black",
        "check": board.is_check(),
        "status": outcome.termination.name.lower() if outcome else "in_progress",
        "legalMoves": board.legal_moves.count(),
        "notation": notation,
    }


def main():
    try:
        payload = json.load(sys.stdin)
        print(json.dumps(describe_position(payload)))
    except (ValueError, json.JSONDecodeError) as exc:
        print(json.dumps({"error": str(exc)}))
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
