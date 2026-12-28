from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from models import AnalyzeRequest
from analyzer import eval_board_metrics, find_best_move, generate_post_run_comment
from advice import build_bomb_advice, build_combo_boost_advice
try:
    from models import AnalyzeRequest
    from analyzer import eval_board_metrics, find_best_move, generate_post_run_comment
    from advice import build_bomb_advice, build_combo_boost_advice
except ImportError:
    from .models import AnalyzeRequest
    from .analyzer import eval_board_metrics, find_best_move, generate_post_run_comment
    from .advice import build_bomb_advice, build_combo_boost_advice
from models import AnalyzeRequest

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.post("/api/analyze")
def analyze_board(req: AnalyzeRequest):
    board = req.board
    max_height, holes, bumpiness, heights = eval_board_metrics(board)

    raw_danger = max_height * 3.5 + holes * 7.0 + bumpiness * 1.5
    danger_score = min(100, int(round(raw_danger)))

    if danger_score >= 70 or max_height >= 15:
        level = "HIGH"
        advice = "危険度・高！上まで迫っているのでライン消去を最優先に"
    elif danger_score >= 35 or holes >= 3:
        level = "MEDIUM"
        if holes >= 3:
            advice = f"穴が {holes} 個あります。蓋を広げすぎないよう注意！"
        else:
            advice = "段差が大きめです。低い列を埋めて平らにしよう"
    else:
        level = "LOW"
        advice = "安定した盤面です。テトリス（4列消し）を狙える状態！"

    if req.score >= 3000:
        rank = "S"
    elif req.score >= 1500:
        rank = "A"
    elif req.score >= 600:
        rank = "B"
    else:
        rank = "C"

    best_move = find_best_move(board, req.current_piece, req.next_piece)
    bomb_advice = build_bomb_advice(board, req.bombs, heights)
    review_comment = generate_post_run_comment(
        req.score, req.lines, max_height, holes, bumpiness
    )
    combo_advice = build_combo_boost_advice(
        req.combo_count, req.score_boost_left, holes, len(req.bombs)
    )

    return {
        "danger_score": danger_score,
        "danger_level": level,
        "max_height": max_height,
        "holes": holes,
        "bumpiness": bumpiness,
        "advice": advice,
        "bomb_advice": bomb_advice,
        "combo_advice": combo_advice,
        "best_move": best_move,
        "review_comment": review_comment,
        "rank": rank,
    }