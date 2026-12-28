

SHAPES: dict[str, list[list[int]]] = {
    "I": [
        [0, 0, 0, 0],
        [1, 1, 1, 1],
        [0, 0, 0, 0],
        [0, 0, 0, 0],
    ],
    "O": [
        [1, 1],
        [1, 1],
    ],
    "T": [
        [0, 1, 0],
        [1, 1, 1],
        [0, 0, 0],
    ],
    "S": [
        [0, 1, 1],
        [1, 1, 0],
        [0, 0, 0],
    ],
    "Z": [
        [1, 1, 0],
        [0, 1, 1],
        [0, 0, 0],
    ],
    "J": [
        [1, 0, 0],
        [1, 1, 1],
        [0, 0, 0],
    ],
    "L": [
        [0, 0, 1],
        [1, 1, 1],
        [0, 0, 0],
    ],
}

def rotate_cw(matrix: list[list[int]]) -> list[list[int]]:
    size = len(matrix)
    return [
        [matrix[size - 1 - col][row] for col in range(size)]
        for row in range(size)
    ]


def get_rotations(piece_type: str | None) -> list[list[list[int]]]:
    base = SHAPES.get(piece_type or "")
    if not base:
        return []
    rotations: list[list[list[int]]] = []
    cur = base
    for _ in range(4):
        if cur not in rotations:
            rotations.append(cur)
        cur = rotate_cw(cur)
    return rotations




def is_valid(board: list[list[int | str]], shape: list[list[int]], px: int, py: int) -> bool:
    rows = len(board)
    cols = len(board[0]) if rows > 0 else 10
    for r, row in enumerate(shape):
        for c, val in enumerate(row):
            if val == 0:
                continue
            tx = px + c
            ty = py + r
            if tx < 0 or tx >= cols or ty >= rows:
                return False
            if ty < 0:
                continue
            if board[ty][tx] != 0:
                return False
    return True


def simulate_drop(
    board: list[list[int | str]],
    shape: list[list[int]],
    px: int,
    piece_type: str,
) -> tuple[list[list[int | str]], int] | None:
    if not is_valid(board, shape, px, -1):
        return None
    py = -1
    while is_valid(board, shape, px, py + 1):
        py += 1

    rows = len(board)
    cols = len(board[0]) if rows > 0 else 10
    merged = [list(row) for row in board]
    for r, row in enumerate(shape):
        for c, val in enumerate(row):
            if val == 0:
                continue
            tx = px + c
            ty = py + r
            if 0 <= ty < rows and 0 <= tx < cols:
                merged[ty][tx] = piece_type

    remaining = [row for row in merged if any(cell == 0 for cell in row)]
    cleared = rows - len(remaining)
    empty_rows: list[list[int | str]] = [[0] * cols for _ in range(cleared)]
    next_board = empty_rows + remaining
    return next_board, cleared


def eval_board_metrics(board: list[list[int | str]]) -> tuple[int, int, int, list[int]]:
    rows = len(board)
    cols = len(board[0]) if rows > 0 else 10
    heights = [0] * cols
    holes = 0

    for c in range(cols):
        block_found = False
        for r in range(rows):
            if board[r][c] != 0:
                if not block_found:
                    heights[c] = rows - r
                    block_found = True
            elif block_found:
                holes += 1

    max_height = max(heights) if heights else 0
    bumpiness = sum(abs(heights[c] - heights[c + 1]) for c in range(cols - 1))
    return max_height, holes, bumpiness, heights


def find_best_move(
    board: list[list[int | str]],
    current_piece: str | None,
    next_piece: str | None,
) -> str:
    rotations = get_rotations(current_piece)
    if not rotations or not current_piece:
        return "ミノ情報待ち：盤面の高低差を抑えて積みましょう"

    _, cur_holes, _, _ = eval_board_metrics(board)
    cols = len(board[0]) if board else 10
    next_rotations = get_rotations(next_piece)

    best_score = -10**9
    best_summary = ""

    for rot_idx, shape in enumerate(rotations):
        for x in range(-2, cols + 2):
            sim = simulate_drop(board, shape, x, current_piece)
            if sim is None:
                continue
            after_board, cleared = sim
            max_h, holes, bump, _ = eval_board_metrics(after_board)

            # ネクスト1stを1手置いたときの最良盤面も少し加味
            best_after_next = -10**9
            if next_rotations and next_piece:
                for n_shape in next_rotations:
                    for nx in range(-2, cols + 2):
                        n_sim = simulate_drop(after_board, n_shape, nx, next_piece)
                        if n_sim is None:
                            continue
                        n_board, n_cleared = n_sim
                        nh, nholes, nbump, _ = eval_board_metrics(n_board)
                        n_val = (
                            n_cleared * 180
                            - nh * 6.0
                            - nholes * 24.0
                            - nbump * 4.5
                        )
                        if n_val > best_after_next:
                            best_after_next = n_val
            else:
                best_after_next = 0

            move_score = (
                cleared * 220
                - max_h * 7.5
                - holes * 28.0
                - bump * 5.0
                + best_after_next * 0.35
            )

            if move_score > best_score:
                best_score = move_score
                col_display = max(1, min(cols, x + 2))
                rot_text = "初期向き" if rot_idx == 0 else f"右回転{rot_idx}回"
                hole_diff = cur_holes - holes
                reasons: list[str] = []
                if cleared >= 4:
                    reasons.append("4列TETRIS消去！")
                elif cleared > 0:
                    reasons.append(f"{cleared}列消去")
                if hole_diff > 0:
                    reasons.append(f"穴が{hole_diff}個減")
                elif holes > cur_holes:
                    reasons.append("穴が増える点に注意")
                if not reasons:
                    reasons.append("段差と高さを抑えられる配置")

                best_summary = (
                    f"{col_display}列目付近（{rot_text}）がおすすめ！"
                    f"（{'・'.join(reasons)}）"
                )

    return best_summary or "中央付近に低く組んで様子を見るのがおすすめです"


def generate_post_run_comment(score: int, lines: int, max_height: int, holes: int, bumpiness: int) -> str:
    if score >= 3000 and holes <= 2:
        return "見事なコントロール！穴を最小限に抑えつつ高スコアを叩き出しました"
    if holes >= 5:
        return f"穴が {holes} 個たまったのが惜しい！蓋をせず縦のスペースを空けるとさらに伸びます"
    if bumpiness >= 18:
        return "凹凸（段差）が大きめで苦しい展開に。平らに均しながら組むと安定します"
    if max_height >= 16 and lines >= 5:
        return "終盤まで粘り強くラインを消せました！次のミノの置き場所を少し早めに決めると◎"
    return f"{lines} ライン消去おつかれさま！まずは穴を作らず低い位置で揃える意識がおすすめです"

