import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def empty_board(rows: int = 20, cols: int = 10):
    return [[0 for _ in range(cols)] for _ in range(rows)]


def test_analyze_empty_board():
    payload = {
        "board": empty_board(),
        "score": 0,
        "lines": 0,
        "current_piece": "T",
        "next_piece": "I",
        "bombs": [],
        "combo_count": 0,
        "score_boost_left": 0,
        "game_over": False,
    }
    res = client.post("/api/analyze", json=payload)
    assert res.status_code == 200

    data = res.json()
    assert data["max_height"] == 0
    assert data["holes"] == 0
    assert data["bumpiness"] == 0
    assert data["danger_level"] == "LOW"
    assert data["rank"] == "C"
    assert isinstance(data["advice"], str) and len(data["advice"]) > 0
    assert isinstance(data["best_move"], str) and len(data["best_move"]) > 0
    assert isinstance(data["review_comment"], str) and len(data["review_comment"]) > 0


def test_analyze_board_with_holes_and_high_stack():
    board = empty_board()
    # 最下行（row 19, col 4）を空きマスにし、その上（row 17, col 4）に蓋ブロックを置いて「穴」を作る
    for col in range(10):
        if col != 4:
            board[19][col] = "I"
            board[18][col] = "T"
            board[17][4] = "T"

    # 左端を高く積んで危険度を上げる
    for row in range(4, 18):
        board[row][0] = "L"

    payload = {
        "board": board,
        "score": 1800,
        "lines": 5,
        "current_piece": "O",
        "next_piece": "S",
        "bombs": [{"row": 17, "col": 5}],
        "combo_count": 2,
        "score_boost_left": 1,
        "game_over": False,
    }
    res = client.post("/api/analyze", json=payload)
    assert res.status_code == 200

    data = res.json()
    assert data["holes"] >= 1
    assert data["max_height"] >= 15
    assert data["danger_score"] > 0
    assert data["danger_level"] in {"MEDIUM", "HIGH"}
    assert data["rank"] == "A"


def test_analyze_game_over_and_s_rank():
    payload = {
        "board": empty_board(),
        "score": 3500,
        "lines": 12,
        "current_piece": None,
        "next_piece": "J",
        "bombs": [],
        "combo_count": 0,
        "score_boost_left": 0,
        "game_over": True,
    }
    res = client.post("/api/analyze", json=payload)
    assert res.status_code == 200

    data = res.json()
    assert data["rank"] == "S"
    assert "review_comment" in data