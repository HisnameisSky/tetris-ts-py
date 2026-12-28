
def build_bomb_advice(
    board: list[list[int | str]],
    bombs: list[dict[str, int | str]],
    heights: list[int],
) -> str | None:
    if not bombs:
        return None

    rows = len(board)
    cols = len(board[0]) if rows > 0 else 10
    valid_bombs = [
        (int(b["row"]), int(b["col"]))
        for b in bombs
        if 0 <= int(b.get("row", -1)) < rows and 0 <= int(b.get("col", -1)) < cols
    ]
    if not valid_bombs:
        return None

    # 1. 連鎖チャンス（3x3範囲が重なる位置に爆弾が2個以上あるか）
    for i in range(len(valid_bombs)):
        r1, c1 = valid_bombs[i]
        for j in range(i + 1, len(valid_bombs)):
            r2, c2 = valid_bombs[j]
            if abs(r1 - r2) <= 2 and abs(c1 - c2) <= 2:
                return (
                    f"💣 {c1 + 1}列目・{c2 + 1}列目の爆弾が近接中！片方を起爆すると連鎖爆発を狙えます"
                )

    # 2. ライン消去リーチ（爆弾がある行の空きマスが残り1〜2マス）
    for r, c in valid_bombs:
        empty_cols = [col for col in range(cols) if board[r][col] == 0]
        if 1 <= len(empty_cols) <= 2:
            target_cols = "・".join(str(col + 1) for col in empty_cols)
            return (
                f"💣 {r + 1}段目の爆弾ラインがあと{len(empty_cols)}マス（{target_cols}列目）で揃います！"
            )

    # 3. 直接起爆チャンス（爆弾の真上が空いていて、上から落とせる状態）
    for r, c in valid_bombs:
        above_r = r - 1
        if above_r >= 0 and board[above_r][c] == 0:
            # この列で爆弾の真上より上にブロックがないか確認
            has_block_above = any(board[rr][c] != 0 for rr in range(above_r))
            if not has_block_above:
                return (
                    f"💣 {c + 1}列目の爆弾の真上が空いています！ブロックを落とすと直接起爆できます"
                )

    # 4. 盤面リスク（高い位置にある爆弾への注意）
    high_bombs = [(r, c) for r, c in valid_bombs if r <= 6]
    if high_bombs:
        r, c = high_bombs[0]
        return f"💣 上部（{r + 1}段目・{c + 1}列目）に爆弾あり。誤爆や積み上がりすぎに注意！"

    r, c = valid_bombs[0]
    return f"💣 {c + 1}列目付近に爆弾あり。ライン消去や直上着地で3×3一掃を狙いましょう"



def build_combo_boost_advice(
        
    combo_count: int,
    score_boost_left: int,
    holes: int,
    bombs_count: int,
) -> str | None:
    messages: list[str] = []

    if score_boost_left > 0:
        messages.append(
            f"1.5xブースト残り{score_boost_left}回！ここで複数ライン消去や爆弾連鎖を決めると一気に稼げます"
        )

    if combo_count >= 2:
        messages.append(
            f"現在 {combo_count} COMBO中！途切れさせないよう、1列でも確実に消せる置き方を優先しましょう"
        )
    elif combo_count == 1:
        messages.append(
            "あと1ライン消すと 2 COMBO 突入！テンポよくラインを繋いでいきましょう"
        )

    if bombs_count > 0 and holes >= 3:
        messages.append(
            "穴が増えているので、十字や下段削り系の爆弾をうまく絡めて蓋を壊すのもアリです"
        )

    return " / ".join(messages) if messages else None