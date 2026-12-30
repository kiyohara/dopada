# 実装から挙動を確かめる

**初見の UI 観察を終えた後に使う開発・検査用の索引。** 基準は v0.28.0。島の成績は[その後のローカル版](../planning/history.md#公開後のローカル版)を参照。期待する挙動は [ゲームの仕様](../game/progression.md)で確認する。ここでは同じ版の実装から再現条件を選ぶ。開発版は対象コミットを明記し、過去の画面例や将来案と区別する。

[ルート](../../README.md) · [操作](../game/manual.md) · [進行表](../game/progression.md) · [計測](performance.md) · [資料台帳](coverage.md)

## 確認したいことから選ぶ

| 症状・問い | 最初の切り分け | 再現用の検査 |
| --- | --- | --- |
| スクロール後に違う島が始まる | 選択中の島と、キーボードのフォーカスがある島を分けて確認 | [map-scroll](../../tests/map-scroll.cjs)・[keyboard-flow](../../tests/keyboard-flow.cjs) |
| 同じ発音なのに進捗と打った回数が違う | 別綴りを受け付けたときの実打数と規定綴りの進捗を比較 | [spelling](../../tests/spelling.cjs)・[alternate](../../tests/alternate.cjs) |
| 語の完成絵が短い、キーがずれる | 次の正解を待った場合と続けて打った場合を比較。文章表示、通常表示、画面幅を記録 | [reading-layout](../../tests/reading-layout.cjs)・[encounter](../../tests/encounter.cjs) |
| クリア後に記録が残らない | 通常の島、参考点、指ガイド練習、再生を区別。保存競合の警告と再読み込み後の値を確認 | [profile-conflict](../../tests/profile-conflict.cjs)・[reset](../../tests/reset.cjs) |
| リンクを受け取った側だけ動かない | 同じ配信版か、リンク全文か、受信・再生・音のどの段階で止まるかを確認 | [replay-link](../../tests/replay-link.cjs)・[replay-share](../../tests/replay-share.cjs)・[replay-qr](../../tests/replay-qr.cjs) |

## 根拠の残し方

1. 症状を観察した版で、架空の開始状態、入力と表示、保存後の変化を記す。初回と再開、現在の進捗と録画時の進捗を区別する。
2. 下表から該当する実装と検査を開き、どの値を作り、何を置き換え、どこで結果を照合するかを確認する。例えば、録画リンクの復号、ブラウザでの再生、別の端末への受け渡しは別々の確認になる。
3. 仕様と観察が異なる場合は、最初に差が出る分岐と反例を示す。実装を変える場合は対応する検査を見直す。期待する挙動を変える場合は[進行仕様](../game/progression.md)などの[正本](../development/DOCUMENTATION.md)と[設計判断](../planning/decisions.md)も見直す。再現できない部分は未確認として残す。

### 画面の変更を確かめる

- 対象の状態を架空データで作り、利用者が見る順で画面を開く。隠れた要素も含む `textContent` の一致だけで合格にしない。表示中の文と絵を読み、別の要素が覆っていないか、スクロールで操作先まで届くかを確認する。詳細の中に置く情報は開いた後に確かめる。
- [操作名の点検メモ](action-wording.md)は初見観察の後に参照する。ボタンの表示と読み上げ名をそれぞれ確認し、選択画面を開く操作と、その場で実行する操作を区別する。候補の文言を合否の基準にしない。
- 表示した行き先と、タップやキーで実際に移った先を照合する。戻ったときの選択、記録の変化も確かめる。予告なら、条件を満たす前に開始できず、解放済みのときに予告が残らないことも見る。
- [レベル名と紋章](../game/visuals.md#レベル名と紋章)は通常島だけでなく、案内、再開確認、アリーナ、再生、解放でも確かめる。文中の名前が紋章と分離せず、読み上げ名が重複しないか。レベル名と同じ名前のプレイヤーやお題はそのままか。
- 自己最高レベルがマスターの島で、マスターに挑戦してハードクリアした場合を試す。成績で実績と必要値、スター＋0・ドパの増分、詳細で今回の不足と過去の最高、再読み込み後も同じ最高を確認する。初回のハード挑戦で24打中ヒント前が12打なら、ミス0でもノーマルクリアであと3打。条件が二つ以上足りない例も縦横で見る。

## 起動から結果まで

[public/index.html](../../public/index.html) が画面、スタイル、スクリプトの読み込み順を定める。相対パスと `defer` を使い、各スクリプトは同じページの状態を共有する。たとえば `game.js` は `romaji.js` の関数を使い、後から読み込む描画コードは練習中の `round` を参照する。JSファイルを単独で開いても同じ環境にはならない。

1. **起動**　[game.js](../../public/js/game.js) の `makePlayer` が既知の島IDと★を復元する。最後に明示的に選択・プレイした島が解放済みなら優先し、未保存なら進行度を使う。通常は [タイトル](../../public/js/opening.js) でプレイヤーを選び、Enter またはタップで地図へ進む。`#replay=` 付きの起動は録画の受信画面に直行する。[起動検査](../../tests/opening.cjs) はタイトルから操作する。地図起点の共通検査で初回操作を観測するときは `load` に `{opening:true,mute:false}` を渡す。
2. **選択**　`onRoute` は本線の到達可否、`unlocked` は旧記録による再挑戦も含めて判定する。`choose` は表示と選択を更新する。手動スクロールに追従するだけでは保存しない。
3. **開始と中断**　`confirmRestart` は中断済みなら新規開始を確認する。`prepareStage` で出題を準備する。通常島でレベルを選ぶと、予告の後に初問を表示し、中断記録を置き換える。予告中に遊び方を開いたりタブを離れたりすると、復帰時に3から数え直す。中断再開は `startStage` で同じ出題を続ける。
4. **入力**　`keydown` から `answer` へ進む。通常の英字とセミコロンは物理キーの位置を優先する。第35〜46島と通信戦では [shiftGuide.input](../../public/js/shift.js) が入力文字と Shift の状態を確認する。大文字は Shift が必要で、数字は上段の数字キーに限る。変換中・修飾キーの組み合わせ・長押しの扱いと、ダイアログや再生中のキー操作は分岐する。実際にどの指を使ったかは計測しない。
5. **計時と確定**　`pauseClock` と `resumeClock` が実働時間を管理する。非表示時は通常練習を一時停止し、戦いは中断扱い、録画は停止する。最終正解で `complete` が一度だけ結果を確定する。カットインを閉じる操作で再採点しない。

### 保存の境界

| 寿命 | 内容 | 注意点 |
| --- | --- | --- |
| 同じオリジンのブラウザ保存 | `dopada.profiles.v4` に選択中のプレイヤー、各人の名前・島別最高★・履修区分・世界・旧戦の扱い・練習日・ドパと所持品・自己ベスト・録画 | プレイヤーは同じブラウザ内の区分。別の配信先や別端末に進行を同期しない |
| 同じブラウザ保存、全員共通 | `dopada.sound.v1` に音のオン・オフ | 選んだ打鍵音は個人別。初期消音、復元時はユーザー操作とブラウザの音声制約を考慮 |
| 開いているページ内 | `sessions` の中断位置、`layouts` の表示設定、描画・計測設定 | ページ再読み込みで中断位置は失われる。別タブで続きを開く機能はない |
| 匿名再生 | リンクから検証した一戦と再生中の一時設定 | 既存プレイヤーの保存を読み書きせず、結果・解放・ドパも更新しない |

`readRaw` と `makePlayer` は有効なプロフィールがない場合に旧形式 `dopada.worlds.v3` と `dopada.sky.v1` も参照する。`sameSave` はオブジェクトの項目順や空白を無視し、プレイヤーの配列順を区別する。`writeProfiles` は書き込み直前に前回の内容と照合し、同じ人の選択位置だけが変わった場合と、成績や所持品が変わった場合を区別する。進捗の競合を検出すると保存を止め、再読込を案内する。複数タブを同時にロックする仕組みはない。

保存に失敗しても画面上だけで島の成績が進む場合がある。ドパの確定、購入、プレイヤーのリセットは保存成功を確認する。リセットは選んだ人の名前を残して初期化する。録画の保存に失敗したときは、従来の録画を保って成績等の保存を再試行する場合がある。再読み込み、ほかのプレイヤーへの切り替え、元のプレイヤーへの復帰を別々に試す。

## 機能ごとの責務と検査

以下の実装名は [public/js/](../../public/js/) 内、検査名は [tests/](../../tests/) 内の `.cjs` ファイルを指す。各行は実装上の境界と検査の所在を示す。検査名の掲載だけで、すべての端末での合格を意味しない。

| 領域 | 主な実装と確認点 | 関連検査 |
| --- | --- | --- |
| [島の練習内容](../game/visuals.md#島を選ぶ前と後の案内) | `game.js` の `islandTopic` を使う島札・レベル選択・成績を全46島で照合。未クリアと再訪で、島札の練習内容、選択先、入力例と助言、自己最高レベル、フォーカスを確認。低い横画面でも島札が世界名や現在地、縮尺地図に重ならず、レベルにフォーカスが移った後も練習例が見えるかを確認 | island-caps、lower-branch、level-flow |
| レベル選択のキー案内 | `focus.js`、`focus.css`。島とボスでキー操作とタップ・マウス操作を切り替え、ボタンの位置、選択、読み上げ、「結果に戻る」を確認。放置、ポインターの微動、合成クリック、修飾キー単独、練習の打鍵では案内が切り替わらないことも確かめる | menu-input、keyboard-flow、level-flow、island-retry、arena |
| [島の説明とキー枠](../game/visuals.md#島の説明に添えるキー枠) | `game.js` の地図・レベル選択と `celebrate.js` の成績・進路で、同じキーの表記を照合する。全島で例と本文を区別し、分岐・合流・新世界・再訪時もタップ先と読み上げを確認。狭幅では別綴り、大小の混在、記号と実空白を含む例の折り返しと操作位置を見る | island-caps、result-sides |
| 地図・分岐 | `map.js` の島配置と中央選択、`ascent.js` の高度計と移動、`horizon.js` の遠景。解放前の露出、タッチ中の選択、回転、到着とスキップを区別 | lower-branch、opening、ascent、ascent-motion、horizon、nebula、map-scroll、meteors、routes、resume-island、guide-ui、keyboard-flow、flight-controls、island-contract、world-vista |
| 英数字・指と入力 | `game.js` の `questions`、`keyboard.js` のキー表示と誤打、`focus.js` のプレイ中メニュー。F・J の突起と最初の2打、往復から単打への移行、同字連続、Shift両側を確認 | curriculum、twin-bridge、stages、return-motion、key-feedback、digit-input、group-target、press、focus、hands、hand-layout、hand-rotation、input-cost |
| 日本語 | `romaji.js` が出題・想起・語の絵、`voyage.js` と `story.js` が文章、`phrases.js` が表示、`spelling.js` が綴りを扱う。単語戦内部の数値21と第21島のIDは別 | romaji、romaji-motion、recall、zenith、chart、arc、voyage、story、phrases、reading-layout、spelling、alternate |
| [スターの表示](../game/visuals.md#スターの見せ方) | 合計が0・1桁・3桁のとき、絵の重複や数字の欠けがなく、読み上げで単位が分かるか確認する。名前の記号はそのまま残す。自己最高の更新では成績・地図・解放条件を照合する | star-symbol、wallet、star-album、results |
| [成績・解放](../../tests/level-flow.cjs) | `game.js` の `rating`、`setUnlock`、`revealResult` と `celebrate.js`。今回のクリアと達成の印、報酬の純増、複数解放を区別し、詳細の数値と次の目標を判定前の値と照合する。今回の島と行き先の絵・名前を、それぞれ移動前後の地図と照合する | observation-sky、level-flow、results、result-motion、result-goal、result-play、result-view、result-sides、celebrate、stellar、progress、intent |
| [島の開始合図](../game/visuals.md#一打の前後に見るもの) | 同期テストの時間短縮を外し（`load(true,{countdown:true})`）、タップと Enter で開始。予告中の早打ちや長押しが初問に残らず、START! と同時に出題・計時・ヒント判定が始まるか。予告中の Esc、遊び方、タブ移動、入り直しで古い合図が割り込まないか。再挑戦は START! のみ。第1島の地図からの直接入力、中断再開、飛び級、アリーナと区別する | stage-countdown、island-retry、keyboard-flow、resume-island |
| 島の再挑戦・ミスの復習 | `game.js` の `#repeatIsland`・`#again`・`encore` と `celebrate.js` の案内。[成績からの操作](language.md#説明と挙動を突き合わせる)で、同じ島ですぐに再挑戦する操作、上位の条件確認、短い復習を区別する。タップと Enter で再挑戦し、開始は一度だけ、初打前は0打で、前の報酬と別の島の中断を保つことを確認する。[復習の打鍵](../game/visuals.md#キーボと復習)はキーが残る途中の一打と、かな・お題の切替直後、完了直後、非表示からの復帰を比較する。光が次のキーに移ったり、空いた位置に残ったりしないかを確認。途中で戻った場合も完了した場合も、成績、ドパ、練習日数が変わらないことを確かめる | island-retry、encore、result-play、result-view |
| 想起の復習 | [入力待ち](../game/visuals.md#キーボと復習)は綴りの長さ・打鍵位置を変えても同じ「？」1個と案内だけか。画面・属性・読み上げを照合する。ノーマルとハードではスペース・各打2秒後・誤打で開示し、次の正解で再び伏せる。マスターではどの操作でも伏せる。縦横と狭幅で中央配置・キーボの位置・完了時と閉じた後の消去も確認する | encore |
| 終幕 | `game.js` で完走と全島★3を判定し、`finale.js` で描画。初回・同時達成・再鑑賞・音の停止と復帰を確認 | finale、ending-flow、twin-world |
| 無限演習場 | `endless.js` と `game.js` の規定打数、節目ごとの保存・失敗・中断、`trainer.js` の演出を確認 | endless、endless-flow、endless-controls、lower-route、trainer |
| [アリーナの予告](../game/progression.md#アリーナ) | 第10島クリアで英字戦の条件が見え、第1〜12島完走で選べる。合計★113では第40島の表示前後で総合戦の予告なし／あと1を比較。★114なら表示前でも挑戦可。閉じるボタンと先頭の入口が重ならないこと、飛び級・プレイヤー変更・戦いからの復帰時の項目とフォーカスも確認 | arena、keys、orrery、orrery-gate、exam |
| [中央揃えの説明](../game/visuals.md#中央揃えの説明) | アリーナ下部の実画面を旧戦の記録あり・なしで比較。行数が変わる前後で語尾だけが残らず、狭い縦横でも文末と旧戦ボタンまでスクロールできるか。ほかの案内でも文字切れ・横溢れがなく、読み上げ順と操作が変わらないか確認 | interface-language、arena |
| [アリーナの余白](../game/visuals.md#アリーナの余白) | 初期の練習2項目に空き段がなく、予告・解放後は最初のボスの手前だけ間隔が広がるか。横2列で左右の上端、全解放時の最下段とタップ域、旧戦への移動と一覧への復帰を確認 | arena、orrery、endless |
| 総合戦の入口 | `boss.js` で第40島の表示と★114到達を別々に判定。`map.js` の左右操作とアリーナ直通、挑戦後の位置を確認 | orrery-gate、orrery |
| [地図の完走印](../game/progression.md#アリーナ) | 自己ベスト0点、参考点の完走、旧録画のみの各例で剣と「完走済み」を確認。録画削除・再読込後も残り、再生や中断だけでは付かないか。保存失敗、別プレイヤー、リセット、未解放時の残数と再挑戦中の「つづきあり」も照合 | boss-mark、boss、replay、orrery-gate |
| 通信戦 | 第46島をクリアしてアリーナから挑戦。★114の総合戦と別枠で得点と直近の144打を保存 | replay-signal、course-transfer |
| 記号と成長 | 第38〜46島の記号・空白、背景・終幕、仲間の交代時の共演 | symbol-course、symbol-art、sky-ensemble |
| 画面の言葉 | [文体の照合表](language.md)で状態ごとに確認。自動検査で表示条件や語尾の再発を調べ、自然さは実画面で判断する | interface-language、practice-days |
| 練習日数 | 日付の重複を防ぎ、記録の競合時には保存結果を確認する | practice-days、profile-conflict |
| 共有する外観 | 共有用の呼び名、録画した装備、外周の段階と旧版再生。画像は共通の1枚 | replay-outfit、replay-share |
| ODと仲間 | `drive.js` の昇格境界と編成、`arrival.js` の登場名、`kiibo.js` と `kiibo-art.js` の相棒。録画では記録時の★を使う | drive、drive-flow、combo、od-sync、growth、evolution、arrival、kiibo、kiibo-art、buddy |
| 仲間の原版 | `sky-source.js` で各形態を遅延取得し、`sky-rig.js` で姿勢を復元。取得・復号・骨の移動と、画面に描かれた姿を分けて確認 | sky-source、sky-stage、sky-ascend、sky-tide、sky-cast、sky-meter |
| 描画 | `sky3d.js`、`encounter.js`、`lights.js`、`dragon.js`、`manta.js`、`whale.js`、`whale-motion.js` のモデルと動き。`effects.js` の平面描画。練習・鑑賞・録画、画質変更、描画復帰を別に確認 | od-load、dragon、dragon-motion、whale、manta、swimming、flight、swoop、skyline、encounter、mirror-wave、fireworks、collection、companion-forms |
| 音と光 | `game.js` の `emitCue` から `sound.js`・`star-tide.js`、`resonance.js`・`festival.js` へ。起動と購入の音は `score-entry` で区別する。技の音は `sky3d.js` から `tideSound` へ。ミュート、休止、再開、最終打、視差低減を切り分ける | sound、tide-sound、score-entry、sound-play、equipped-audio、tone-contract、star-tide、amber-sound、world-sound、resonance、festival、afterglow |
| 装備・購入 | `dopa.js` の残高・権利・装備、`key-art.js`・`cosmic-art.js` の見た目。無料試用、購入、再選択、閉じたときのフォーカスを確認 | dopa、wallet、shop-play、key-art、cosmic-art |
| 記録・初期化 | `game.js` の `makePlayer`・`writeProfiles`。別の人の記録、別タブの進捗と選択位置、保存失敗時の再試行を確認 | profile-conflict、reset |
| タイトルと地図 | `opening.js`、`map.js`、`game.js`。ロゴで戻り、プレイヤーや公開版QRを開く。アリーナは地図下部 | opening、navigation、stages |
| 遊び方 | `index.html` の `#guideQuick`、`guide.css`、`game.js`。指の出発点、入力順、クリア後の進路の3項目を確認。`gf` は左人さし指で往復、`ef` は左中指から左人さし指へ交代、`g` だけなら枠は1つ。狭幅でローマ字の補足から末尾まで読み、ルール・設定・開発用表示の開閉、フォーカスと練習の復帰を試す | entry-guide、guide-ui、keyboard-flow |
| 飛び級チャレンジ | `exam.js` と `game.js`。世界ごとの課題、成績と解放 | exam |
| 仲間の一覧 | `effects.js` と `sky3d.js`。立体表示と軽量時の静止画、個別鑑賞と復帰 | collection、collection-3d、growth-plan、star-album、growth-flow |
| Shift案内 | `shift.js` の大小・配列、`motion.js` の反対側の手。通常の英字は従来どおり | shift |
| 双光の星域 | `twin-world.js` の出題、`twin-art.css` の解放範囲、`score-twin.js` の選曲 | twin-world、twin-art、score-twin |
| 天輪の獅子 | `lion.js` と `sky3d.js` の描画、`eclipse-art.js` の六輪と凱旋。画像代替と実描画を区別する | lion、lion-flight |
| アリーナ | `arena.js` の一覧、`boss.js` の出題・得点・戦いごとの記録、`boss-art.js` の演出。総合戦は orrery.js の固定144打と eclipse-art.js の演出。島の★は変えない | orrery、arena、amber、training、keys、battle、battle-motion、boss、boss-art、boss-flight、romaji-boss、score |
| 再生・共有 | `replay.js` の記録検証・時刻・再生、`replay-link.js` のリンク形式。旧録画、破損、停止、再生後の画面と保存を確認 | replay、replay-link、replay-share、replay-qr、replay-hand、replay-motion |

表の右列は [索引の検査](../../tests/ci.py) の `Suites.test_index` が `tests/*.cjs` のファイル名と照合する。追加・改名時は対応する行を更新する。この照合で分かるのは掲載の有無まで。実行対象は[ブラウザ検査の分類](../../scripts/browser.py)と[配信時の検査](../../.github/workflows/pages.yml)で確認する。

### 練習日数と保存を確かめる

- [practice-days.js](../../public/js/practice-days.js) の `profile` が有効な日付の重複を除き、`award` は端末の現地日付で判定する。[島の完走](../../public/js/game.js)と[ボス戦・指ガイド練習](../../public/js/boss.js)は成績と同じ書き込みで確定する。初回起動、鑑賞、飛び級チャレンジ、再生だけでは増えない。
- [無限演習場](../../public/js/endless.js)は規定100打ごとに保存を試みる。99打で止めた場合、100打到達時に保存できず翌日に休憩した場合、他の練習を挟んだ場合を分ける。再試行で数えるのは到達日。同日の二重加算、他の人への混入、競合後の上書きがないか[練習日数の検査](../../tests/practice-days.cjs)と[競合の検査](../../tests/profile-conflict.cjs)で切り分ける。
- 外周の星座は30日で完成し、累計はその後も増える。録画に渡すのは外周の段階だけ。再生者の日付や累計を使って録画時の外観を補わない。

### 解放と再演を区別する

- 旧記録から第38〜40島の成績と段階下限を外し、以後は残る★の合計で成長を判定する。`course:2` の記録は再履修後も維持する。[移行の検査](../../tests/course-transfer.cjs)で再読込・複数人・試験後の保存を確認する。旧録画の比較には当時の配分を使う。
- [仲間の解放と進化](../game/visuals.md#仲間の解放と進化)は、獲得前の記録から実際に島をクリアして確認する。合計が8スターになると飛龍の段階は Lv.1、登場は通常練習・アリーナともにオーバードライブ Lv.2。15スターではクジラが通常練習で Lv.6、アリーナで Lv.14 に登場する。42スターで進化したクジラは自身が Lv.2、登場は順に Lv.4 と Lv.8。表示を [driveLineup](../../public/js/drive.js) と照合し、タップと Enter で成績に進んでも報酬が重複しないことを確かめる。
- [鍵盤の波紋](../game/visuals.md#鍵盤の波紋のアイコン)は合計3スターで初めて解放し、図鑑と再演でも同じ Lv.1 のキーと輪が見えるかを比べる。上位段階も狭い縦横と動き低減時に外周と刻印が欠けず、段階と戻る操作を読み取れるか確認する。
- 成長図鑑で取得済みの項目を再演し、前後で★、ドパ、途中の練習と保存先が変わらないことを確認する。新たに得たときの告知とは分けて試す。
- Lv.4 の立体装飾を本編の個別鑑賞で確認する。クジラの潮とマンタの光は、画素差に加え、吹き出し口や翼端から離れていないかを目視する。

### 仲間が表示されないとき

1. [仲間の形態](../game/characters.md)と[解放条件](../game/progression.md) を確認する。天冠・日輪・星核も読込時の種類は `dragon`。録画では記録時の★を使う。
2. [読込検査](../../tests/sky-source.cjs) で、直接起動とサブパスから同じ[原版9点](../game/assets.md)を復元できるか確かめる。同じ形態の同時要求は1回にまとめ、成功したバイト列はページ内で共有する。取得失敗、15秒の時間切れ、破損の後は次の要求で取り直す。
3. 読込が成功していても、練習での登場時に描画の準備が間に合うとは限らない。初回と再挑戦を分け、個別鑑賞、練習、集合の各場面で原版と軽量モデルを区別する。実機の計測では `?perf=1` を付け、交代直後や炎の区間にも注目する。[交代時の負荷検査](../../tests/od-load.cjs) では、原版の登場要求と OD の更新が打鍵時に届き、描画が次のフレームにまとまることを確認する。自動画質の観測期間と MAX 到達後の処理も比べる。
   - 練習での進入は、同じ島・編成で登場直後を等間隔に追う。飛龍とクジラは頭と胴、マンタは胴と尾の付け根を画面に投影し、前を向く側と移動方向を比べる。最初の一瞬の速度、旋回へのつながり、急な交代、演出低減時の静止も確認する。
4. `sky-tide` はクジラとマンタの技の発生位置、軽量描画、休止と復帰を確認する。`sky-stage` は9形態の画角・動き・重ね合わせを、`sky-cast` は先読み、通常練習とボス、録画、失敗時の切替を実際の骨格描画で確認する。`whale.cjs` の一時コピーで原版を無効にする従来の検査は、軽量モデルの回帰を調べるために残している。
5. `sky-meter` では通常起動と計測付き起動を分ける。打鍵から次の描画コールバックまでの時間には、液晶に表示されるまでの時間は含まれない。炎の間隔は連続した炎の描画だけを集計する。実機の速さは端末で別途確認する。

### 序盤の案内と合流、世界の節目を確かめる

- [運指](../../tests/curriculum.cjs)では第1島の最初の2打と3打目以降を分ける。ミスや難易度の切り替えで本来隠す指や位置が見えないか確認する。
- [世界の最後に結ぶ星座](../game/visuals.md#世界の最後に結ぶ星座)は[点灯](../../tests/observation-sky.cjs)と[成績](../../tests/results.cjs)を一緒に見る。各世界の末尾と一つ前の島を比較し、残り11・10・1・0打、誤打、中断再開と再挑戦で星の数を照合する。第30島の最後の「ん」は、最初の `n` で規定の2打分が進み、続けて `n` を打っても星が増えないことを確かめる。
- 第10島で光翼の完成と予告、第20島でことばの完成絵、第46島で終幕からの復帰を確認する。ノーマルをミスなしで終え、正確さ100%と★1が読み分けられるか、解放後もキーボと星座で数字や行き先が隠れないかを縦横で確かめる。
- [第4世界の分岐](../../tests/lower-branch.cjs)は第22島の直後と片方だけ完走した状態を使う。第24島を先に選んだ場合も、再読込で記録が残り、両方を終えてから第25島へ進めるか確認する。
- [音の検査](../../tests/equipped-audio.cjs)では「木の粒」の正誤の波形とコンボの節目を確認する。旧録画の装備と共有番号は[再生](../../tests/replay-outfit.cjs)と[符号の往復](../../tests/replay-link.cjs)で確認する。

### 島・数字・★上限を拡張するとき

- [固定IDの検査](../../tests/island-contract.cjs) は46島の順序、地図、保存と再読込、[進行表](../game/progression.md)の島名・規定打数を照合する。新しい島の追加と、既存の島を改訂して再履修する場合を区別し、記録を残す範囲と読み替える範囲を明示する。`game.js` の世界別の切り出し、前提条件、`romaji.lessons`、地図の高度・絵・ショートカット、結果と全クリア判定を一緒に確認する。未配置の出題も検出対象。
- 第31島以降の組の境界、連打、ヒントは[組表示の検査](../../tests/group-target.cjs)、左右の Shift は[両手の検査](../../tests/shift.cjs)、第38〜46島の記号と実際に打つ空白は[記号の検査](../../tests/symbol-course.cjs)で確認する。
- 第31〜34島は [数字段の検査](../../tests/digit-input.cjs) と [数字4島と軌道計算室の検査](../../tests/amber.cjs) で確認する。数字の入力には物理キーの位置を使い、テンキーと Shift 付きの数字は除外する。軌道計算室は [独立した処理](../../public/js/calculation.js) で12問を扱い、完走時だけドパを加算する。
- 島の上限は `islandCount × 3`。現行46島で★138。第46島クリアによる通信戦、★114による総合戦、全島クリアと全島★3の終幕は、それぞれ別の条件で試す。解放と終幕が重なったら、解放を閉じた直後に終幕が始まり、終幕を閉じてから成績を操作できることを[画面遷移の検査](../../tests/ending-flow.cjs)で確認する。旧記録の★が減っても、すでに記録した戦いは録画版の上限と出題条件で検証する。

### 打鍵の数と評価の数

たとえば「っつ」は `ttu` と `ttsu` で実打数が異なる。`round.combo` と打鍵の反応は実際の正解ごとに進む。`round.count`、残り打数、`ratedCombo` と `ratedBest` は規定綴り換算で進む。誤打でコンボは途切れるが、それまでの正解は失わない。旧録画に `typed` がなければ規定綴りを使う。

島の判定は [game.js](../../public/js/game.js) で、最後の一打を正解したときの `answer` → `complete` → `rating` の順で追う。再生とボス戦は `complete` の中で先に分岐し、島の採点には進まない。画面上で丸めた正確さは判定に使わない。

1. 第38〜46島では、ヒント前の一発正解が規定打数の60%以上で、かつ指定の記号ごとに一発正解が2回以上必要。どちらかが不足すれば★1。対象は [twin-world.js](../../public/js/twin-world.js) の `focus` で確認する。第46島では実際に打つ空白も含む。[飛び級チャレンジ](../../public/js/exam.js)の対象記号は各1回以上で、島の判定とは異なる。
2. 手順1で★1が確定しなかった場合と第1〜37島は、[レベル別の判定](../game/progression.md#とドパ)に従う。ノーマルは★1。★3はマスターで正確さ90%以上かつ規定1打平均2秒以内の場合に限る。ハードとマスターの★2判定では、一発正解に数える時間の違いに注意する。
3. 各島の最高値だけを合算する。ドパの計算は [dopa.js](../../public/js/dopa.js) の `reward` を参照。指ガイド練習とリプレイの獲得額はゼロで、島の★は買い物で減らない。

戦いは `bossReady` で判定する。指ガイド練習100打、12島後の200打、20島後の216打、30島後の物語431打を区別する。移行対象の旧戦200打は独立した保存枠を持つ。`bossScore` は規定打数、実働時間、誤打から算出する。中断などで参考点になれば自己ベストを更新しない。指ガイド練習は共通のベスト枠、それ以外は難易度別。録画は各戦の直近の記録で、最高得点の記録とは限らない。

### 録画リンクを検証するとき

架空の指ガイド練習を完走し、共有の説明を開いてリンクを作成する。別の隔離ブラウザへ全文を渡して、音付き・無音をそれぞれ選び、途中停止と完走の両方で保存が変わらないことを確認する。コピー失敗時の手動案内と実際の貼り付け成功を分けて記録する。

- HTTP(S) の配信から作成する。HTTPS で利用できる Clipboard API、同期コピー、手動コピーにはそれぞれ別の確認が必要。自動テストでコピー処理を置き換えた結果だけでは実クリップボードを確認できない。
- [端末内の録画](../../public/js/replay.js)の `v` と[リンク](../../public/js/replay-link.js)の形式番号を区別する。録画 v1〜4 は順にリンク形式 1〜3、4〜6、7〜9、10〜12 に対応する。各組の先頭2形式は通常の符号化と圧縮の候補で、短い方を使う。残る形式は出題を固定した総合戦と、v3 以降の通信戦で使う。各番号の対応は `encodeVersion` と `unpack` を対で確認する。
- v1・v2 は★120、v3・v4 は★138が上限。v1 は旧配分、v2 は成長段階の情報、v3 以降は新配分を使う。現行の v4 では鍵盤・相棒・打鍵音と外周の段階も復元する。旧録画と、再生側の装備が異なる場合の両方を[外観の検査](../../tests/replay-outfit.cjs)で確認する。
- コールサインは共有を開くたびに匿名から始める。旧6候補の番号と、前後64語ずつの組み合わせ4,096通りを区別する。候補の順序を変えると過去のリンクが別の名前になるため、旧リンクの受信と再生後の見出しまで照合する。未使用・範囲外の番号は拒否する。
- 呼び名の変更と匿名への切り替えで、前のリンクとQRが消えることを確認する。再作成時に呼び名として含めるのは選んだ番号だけ。別プレイヤーに選択を引き継がず、元の録画も更新しない。
- 登録名、残高、日付や累計日数はリンクに含めない。v4 では外周の段階から戦闘開始時の練習日数を推測できる。特に0〜2日は各日数に固有の段階がある。共通の紹介画像と実際の再生画面を区別する。
- 共有メニューは安全なコンテキストで Web Share API が使える場合に限る。自動検査は模擬呼び出しでURLだけを渡すこと、取消・拒否を確認する。実機でのメニュー表示や受け渡しの成否は別に記録する。
- [再生用QR](../../public/js/replay-qr.js) は明示操作時に端末内で描画する。URL全体がASCIIで858文字まで。バイトモード、誤り訂正L、最大20型。長い場合は切らずにコピーへ案内する。実機では余白を含めて読み取り、別画面で同じ戦いを再生できるか確認する。
- `#replay=` 以降はページ取得時にサーバーに送られない。リンクには出題、打鍵と時間、誤打などが含まれる。圧縮しても閲覧者を制限できない。検査報告にリンクや実データを貼らない。
- `replay-link.js` の上限はバイナリ24,576バイト、4,096イベント、時刻86,400,000ミリ秒。上限内でも受け渡し先で文字列が切れる可能性がある。受信時は形式と内容を検査し、URLから断片を取り除く。

## 依存と再現手順

- ゲームは [public/](../../public/) 内で完結する。画像は [assets](../../public/assets/)、表示規則は [css](../../public/css/)。[Three.js の同梱手順](../../vendor/README.md) と [ガラスの手の生成手順](../../hands/README.md) に従い、生成物 `vendor/three.min.js` と `wasm/glass.wasm.js` の由来を追う。
- `glass.js` が手の形状計算、`motion.js` が表示を担う。`performance.js` と `stress.js` の測定対象は [性能QA](performance.md) で確認する。平面の代替表示、WebGL 2 の描画、実機の体感は分けて記録する。
- **CPU単体比較**　v0.20.0 にあった上段の入力列の参照誤りは修正済み。[比較の確認手順](performance.md#cpuで両手を生成) と [72姿勢の検査](../../tests/hand-layout.cjs) を参照。測定時間は [手の一致検査](../../tests/hands.cjs) や [WebGL 回転時の画素寸法](../../tests/hand-rotation.cjs) の結果と分けて記録する。
- 基本検査は [リリース手順](../DEPLOYMENT.md#リリース手順) にあるコマンドで行う。Chrome の短時間版と全件版は [一括検査](../../scripts/browser.py) で選べる。WebGL は [tests/hands.html](../../tests/hands.html) をブラウザで開く。[tests/whale.html](../../tests/whale.html) は描画検査の補助ページ。Chrome を必要とする検査は、対応する起動方法を各ファイル冒頭で確認する。

リポジトリのルートから、目的に応じて実行する例。

```sh
python3 tests/ci.py Suites.test_index
node tests/spelling.cjs
node tests/symbol-course.cjs
node tests/practice-days.cjs
node tests/reading-layout.cjs
READING_FLAT=1 node tests/reading-layout.cjs
node tests/replay-share.cjs
node tests/replay-qr.cjs
node tests/profile-conflict.cjs
```

**報告の単位**　版、起動方法、画面寸法・向き、入力条件、架空の開始状態、操作、期待と実際、繰り返し回数を記す。コードから読める条件は「実装確認」、実行した環境と結果は「再現確認」、原因の推定は「仮説」、試せなかった条件は「未確認」とする。Chrome の画面寸法エミュレーションでは iPad Safari の物理キー、音声開始、クリップボード、保存の継続性は確定できない。
