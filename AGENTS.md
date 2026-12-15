# DOPADA の開発

## 代表とチーフ

- **開始時**　[共有記録の手順](docs/development/COORDINATION.md)に従う。代表とチーフは `python3 scripts/coord.py briefing` と `python3 scripts/coord.py inbox --role <担当>` を確認する。担当は `orchestrator` または [登録済みのチーフ](scripts/roles.py)。常設担当の変更は[チーフセッションの追加と削除](docs/development/CHIEFS.md)に従う。代表は `audit` で共有漏れも確認する。一時担当は共有DBを読み書きしない。
- **方針決定時・終了時**　直接の対話も含め、他担当や引継ぎに影響する決定・発見・障害・成果を `record`、未完の仕事を `task` に記録する。要約に反映・対応後にのみ明示したIDを `ack` する。既存DBが見つからなければ移行の要否を確認し、勝手に初期化しない。
- [役割・依頼と報告](docs/development/ORCHESTRATION.md) に従う。代表は読み取りと調整に専念し、実装と検証は担当チーフが行う。`python3 scripts/status.py` で状況を確認できる。会話ID・端末内のパス・試用URLは公開しない。
- 一時担当に委譲する場合は[生成から終了までの手順](docs/development/REVIEW.md)を使う。チーフが `python3 scripts/review.py` で範囲を固定し、履歴を渡さず読み取り専用で依頼する。一時担当はチーフだけに報告し、利用者への連絡・再委譲・編集を行わない。

## 作業場所と統合

- 統合・デプロイ整備は元の作業フォルダの `main`、ゲームデザイン、パフォーマンス、グラフィックデザインは各会話に割り当てた専用 worktree で進める。過去の会話の絶対パスは移行前のものがある。編集、テスト、配信プレビューは現在の worktree を起点にする。
- 作業を始めるときは `git rev-parse --show-toplevel`、`git status -sb`、`git worktree list` で担当・場所・ブランチを照合する。作業中の差分は保持し、コミット前に `git diff` と `git diff --cached` を確認する。
- worktree は会話ごとに継続利用し、ブランチは作業単位で切り替える。機能は `feature/*`、性能実験は `perf/*`、グラフィックデザインは `design/*` を目安にする。前の作業を統合したら、次のブランチは最新の統合先から作る。専用 worktree で `main` をチェックアウトする必要はない。
- 作業再開時や統合前は `git fetch origin` の上で `git log --oneline HEAD..main` と `git log --oneline HEAD..origin/main` を確認する。特に共通コード・開発ルールの変更を把握する。取り込みが必要な場合は手元の変更と履歴を確認してから進める。
- ブランチ、タグ、stash、remote 設定は各 worktree で共有する。他の会話が使用中のブランチや退避した変更を操作しない。
- [iPad プレビュー](docs/DEPLOYMENT.md#ipad-で複数の開発版を比べる) は `./ipad.command --list` で配信中の URL を確認して再利用する。統合版は 8791、ゲームデザインは 8792、パフォーマンスは 8793、グラフィックデザインは 8794。単独起動は担当先の `./ipad.command`、一括起動は `./ipad-all.command`。他の会話の配信を停止しない。
- `main` を統合先とする。公開は [タグによるリリース](docs/DEPLOYMENT.md) で行う。`main` の更新とリリースは別の操作。

## ファイル配置とテスト

- ゲーム本体は `public/` に置く。物理キーボードを接続した iPad の Safari を主対象とし、サブパスでの配信と `public/index.html` の直接起動を保つ。配信用の画像などは `public/assets/` へ置く。制作途中の素材・テスト・資料・ツールは公開ディレクトリの外に置く。
- ガラスの手を変更するときは [Rust と JavaScript の一致テスト](hands/README.md) を参照する。`public/wasm/glass.wasm.js` は `hands/build.sh`、`public/vendor/three.min.js` は [vendor/pack.cjs](vendor/README.md) で生成する。
- 自動テストは `python3 scripts/pages.py`、`python3 tests/preview.py`、`python3 tests/development.py`、`python3 tests/coordination.py`、`node tests/hands.cjs`。WebGL の照合は `tests/hands.html` をブラウザで開く。
