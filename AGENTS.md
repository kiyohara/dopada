# DOPADA の開発

## 必須ルール　利用者本人と子供の情報を公開しない

- 代表、全チーフ、一時担当、自動処理のすべてに適用する。本人や子供の氏名・連絡先・個別の発言・家庭の事情・顔・声・プレイ記録・端末固有情報を公開しない。単独で特定できなくても、組み合わせで本人や家庭が分かる情報は除く。
- Issue・PR・コメント、添付、ブランチ名、コミットメッセージ、Git 履歴、資料、CI ログ・成果物、タグ、リリース、Pages を対象とする。`public/` の外も公開され得る。共有DB・バックアップ・会話やツール出力を貼り付けない。検索語にも私的な情報を入れない。
- **Git の author 情報は例外**。氏名・メールアドレスは通常の Git 設定を使い、同じ本人の committer 情報と署名設定も維持する。匿名化のための一時上書きや過去の履歴の変更は行わない。この例外は Git が記録する本人の識別情報に限る。コミットメッセージや Issue、PR 等への転記には適用しない。
- 公開用の説明は一般化した要件から書き起こし、再現には架空データを使う。公開前に担当者が差分、送信対象の全履歴、画像内の文字、ファイル名、メタデータ、ログを確認する。疑いが残るものは送らない。投稿や push の許可を受けてもこのルールは必ず守る。
- 共有DBにも個人情報を保存しない。課題は[課題管理の手順](docs/development/WORKFLOW.md)に従う。ローカル記録と公開を切り分ける。

## 独立QAの入口

開発体制の外で行う独立QAの担当と評価担当は、代表・開発チーフの役割を引き受けず、共有DBを読み書きしない。初見観察前は指定されたスキルと[共通仕様](docs/qa/report.md)だけを読む。必須の指示や自動読込で操作の答えを知った場合は初見としない。開発担当の運用は以下のとおり。

## 代表とチーフ

開発担当は[体制と参加の判断](docs/development/TEAM.md)、[開発原則](docs/development/POLICY.md)と[文書の更新先](docs/development/DOCUMENTATION.md)を参照する。

- **開始時**　[共有記録の手順](docs/development/COORDINATION.md)に従う。代表は [差分と全体要約](docs/development/HANDOVER.md) を `python3 scripts/coord.py delta` で読み、チーフは `python3 scripts/coord.py briefing` と `python3 scripts/coord.py inbox --role <担当>` を確認する。担当は `orchestrator` または [登録済みのチーフ](scripts/roles.py)。常設担当の変更は[チーフセッションの追加と削除](docs/development/CHIEFS.md)に従う。代表は [代表用一覧](docs/development/OVERVIEW.md)（`python3 scripts/status.py --overview`）で判断待ち・停滞・編集の重複を確認し、`audit` で会話の共有漏れも照合する。一時担当は共有DBを読み書きしない。
- **方針決定時・終了時**　直接の対話も含め、他担当や引継ぎに影響する決定・発見・障害・成果を `record`、未完の仕事を `task` に記録する。代表が差分の確認位置を保存するときは `checkpoint` を使う。読み取りだけの依頼では保存しない。要約に反映・対応後にのみ明示したIDを `ack` する。既存DBが見つからなければ移行の要否を確認し、勝手に初期化しない。
- **受信箱**　`record` と `task` では必要に応じて `--to 担当:分類` で FYI・ACK・ACTION・DECISION・BLOCKED を指定する。通常の課題更新は `task --team`、依頼の確認と受諾を同時に行うときは対象1件を明示して `respond --confirm-accept` を使う。通常の参考情報は `inbox --role <担当> --need FYI` で展開する。依頼は確認後も残る。受諾と結果は [共有記録の手順](docs/development/COORDINATION.md) に従って `respond` で記録する。
- [役割・依頼と報告](docs/development/ORCHESTRATION.md) に従う。代表は読み取りと調整に専念し、実装と検証は担当チーフが行う。`python3 scripts/status.py` で状況を確認できる。会話ID・端末内のパス・試用URLは公開しない。
- 一時担当に委譲する場合は[生成から終了までの手順](docs/development/REVIEW.md)を使う。チーフが `python3 scripts/review.py` で範囲を固定し、履歴を渡さず読み取り専用で依頼する。一時担当はチーフだけに報告し、利用者への連絡・再委譲・編集を行わない。

## 作業場所と統合

- 統合・デプロイ整備は元の作業フォルダの `main`、ゲームデザイン、パフォーマンス、グラフィックデザイン、サウンドデザインは各会話に割り当てた専用 worktree で進める。過去の会話の絶対パスは移行前のものがある。編集、テスト、配信プレビューは現在の worktree を起点にする。
- 作業を始めるときは `git rev-parse --show-toplevel`、`git status -sb`、`git worktree list` で担当・場所・ブランチを照合する。作業中の差分は保持し、コミット前に `git diff` と `git diff --cached` を確認する。
- worktree は会話ごとに継続利用し、ブランチは作業単位で切り替える。公開 Issue の作業は[領域ごとのブランチ規則](docs/development/WORKFLOW.md)に従い、`feature/123-unlock` のように公開番号と短い説明を使う。前の作業を統合したら、次のブランチは最新の統合先から作る。専用 worktree で `main` をチェックアウトする必要はない。
- 作業再開時や統合前は `git fetch origin` の上で `git log --oneline HEAD..main` と `git log --oneline HEAD..origin/main` を確認する。特に共通コード・開発ルールの変更を把握する。取り込みが必要な場合は手元の変更と履歴を確認してから進める。
- ブランチ、タグ、stash、remote 設定は各 worktree で共有する。他の会話が使用中のブランチや退避した変更を操作しない。
- [iPad プレビュー](docs/DEPLOYMENT.md#ipad-で複数の開発版を比べる) は `./ipad.command --list` で配信中の URL を確認して再利用する。統合版は 8791、ゲームデザインは 8792、パフォーマンスは 8793、グラフィックデザインは 8794、サウンドデザインは 8795。単独起動は担当先の `./ipad.command`、一括起動は `./ipad-all.command`。他の会話の配信を停止しない。
- `main` を統合先とする。公開は [タグによるリリース](docs/DEPLOYMENT.md) で行う。`main` の更新とリリースは別の操作。

## ファイル配置とテスト

- ゲーム本体は `public/` に置く。物理キーボードを接続した iPad の Safari を主対象とし、サブパスでの配信と `public/index.html` の直接起動を保つ。配信用の画像などは `public/assets/` へ置く。制作途中の素材・テスト・資料・ツールは公開ディレクトリの外に置く。
- 試聴用の音源と制作データは `public/` の外で扱う。利用者本人が別途試聴して採用を決めた音だけをゲームに組み込む。
- ガラスの手を変更するときは [Rust と JavaScript の一致テスト](hands/README.md) を参照する。`public/wasm/glass.wasm.js` は `hands/build.sh`、`public/vendor/three.min.js` は [vendor/pack.cjs](vendor/README.md) で生成する。
- 自動テストは `python3 scripts/pages.py`、`python3 tests/preview.py`、`python3 tests/development.py`、`python3 tests/coordination.py`、`node tests/hands.cjs`。WebGL の照合は `tests/hands.html` をブラウザで開く。
