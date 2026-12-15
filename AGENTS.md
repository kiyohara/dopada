# DOPADA の開発

- 機能追加、性能実験、デプロイ整備の会話は同じ作業フォルダを共有している。着手時とコミット前に `git status` と差分を確認し、他の作業の変更を保持する。ブランチの切り替えは全員に影響する。
- `main` を統合先とし、必要に応じて作業ブランチを使う。公開は [タグによるリリース](docs/DEPLOYMENT.md) で行う。`main` の更新とリリースは別の操作。
- ゲーム本体は `public/` に置く。物理キーボードを接続した iPad の Safari を主対象とし、サブパスでの配信と `public/index.html` の直接起動を保つ。テスト・資料・ツールは公開ディレクトリの外に置く。
- ガラスの手を変更するときは [Rust と JavaScript の一致テスト](hands/README.md) を参照する。`public/wasm/glass.wasm.js` は `hands/build.sh`、`public/vendor/three.min.js` は [vendor/pack.cjs](vendor/README.md) で生成する。
- 自動テストは `python3 scripts/pages.py`、`python3 tests/preview.py`、`node tests/hands.cjs`。WebGL の照合は `tests/hands.html` をブラウザで開く。
