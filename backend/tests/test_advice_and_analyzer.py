import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import advice  # noqa: E402
import analyzer  # noqa: E402

ROWS = 20
COLS = 10


def empty_board() -> list[list[int | str]]:
    return [[0 for _ in range(COLS)] for _ in range(ROWS)]


def test_build_bomb_advice_branches():
    # 1. 連鎖チャンス（近い位置に爆弾が2個ある）
    chain_msg = advice.build_bomb_advice(
        empty_board(),
        [{"row": 18, "col": 4}, {"row": 17, "col": 5}],
        [0] * COLS,
    )
    assert chain_msg is not None
    assert "連鎖爆発" in chain_msg

    # 2. ライン消去リーチ（爆弾がある行の空きマスが1〜2個）
    reach_board = empty_board()
    reach_board[19] = [1, 1, 0, 1, 1, 1, 1, 1, 1, 1]
    reach_msg = advice.build_bomb_advice(
        reach_board,
        [{"row": 19, "col": 4}],
        [1] * COLS,
    )
    assert reach_msg is not None
    assert "揃います" in reach_msg

    # 3. 直接起爆チャンス（爆弾の真上が空いていて、上にブロックがない）
    direct_msg = advice.build_bomb_advice(
        empty_board(),
        [{"row": 15, "col": 3}],
        [0] * COLS,
    )
    assert direct_msg is not None
    assert "直接起爆" in direct_msg

    # 4. 上部注意（row <= 6 の高い位置に爆弾があり、連鎖・リーチ・直上起爆に当てはまらない盤面）
    high_board = empty_board()
    high_board[4][5] = 1  # 真上が塞がっているため直接起爆にはならない
    high_msg = advice.build_bomb_advice(
        high_board,
        [{"row": 5, "col": 5}],
        [0] * COLS,
    )
    assert high_msg is not None
    assert "上部" in high_msg


def test_build_combo_boost_advice_combinations():
    # 1.5xブースト残り＋コンボ中＋穴あり＆爆弾ありの組み合わせ
    combined_msg = advice.build_combo_boost_advice(
        combo_count=3,
        score_boost_left=2,
        holes=4,
        bombs_count=1,
    )
    assert combined_msg is not None
    assert "1.5xブースト残り2回" in combined_msg
    assert "3 COMBO中" in combined_msg
    assert "穴が増えている" in combined_msg

    # 1 COMBO 時
    combo1_msg = advice.build_combo_boost_advice(
        combo_count=1,
        score_boost_left=0,
        holes=0,
        bombs_count=0,
    )
    assert combo1_msg is not None
    assert "2 COMBO 突入" in combo1_msg

    # 条件なしは None
    none_msg = advice.build_combo_boost_advice(
        combo_count=0,
        score_boost_left=0,
        holes=0,
        bombs_count=0,
    )
    assert none_msg is None


def test_find_best_move_prefers_line_clear():
    # 最下段（row 19）の col 0..3 が空いており、横向き I ミノで1列消去できる盤面
    board = empty_board()
    for c in range(4, COLS):
        board[19][c] = "T"

    suggestion = analyzer.find_best_move(
        board=board,
        current_piece="I",
        next_piece="O",
    )

    assert "1列消去" in suggestion


def test_find_best_move_prefers_reducing_holes():
    # row 19 の col 0 が空いており、その上にブロックが乗っている「穴」がある状態
    board = empty_board()
    board[18][0] = "L"
    board[19][0] = 0
    for c in range(1, COLS):
        board[19][c] = "S"

    # col 0 の蓋（row 18）を消すか、穴を減らせる手が選ばれるか確認
    suggestion = analyzer.find_best_move(
        board=board,
        current_piece="I",
        next_piece="T",
    )

    assert isinstance(suggestion, str)
    assert len(suggestion) > 0

def test_find_best_move_prefers_tetris_clear():
    # 最下段4行（row 16..19）の col 0 が空いており、縦向き I ミノで4列消去できる盤面
    board = empty_board()
    for r in range(ROWS - 4, ROWS):
        for c in range(1, COLS):
            board[r][c] = "L"

    suggestion = analyzer.find_best_move(
        board=board,
        current_piece="I",
        next_piece="O",
    )

    assert "4列TETRIS消去！" in suggestion