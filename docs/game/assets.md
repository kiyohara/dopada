# 画像の来歴と利用条件

[画面と演出](visuals.md) で見た絵を更新するときは、まず配信範囲と参照元を確認する。[Pages の設定](../../.github/workflows/pages.yml) は `public/` 全体を配信する。画面から参照されていない画像も含まれる。`docs/` の図版もリポジトリから閲覧できるため、同じ基準で点検する。

## 配信範囲と公開判断

v0.21.0 の `public/` は110ファイル。うち `assets/` は44点（SVG 41、PNG 3）。[参照検査](../../scripts/pages.py) で25点を直接参照、18点を完成語から動的に参照し、残り1点が未使用候補だった。SVG の外部リンク・埋め込み画像・スクリプトは検出されなかった。QR の配信用と案内用は同一。試作と画面例は Pages の配信範囲外だが、Git に含めればリポジトリから閲覧できる。

**次回公開は旧背景2点の確認まで保留。** 同じファイルが配信済みでも、新しい公開や別用途での利用可否は別途判断する。使用条件の根拠と来歴情報を含めて配信する可否を確認してから、継続・差し替え・配信範囲の変更を決める。未使用の `islands.png` も成果物に入る。未使用という理由だけで削除したり、画像やメタデータを加工したりしない。

## 旧背景の PNG

| [配信用画像](../../public/assets/) | 収録時の用途 | 現在の参照 |
| --- | --- | --- |
| [islands.png](../../public/assets/islands.png) | 試作第2号の島々 | 現行の HTML・CSS・JS には参照が見当たらない。地図の空と島は下表の SVG で描く。 |
| [ruins.png](../../public/assets/ruins.png) | 試作第3号の浮遊遺跡 | [game.css](../../public/css/game.css) の `#cinema`。3Dショーで暗いグラデーションの奥に敷く。 |

両方とも 1536 × 1024 で、試作時の収録内容と一致する。画像に埋め込まれた来歴情報（C2PA）には、生成に使ったソフトとして ChatGPT、生成方法として `trainedAlgorithmicMedia` の記載がある。画像ごとの識別子や処理時刻も含む。来歴の署名は未検証。

基準版と照合するには `git diff --exit-code v0.21.0 -- public/assets/islands.png public/assets/ruins.png` を使う。両方とも PNG の付加チャンクは来歴を収める `caBX`。差分がなければ内容と付加情報が一致する。許諾の根拠は別に必要になる。

**公開前の確認事項**　生成時の利用条件、加工や再配布の許諾範囲は画像とリポジトリだけでは確定できない。配信を続ける場合も、適用される条件と付随情報を残す可否を確認する。確認できない場合は対象を明示し、配信を保留して差し替えや配信範囲の変更を検討する。原本の来歴情報は無断で取り除かない。

## ゲーム用の絵

[public/assets/](../../public/assets/) の SVG 41枚は各機能の実装とともに収録したベクター図版。図形、色、グラデーションは各ファイルで編集できる。画像の単独配布や別作品への転用に関する一括の許諾は確認できていない。[Three.js の MIT ライセンス](../../vendor/README.md) は描画ライブラリに関するもの。

| 用途 | 画像と参照元 | 更新時の照合 |
| --- | --- | --- |
| 空と島 | [ascent-art.css](../../public/css/ascent-art.css) の `ascent-sky.svg`、`ascent-orbit.svg`、`ascent-islands.svg`、`practice-islands.svg`、`twin-bridge.svg`、`romaji-*-island.svg`。続く [voyage-isles.css](../../public/css/voyage-isles.css) の `voyage-isles.svg`、[amber.css](../../public/css/amber.css) の `amber-world.svg` と `amber-31.svg`〜`amber-34.svg` | 1〜10島と21〜30島は各5列2段、11〜14島は2列2段、15〜20島と31〜34島は個別。各コマを `data-isle` と照合し、縮小時や未解放時も確認する。橋の絵は達成時にも使う。 |
| 完成した語 | [romaji.js](../../public/js/romaji.js) の `art` が綴りを小文字にして `romaji-〈綴り〉.svg` を組み立てる | `illustrated` が対象。2文字の12語と3文字の先頭6語で計18枚。語順の変更時も、先読み・完成時・結果一覧で同じ絵になるか見る。 |
| 仲間と解放 | [game.js](../../public/js/game.js) の `prizes` 、`evolvedForm` と `finalForm`。飛龍は `dragon.svg` → `dragon-crown.svg` → `dragon-iii.svg`、クジラは `whale.svg` → `whale-crown.svg` → `whale-iii.svg`、マンタは `manta-azure.svg` → `manta.svg` → `manta-iii.svg`。ほかに `unlock-rainbow.svg`、`unlock-disco.svg`、`unlock-fireworks.svg` | 解放時、コレクション、WebGL を使えないときの静止画で、進化段階と名前を合わせる。 |
| アリーナ | `eclipse.svg` を [index.html](../../public/index.html) と [boss.css](../../public/css/boss.css) で使用 | 入口、戦闘、結果と [幕ごとの演出](../../public/js/boss-art.js) を見比べる。 |
| 所持数 | [wallet.css](../../public/css/wallet.css) の `star-medal.svg` と `dopa-coin.svg` | 狭い画面でも星とドパを区別できるか確認する。 |

空の2枚は外枠の幅と高さをともに `100%` にして、内側の SVG に `viewBox` を指定している。縦長の地図でも天体がゆがまないか、空の境目にすき間が出ないかを見る。ロゴ、手、相棒、仲間の立体モデルは [コードから描く素材](visuals.md#素材の参照元と更新) も確認する。

## 画面例と案内用画像

- **画面例**　[media/](media/) の地図・通常練習・日本語練習・飛行・成績の5枚は、架空のデータで撮影した v0.20.0 の説明用 WebP。ゲーム領域だけを収め、文字を目視し、EXIF・XMP などの付加データがないことを確認した。地図の決定キー表示など、撮影後の変更は含まない。
- **過去の資料**　[試作と計測の記録](../qa/coverage.md) が参照する `prototype-*.png`、`hand-*.png`、[旧図版](../archive/) は当時の表示を比較するために残す。再掲する場合は個別に来歴と掲載条件を確認する。
- **公開版 QR**　[案内用](../dopada-qr.png) と [ゲーム内](../../public/assets/dopada-qr.png) は同じ公開先を示す同一の画像。公開先の案内に使う。[更新手順](visuals.md#図版を差し替えるとき) に従い、読み取り先と表示を確かめる。

## 追加・差し替えの手順

1. 制作方法、出典、利用できる範囲、必要な表示、加工・再配布の条件とその根拠をこの台帳に追記する。根拠を公開できない場合は確認状況だけを残し、未確認の条件を明記する。
2. 画面内の文字とファイル名を目視する。画像のメタデータ、埋め込み画像、SVG のコメント・外部参照も調べる。履歴に残る途中版も対象にし、個人や端末に結び付く情報、実際のプレイ記録、検査ログを混ぜない。
3. `git grep` で画像名と参照元を探し、動的に名前を作る箇所も照合する。SVG は `viewBox`、透過、参照先の ID、画像は寸法と容量を点検する。画面例の更新時は版、説明、代替文も合わせる。
4. リポジトリ直下で `python3 scripts/pages.py` を実行する。直接起動とサブパス配信の両方で該当画面を開き、縦横・狭幅・軽量表示を確認する。
