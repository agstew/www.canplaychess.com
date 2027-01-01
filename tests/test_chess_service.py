import json
import subprocess
import sys
import unittest
from pathlib import Path

from chess_service import describe_position


class ChessServiceTests(unittest.TestCase):
    def test_opening_position(self):
        result = describe_position({"moves": ["e2e4", "e7e5", "g1f3"]})
        self.assertEqual(result["notation"], ["e4", "e5", "Nf3"])
        self.assertEqual(result["turn"], "black")
        self.assertEqual(result["status"], "in_progress")

    def test_checkmate(self):
        result = describe_position({"moves": ["f2f3", "e7e5", "g2g4", "d8h4"]})
        self.assertEqual(result["status"], "checkmate")
        self.assertTrue(result["check"])
        self.assertEqual(result["legalMoves"], 0)

    def test_illegal_and_invalid_moves(self):
        for moves in (["e2e5"], ["bad"], ["e2e4"] * 513):
            with self.subTest(moves=moves[:1]), self.assertRaises(ValueError):
                describe_position({"moves": moves})

    def test_command_protocol_reports_invalid_moves(self):
        result = subprocess.run(
            [sys.executable, str(Path(__file__).resolve().parents[1] / "chess_service.py")],
            input='{"moves":["e2e5"]}',
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("Illegal move", json.loads(result.stdout)["error"])


if __name__ == "__main__":
    unittest.main()
