# 画像アセットの置き場所と命名規約

Vite の `public/` 配下に置き、Phaser / React からは必ず `import.meta.env.BASE_URL` を前置して読み込む（GitHub Pages のサブパス配信 `/genju-tgc-web/` 対応）。

## フォルダと命名（カードID方式・WebP最適化）

### `public/cards/` — カードイラスト
- 通常表示用（長辺最大 512px / WebP）: `public/cards/<CARD_ID>.webp`
  - 幻獣: `GENJU-001.webp` 〜 `GENJU-011.webp`
  - 魔術: `SPELL-001.webp` 〜 `SPELL-010.webp`
- 拡大詳細用（長辺最大 960px / WebP）: `public/cards/full/<CARD_ID>.webp`
- 絵に**文字（名前・コスト・数値）を焼き込まない**。枠・テキストは UI 側で描画する。

### `public/generals/` — 盤外の将軍ポートレート（最大 512×512 / WebP）
| ファイル名 | 用途 |
|---|---|
| `player-commander.webp` | 自軍将軍ポートレート |
| `enemy-commander.webp` | 敵軍将軍ポートレート |

### `public/bg/` — 戦場背景（16:9 横長・最大 1600×900 / WebP）
| ファイル名 | 用途 |
|---|---|
| `battlefield.webp` | 対戦盤の背景（Guild Archive 卓上風） |
