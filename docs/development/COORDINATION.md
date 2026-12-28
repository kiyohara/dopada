# チーフ間の共有と Mac の引っ越し

[役割と委譲](ORCHESTRATION.md) ／ [今後の検討事項](BACKLOG.md)

代表が動いていない間の直接相談も、次の作業開始時に引き継げるようにする。全 worktree が同じ Mac の `~/.local/share/dopada/coordination.sqlite3` に接続する。必要なのは Python 3.9 以降（macOS / Linux）。ゲーム本体と GitHub Pages からは参照しない。

## 旧版の共有DBを更新する場合

schema 7 は[代表の差分確認位置](HANDOVER.md)を checkpoint に保存する。schema 1〜6 から直接移行できる。初回の確認位置は未登録とし、既存の要約や受信箱を維持する。schema 6 は課題の更新ごとに[編集予定と組み込み担当](OVERVIEW.md)を plans と edits に保存する。schema 5 の宛先ごとの分類・受諾・結果は再分類せず引き継ぐ。schema 4 の [独立レビュー](REVIEW.md) の履歴を含め、移行前の記録と確認日時は保持する。schema 4 以前の一斉共有は移行時点の登録担当に対して再現し、廃止済み担当の確認記録も残す。旧記録は下記の既定分類を使う。既読化や過去の作業依頼の推定はしない。

全員の書き込みを止め、旧版で `python3 scripts/coord.py backup --reason schema` を実行する。全 worktree のツールを揃えた後、開発基盤が `python3 scripts/coord.py migrate` を一度実行し、`python3 scripts/coord.py doctor` で確認する。移行直前にも保存し、全テーブルの内容が一致した場合だけ変更を確定する。移行後の自動保存だけ失敗した場合は `backup` を再実行する。

旧版の課題履歴は記録時の本文から ID を復元し、対応が取れなければ移行を中止する。schema 2 以降は担当の増減だけで DB の更新作業は必要ない。旧世代も `verify` と `restore` で扱える。復元後も linked はリンクを保持する。復元時にローカルで未完了の仕事の担当が不在なら `main` の `review` とし、引継ぎ先を確認する。履歴・処理済み記録はそのまま残る。

## 代表とチーフが毎回行うこと

1. 代表は [差分と全体要約](HANDOVER.md) を `delta` で読み、`audit` も確認する。チーフは `briefing` と自分の `inbox` を読む。急ぎの情報と担当への影響を優先する。
2. 他担当が知らずに作業すると手戻りになりそうな決定は確定時に、それ以外の重要な成果・発見・保留事項は終了時に短く残す。一時担当の結論はチーフが検証・要約する。個人情報、認証情報、会話の全文、実機URL、マシン固有のパスやIDは記録しない。
3. 代表は全体像が変わったら `summary` を更新し、未完の作業は `task` に残す。各担当が確認・反映したイベントだけを番号指定で `ack` する。自分の記録は自分の受信箱には入らない。処理済みでも `history` で参照できる。既読と作業完了は別に管理する。
4. 通常は次回の開始時に共有する。緊急時は `urgent` とし、必要なら許可の範囲で別途通知する。DB の記録は自動送信も権限付与も行わない。アクセスに失敗したら、未共有の内容を会話に残し、DB復旧時に重複を確認して登録する。

以下は操作例。役割とイベント番号は実際のものに置き換える。

```sh
python3 scripts/coord.py briefing
python3 scripts/coord.py inbox --role game-design
python3 scripts/coord.py history --role performance --limit 10
python3 scripts/coord.py decisions
python3 scripts/coord.py record --role game-design --type feedback --actor user --title "指の案内を見分けにくい" --body "観察した状況と次の確認点"
python3 scripts/coord.py record --role main --type decision --actor user --priority important --title "合意した内容" --ref "関連コミットや資料"
python3 scripts/coord.py task --role main EXAMPLE-1 --team --state deferred --title "後で検討すること"
python3 scripts/coord.py task --role main EXAMPLE-1 --team --state running --owner performance
python3 scripts/coord.py delta
python3 scripts/coord.py ack --role orchestrator 1 3
```

- 担当は `orchestrator` と [登録中のチーフ](../../scripts/roles.py)。追加・削除の際は[引継ぎ手順](CHIEFS.md)を使う。記録者の役割を `--role` に、情報の由来を `--actor` に指定する。ユーザーの合意は `user`、チーフの報告は `chief`、代表の判断は `orchestrator`、補足推定は `inferred`。直接の発言と推定を混同しない。
- `decision` は決定済みの内容だけ。変更時は `--replaces 旧ID` を加える。撤回だけなら `--type superseded --replaces 旧ID`。履歴は消えず、現行の決定一覧から旧版が外れる。提案は `proposal`、要望は `requirement`、反応は `feedback`、発見は `discovery`、完了は `completed`、障害は `blocked`。優先度は `normal`、`important`、`urgent`。
- タスクは `deferred`（保留）、`open`、`running`、`review`（確認待ち）、`done`（完了）、`linked`（GitHub で追跡）。[課題管理の操作](WORKFLOW.md)も参照する。新規の担当と期日は省略すると未定。更新時に省略した値は維持する。担当や時期を勝手に割り当てない。

