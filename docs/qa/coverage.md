# 資料台帳と試作の変遷

**初見評価の事前資料には使わない。** 初回観察の扱いは[QA の入口](README.md)と[共通仕様](report.md)を参照。ここでは、どの版の何を根拠にするかを整理する。

## v0.26.1 の確認と更新先

| 調べること | 根拠と更新先 | QA での使い方 |
| --- | --- | --- |
| 現行の操作・習得・判定 | ゲーム仕様の正本は [設計](../game/concept.md)・[遊び方](../game/manual.md)・[進行表](../game/progression.md) | 対象版の期待値を決め、[実装と検査](implementation.md)で分岐と再現手段を追う |
| 表示・音・素材 | [画面と演出](../game/visuals.md)・[仲間](../game/characters.md)・[音](../game/audio.md)・[素材の来歴](../game/assets.md) | [性能](performance.md)と[画面の言葉](language.md)は検証方法。表示例の撮影時点と対象版を区別する |
| 実績と判断 | [計画の入口](../game/roadmap.md)から[実績](../planning/history.md)・[判断の記録](../planning/decisions.md)へ | 導入時期や変更理由を追う。過去の仕様は該当版との比較に用いる |
| 方針と具体案 | [開発方針](../development/POLICY.md)・[上位の設計案](../planning/nova.md)・[候補](../planning/backlog.md) | 上位に46島を追加し、専用演出を設け、難度と便益を高める方向は決定済み。名称・配分などの具体案は現行46島の合否に含めない |
| 資料の整備 | [文書の管理方法](../development/DOCUMENTATION.md)と各分野の正本 | 対象版・根拠・更新先をそろえ、検査が扱う範囲と未検証の範囲を明記する |

仕様と実装の差を見つけたら、対象の版、仕様の節、該当関数、検査の前提、実際に観察した状態を並べる。どちらに合わせるか判断が必要な場合は差を残す。未実施の検査や試作の成功から現行版の合否を推定しない。

以下の18件は **v0.20.0 の再編前** の Markdown に限った件数。現在の全資料数やテストの網羅率を表すものではない。

## 旧資料18件の行き先

| 旧資料 | 点検結果と参照先 |
| --- | --- |
| 1. [ルートREADME](../../README.md) | 入口に短縮。旧章の対応は下表。試作画面を現行の手本に使わない |
| 2. [AGENTS](../../AGENTS.md) | 公開範囲、作業場所、署名、検査の共通ルール。運用の正本として維持 |
| 3. [PRテンプレート](../../.github/pull_request_template.md) | 関連Issue、対象外、素材と依存、確認結果と残件を分ける現行書式を維持 |
| 4. [公開と更新](../DEPLOYMENT.md) | 配信の再利用、タグ照合、公開版QRと録画リンク、試遊時の注意を更新 |
| 5. [検討事項](../development/BACKLOG.md) | 開発者向け事例紹介は保留のまま。製品の将来案とは別に管理 |
| 6. [担当の追加・交代](../development/CHIEFS.md) | 登録と作業場所のライフサイクルを維持。現在の担当とポートは [roles.py](../../scripts/roles.py) |
| 7. [共有記録](../development/COORDINATION.md) | 初期化・引っ越し・復元と宛先の既存手順を維持。ゲームのプレイヤー保存とは独立 |
| 8. [差分引継ぎ](../development/HANDOVER.md) | 差分確認と確認位置の保存を分ける手順を維持 |
| 9. [代表とチーフ](../development/ORCHESTRATION.md) | 役割・委譲経路・報告の手順を参照。ゲーム仕様はゲームガイドで確認 |
| 10. [代表用一覧](../development/OVERVIEW.md) | 停滞、変更重複、判定待ちの読み方を維持。表示は [status.py](../../scripts/status.py) |
| 11. [独立レビュー](../development/REVIEW.md) | 範囲固定・指摘判定・終了の手順を維持。過去の比較条件は各実験で追跡 |
| 12. [課題管理](../development/WORKFLOW.md) | ローカル課題と公開Issue、PRの境界を維持。公開テンプレートと併読 |
| 13. [観点別比較](../../experiments/review/README.md) | 固定差分の検出と報告の比較。現行ゲームの品質評価に読み替えない |
| 14. [再検討と独立判断](../../experiments/depth/README.md) | 固定3題の条件と優先順位を保存。比較可能性のため課題文を維持 |
| 15. [初回判断の影響](../../experiments/anchor/README.md) | 観測と推論の範囲を含む完了時の報告を保存 |
| 16. [同実験の計画](../../experiments/anchor/plan.md) | 事前条件を結果に合わせて書き換えず保存 |
| 17. [ガラスの手](../../hands/README.md) | 生成・比較・計算境界の技術資料。現行の測定手順と注意点は [性能QA](performance.md) |
| 18. [Three.js](../../vendor/README.md) | 同梱物、ライセンス、再生成の参照先。ゲーム起動には再生成不要 |

