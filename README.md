# tetris-ts-py

TypeScript / React / Vite フロントエンドと Python / FastAPI 盤面アナライザを組み合わせたブラウザテトリスです。  
解析APIを無効化したローカルモード（オフラインフォールバック）にも対応しており、Cloudflare Pages での単体公開が可能です。

アクセスリンク： [https://tetris-tspy.pages.dev/](https://tetris-tspy.pages.dev/)

## 主な機能

- **ゲームモード**: エンドレス / 40L スプリント / 2分 タイムアタック
- **ギミック・演出**: 爆弾連鎖（3×3起爆・重力落下・1.5xスコアブースト）、T-Spin 判定、B2B / COMBO、Dark / Retro LCD テーマ、効果音
- **操作カスタマイズ**: DAS/ARR プリセット・カスタム設定、左回転（CCW）キー切替、横端ダッシュ（`Z + ←/→`）、ムーブガイド表示
- **解析パネル（ANALYZER）**: FastAPI 連携による危険度・アドバイス・ベストムーブ表示（未接続時や無効化時はローカルプレイ継続）
- **履歴管理**: ベストスコア・直近ラン履歴・ガイド表示設定を `localStorage` に保存

## 操作方法

| キー | 操作 |
| --- | --- |
| `←` / `→` | 左右移動 |
| `Z` + `←` / `→` | 横端ダッシュ |
| `↑` / `X` | 右回転（CW） |
| `Ctrl` / `Y`（設定で変更可） | 左回転（CCW） |
| `↓` | ソフトドロップ（+1） |
| `Space` | ハードドロップ |
| `C` / `Shift` | ホールド |
| `P` | 一時停止 / 再開 |

## 開発・テスト

### フロントエンド（Vite / Vitest）

```bash
npm install
npx vitest run
npm run build
```

### バックエンド（FastAPI / pytest）

```bash
.venv/bin/pytest -c backend/pyproject.toml
```

## 環境変数
```
変数名,用途,例
VITE_ANALYZER_API_URL,解析APIのエンドポイント（未設定時は http://localhost:8000/api/analyze）,https://your-api.example.com/api/analyze
VITE_DISABLE_ANALYZER,true で解析API通信を完全停止（静的公開向け）,true
```

## Cloudflare Pages 配備（フロント単体・オフラインモード）
```
ビルドコマンド: VITE_DISABLE_ANALYZER=true npm run build

出力ディレクトリ: dist

環境変数: VITE_DISABLE_ANALYZER=true
```