## 受信箱と宛先（Phase 3-D1）

`record` と `task` に `--to 担当:分類` を必要なだけ指定する。宛先は受信箱に載せる相手。アクセス制御ではない。全体要約、決定、最近の動き、履歴やバックアップから他担当も参照できる。代表に影響する直接相談は代表も宛先に含める。別チャットへの送信や外部公開は行わない。

| 分類 | 受け手に期待すること | 受信箱を離れる条件 |
| --- | --- | --- |
| FYI | 参考情報。必要なときに読む | 内容を確認した担当が任意で ack |
| ACK | 方針や手順の変更を確認し反映する | ack |
| ACTION | 指定された作業に対応する | 結果の記録を respond で関連付ける |
| DECISION | 選択や判断を返す | 同上 |
| BLOCKED | 止まっている作業の障害を解消する | 同上 |

- **通常の課題更新は `task --team`**。代表、変更前後の主担当・編集者・組み込み担当のうち現在登録中の人に FYI を届ける。自分と重複を除き、宛先が空なら保存しない。作業依頼や判断待ちは `--team` を外して `--to` で相手と分類を明示する。成果の `record` も依頼元と受け渡し先だけを指定する。
- `--team` も宛先も省略すると、記録者以外の全員に共有する。決定・撤回・障害の報告、重要・緊急の記録は ACK、それ以外は FYI。課題の担当指定だけでは作業依頼を作らない。
- 指定した場合はその宛先だけが対象。`all:FYI` と個別の指定を併用すると、個別指定が順序によらず優先される。登録時点の役割に展開し、後から追加された役割には遡及しない。自分、未登録の担当、同じ宛先の重複はエラー。
- `--type` は記録した事実、`--priority` は緊急度、`--to` は相手に望む行動。判断を求める提案は `--type proposal --to orchestrator:DECISION` とする。判断が確定したら別途 `--type decision` で共有する。障害も、解消を依頼する相手を明示して BLOCKED を使う。
- 受信箱では緊急度、その中で BLOCKED・DECISION・ACTION・ACK・FYI の順に表示する。通常の FYI は種類ごとの件数と最新の題名にまとめる。要約や件数を見ただけで一括確認しない。後続の決定・撤回が表示されたら有効な決定も照合する。

`inbox --role game-design --latest` では、通常の課題 FYI だけを課題ごとにまとめ、届いた未確認分の最新を表示する。依頼と ACK は個別に残る。自分宛てでない後続更新や確認済みの履歴を含めて調べるには `history --task EXAMPLE-1`、指定した記録の宛先は `delivery 101` で確認する。表示しても確認位置は進まない。

例として、素材の組み込みを1名に依頼し、代表に確認を求める。以下の番号は架空の例。実際に返された記録番号に置き換える。

```sh
python3 scripts/coord.py record --role graphic-design --type completed --title "島の素材が完成" \
  --body "地図に組み込み、選択状態の表示を確認する" \
  --to game-design:ACTION --to orchestrator:ACK
python3 scripts/coord.py inbox --role game-design
python3 scripts/coord.py inbox --role game-design --need ACTION
python3 scripts/coord.py inbox --role game-design --expand
python3 scripts/coord.py delivery 101
python3 scripts/coord.py respond --role game-design 101 --confirm-accept
python3 scripts/coord.py record --role game-design --type completed --title "島を組み込み選択状態を確認" --to graphic-design:ACK --to orchestrator:FYI
python3 scripts/coord.py respond --role game-design 101 --result 102
python3 scripts/coord.py delivery 101
```

`--confirm-accept` は内容を確認して引き受ける依頼1件だけに使う。確認と受諾をまとめて保存し、自分宛ての未完の依頼でなければ両方とも更新しない。すでに受諾した依頼も対象外。他の有効な依頼との取り違えを防ぐため、先に `delivery` で内容を読む。自動保存だけ失敗した場合は反映状況を確認し、`backup` だけをやり直す。

従来の手順も使える。`ack` は宛先本人による確認。依頼は確認後も残る。引き受けたら `--accept` を使う。すぐ回答できる場合は確認から直接 `--result` に進める。依頼より後に自分が記録した根拠の番号を指定する。依頼元にも結果が届く宛先を選ぶ。担当変更や対応できない場合も、理由と引継ぎ先を明示し、必要に応じて別の依頼を作る。受信箱の処理と課題の状態は独立している。課題の完了や承認は別に記録する。

