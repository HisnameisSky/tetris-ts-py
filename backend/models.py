from pydantic import BaseModel

class AnalyzeRequest(BaseModel):
    board: list[list[int | str]]
    score: int = 0
    lines: int = 0
    current_piece: str | None = None
    next_piece: str | None = None
    bombs: list[dict[str, int | str]] = []
    combo_count: int = 0
    score_boost_left: int = 0
    game_over: bool = False