## 旧READMEの読み替え

旧章の位置は `git show v0.20.0:README.md` の行番号。以後、条件や数値を更新するときは次の参照先に集約する。

| 旧範囲 | 現在の参照先 |
| --- | --- |
| 1〜24、221〜234　導入と試作 | [入口](../../README.md)、下記の試作史、[視覚設計と図版](../game/visuals.md) |
| 25〜67　手の計算・計測ラボ・iPad | [性能QA](performance.md) と [手の生成](../../hands/README.md)。CPU単体、負荷テスト、実プレイ中の計測は別条件 |
| 68〜141　★、最初の島、ガイド、観察点 | [遊び方](../game/manual.md)、[進行](../game/progression.md)、[初期の検証仮説](../planning/backlog.md#初期の仮説と今は使っていないルール)。旧20打体験と現行の指ガイド練習を区別 |
| 142〜220　世界、戦い、装備、ヒント、起動 | [進行](../game/progression.md)、[操作と録画](../game/manual.md)、[実装境界](implementation.md)、[配信](../DEPLOYMENT.md) |
| 235〜289　対象・練習の設計 | [コンセプト](../game/concept.md) と [初期案・将来案](../planning/backlog.md)。最初の10文字や自由選択コースは原案 |
| 290〜372　演出、装備、記録 | 現行の [音](../game/audio.md)・[造形](../game/visuals.md)・[記録](implementation.md)。フィーバー、持ち込み曲、実績、記録カード等の候補は [構想](../planning/backlog.md) |
| 373〜末尾　比較案・拡張案 | [構想](../planning/backlog.md)。指の学習、得点の別案、カメラやマイクの活用は観察課題と機能候補として扱う |

## 試作で何を変えたか

[当時の図版](../) は比較用の記録。画面の文言や配置が同じでも、当時と現在で採点や解放条件が異なる場合がある。

| 試作 | 試したこと | 対応する画面 |
| --- | --- | --- |
| 1 | F・J の打ち分けを試し、指の見分けやすさと画面の雰囲気を課題にした | [入力](../prototype-01.png) |
| 2 | 空に浮かぶ島とグローブで進行と指を表現し、キーの種類を広げる方向へ | [地図](../prototype-02-map.png)・[練習](../prototype-02-play.png) |
| 3 | 世界選択を加え、グローブ・矢印・動く手の3案を比較 | [世界](../prototype-03-worlds.png)・[遺跡](../prototype-03-ruins.png)・[A](../prototype-03-a.png)・[B](../prototype-03-b.png)・[C](../prototype-03-c.png) |
| 4 | キーにホログラムの手を重ね、★の条件と次の行き先を整理 | [手](../prototype-04-hands.png)・[地図](../prototype-04-map.png)・[結果](../prototype-04-clear.png)・[★](../prototype-04-stars.png) |
| 5 | 同字連打の反応、ODの盛り上がり、地図の変化 | [最大時](../prototype-05-max.png)・[解放](../prototype-05-unlock.png)・[拡大](../prototype-05-zoom.png) |
| 6 | 「星でひらく光のショー」で★集めとOD中の演出を接続 | [★](../prototype-06-stars.png)・[解放](../prototype-06-unlock.png)・[ショー](../prototype-06-show.png) |
| 7 | 「飛龍と光の大空」で飛龍・鏡球・花火を立体化し、鑑賞を追加 | [練習](../prototype-07-play.png)・[鑑賞](../prototype-07-show.png) |

### 以前の試遊と比較する場合

- **初回の連打**　[出題処理](../../public/js/game.js) では未クリアの第1島が `f j f j j` で始まる。説明の前に、同じ文字をもう一度打つ合図、OD 最大から完走までの長さ、移動後の現在地が伝わるかを観察する。クリア後の再挑戦では開始順が変わる。
- **手の動き**　旧体験は `r t y u e i w o q p` とその逆順の20打。今は [指ガイド練習](../../public/js/boss.js) で同じ往復を5周する。折り返しの `p` 連打、`t` と `q` の指の違い、キーを離した後の戻りを比較できる。
- **配列**　[キーボードの座標](../../public/js/keyboard.js) と [Shift の判定](../../public/js/shift.js) を照合する。画面の刻印と物理キーから届く文字、位置を区別する。
- **描画条件**　[同梱版](../../vendor/README.md)と実際の描画経路を確認する。旧資料にある参考環境から現在の必要条件や実機性能は決められない。

## 図版・手順・付随ファイル

- **図版**　上の20枚と [旧相棒](../archive/buddy.svg)・[旧ロゴ](../archive/logo.svg)・[旧背景](../archive/sky.svg) はアーカイブ。[単体比較](../hand-benchmark.png)・[モニター](../hand-monitor.png)・[負荷テスト](../hand-stress.png) の画像3枚も過去の表示例で、現在のベンチマーク値の根拠には使わない。現在の画面は [視覚設計](../game/visuals.md) に集約する。
- **配信用素材**　[公開版QR](../dopada-qr.png) と [ゲーム同梱版](../../public/assets/dopada-qr.png) は同じ公開先用。その他の [画像・SVG](../../public/assets/) は [HTML](../../public/index.html)、[CSS](../../public/css/)、[JS](../../public/js/) の相対参照と照合する。配信対象と旧試作の図版は別ディレクトリに置く。
- **公開用テンプレート**　[Issueフォーム](../../.github/ISSUE_TEMPLATE/task.yml)・[空欄投稿の設定](../../.github/ISSUE_TEMPLATE/config.yml)・[領域ラベル](../../.github/labels.json) は公開課題の分類用。常設担当の登録表とは用途が異なる。公開の分担・確認方法と個人情報の注意を維持する。
- **配信**　[Actions](../../.github/workflows/pages.yml) の検査対象と配信範囲は [公開手順](../DEPLOYMENT.md) を参照。[個別起動](../../ipad.command)・[一括起動](../../ipad-all.command)・[プレビュー処理](../../scripts/preview.py)・[一覧](../../scripts/preview.html)・[QR生成](../../scripts/qr.swift) は開発時のみ。ローカルの接続先を文書例に使わない。
- **開発支援**　[共有記録CLI](../../scripts/coord.py) と [実装](../../scripts/coordination/)、[レビュー依頼生成](../../scripts/review.py)、[配信検査](../../scripts/pages.py) は上記の各手順を参照。[除外設定](../../.gitignore) と照合し、生成されたローカルDBやバックアップは資料の対象にしない。
- **再現用コード**　[手のRust実装](../../hands/glass.rs)・[生成スクリプト](../../hands/build.sh)・[同梱処理](../../vendor/pack.cjs) はそれぞれの README に従う。テスト、補助HTML、生成物の対応は [実装索引](implementation.md) に記載した。

### レビュー実験の付属物

3実験は当時の判定を再集計できるよう、教材・回答・集計処理を一組で保持する。教材中の欠陥候補や当時の依頼文は現行の開発指示として使わない。

| ディレクトリ | 保存対象 | 確認する方法 |
| --- | --- | --- |
| [review](../../experiments/review/) | `cases.py` の固定コミットと変種、`results.csv` | `verify.py`、`test_lab.py`、`score.py`。元コミットが読めるGit履歴が必要 |
| [depth](../../experiments/depth/) | `P.txt`・`Q.txt`・`R.txt`、`sequences.csv`、`results.csv` | `verify.py` で固定内容、`test_depth.py` と `score.py` で採点を確認 |
| [anchor](../../experiments/anchor/) | `brief.py`、`fixture/` の5ファイル、`answers.csv`、一時生成物の除外設定 | `test_score.py` と `score.py` で集計を確認。事前計画と結果を併読 |

## 現行画面の文体

[文体の照合表](language.md)を参照。旧版の図版や原案の台詞は歴史資料として残す。初見の記録を固定する前に、この台帳や照合表を読ませない。

## 点検をやり直すとき

`git ls-files '*.md'` で管理対象を列挙し、追加資料の入口と相対リンクを確認する。図版やテンプレートは拡張子が異なるので、`git ls-files docs .github experiments hands vendor scripts tests` でも照合する。Markdown の移動時は参照元のディレクトリからパスと見出しを解決する。ルート README はプレビューの公開範囲検査やレビュー依頼生成のテストにも使われるため、[基本検査](../DEPLOYMENT.md#リリース手順) を再実行する。