旧 worktree と併用する場合も共有DBの形式は同じ。新オプションのない作業場所では `--to` で必要な全員を指定し、`ack` と `respond --accept` を順に実行する。履歴の照会は共通で、移行や過去の通知の書き換えは不要。

### 要約後に決定が変わったとき

`briefing` の冒頭に「注意　要約後の決定」が出たら、追加・変更・撤回の順序と「有効な決定」を照合する。矢印の左は以前の決定、右は変更先や撤回の記録。途中の変更はすでに無効な場合もある。通常の完了報告、未処理件数、`ack` はこの表示に影響しない。

代表は変更を反映してから新しい全体要約を記録する。表示の基準は最新の要約の記録順で、本文の反映漏れは自動判定しない。要約が未登録なら「有効な決定」を直接確認する。

### 代表による共有漏れの確認

`python3 scripts/status.py --sessions` で登録先を照合し、Codex の `read_thread` で各チーフの最新の完了ターンIDを取得する。次の例では `$TURN` にそのIDを入れる。

```sh
python3 scripts/coord.py audit --role game-design --turn "$TURN"
# 必要なら前回からの最終回答とコミットを照合し、共有漏れを補う
python3 scripts/coord.py audit --role game-design --turn "$TURN" --mark
```

前回からターンまたは HEAD が進み、報告が増えていない場合は「共有漏れ候補」。「ターンのみ更新」は相談だけだった可能性もある。前回以降の結論、未コミットの作業、引き継ぐ判断の有無を照合する。相談の内容は機械判定しない。報告が増えた場合も重要な決定が抜けていないか照合する。初回や登録変更時は引継ぎから確認する。中断中、未確認、作業中のターンでは確認位置を進めない。会話の自動巡回は行わない。チェックポイントは端末内にだけ保存する。

## 初回の準備

既存のDBを移す場合は `init` を省略して次節の `restore` を使う。設定は同じ Mac で共有する `~/.local/share/dopada/config.json` の `backup_dir`。Git 管理外の専用ディレクトリを選ぶ。指定しなければデータディレクトリ内の `backups/`。変更しても旧世代は移動しない。

```sh
python3 scripts/coord.py config --backup-dir "$HOME/projects/dopada-ai-devel-backup"
python3 scripts/coord.py init
python3 scripts/coord.py doctor
```

変更ごとに SQLite のオンラインバックアップから JSON と Markdown を作り、DB整合性、外部キー、件数、SHA-256、JSONからの再構築を検証後に世代を公開する。保存先の README.md に復元手順、metadata.json に最新の検証済み世代、各世代の manifest.json にメタデータを記録する。更新のあった UTC 日の直近14日、週の直近8週、月の直近12か月から各期間の最後の自動保存を保持する。定時起動は不要。手動・移行・スキーマ変更前の世代は自動整理しない。保存に失敗して「DB 反映済み」と出た場合は、保存先を確認し `backup` だけ再実行する。

## 引っ越し

1. 旧 Mac で全担当の書き込みを止める。`doctor` と `python3 scripts/status.py --sessions` で未同期コミット、未コミット変更、登録状況を点検する。必要な Git 履歴と未コミットファイルは別途保全する。スキーマ変更前には旧版のコマンドで `backup --reason schema` を実行する。
2. `python3 scripts/coord.py backup --reason migration` を実行する。出力した世代と保存先の README.md・metadata.json を新 Mac に転送する。同一 Mac 内の保存だけでは故障に備えられない。暗号化していないためバックアップは非公開で保管し、信頼できるデータだけを復元する。
3. 新 Mac に対応するリポジトリを用意する。`$GENERATION` に転送した世代の絶対パスを指定する。既存DBには上書きしない。検証だけなら `python3 scripts/coord.py --home "$EMPTY_HOME" restore "$GENERATION"` として隔離できる。

```sh
python3 scripts/coord.py verify "$GENERATION"
python3 scripts/coord.py restore "$GENERATION"
python3 scripts/coord.py config --backup-dir "$HOME/projects/dopada-ai-devel-backup"
python3 scripts/coord.py backup
python3 scripts/coord.py doctor
python3 scripts/coord.py briefing
```

4. SQLite 破損時は `verify` と `restore` に `--from-json` を追加し、マニフェストと JSON のみを検証して復元する。移行時は進行中の作業を確認待ちに切り替える。受信箱は役割単位で継承する。会話ID、worktree、配信設定、確認位置、保存先は引き継がない。[担当の再登録](ORCHESTRATION.md)と[プレビュー設定](../DEPLOYMENT.md)を確認し、作業を再開する。
