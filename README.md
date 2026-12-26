# DOPADA

[公開版を開く](https://kiyohara.github.io/dopada/) · [公開版のQRコード](docs/dopada-qr.png) · [ローカル起動用のファイル](public/index.html)

**初見のUIを評価する方へ**　ここで読むのを止め、マニュアルや画面見本を見ていない独立したセッションで、空のブラウザプロファイルからゲームを開いてください。最初に何を選び、どこで迷ったかを記録してから、説明と照合します。

独立評価の依頼者は [QA の起動と受け渡し](docs/qa/README.md) を参照してください。

## 遊ぶ

DOPADA は物理キーボードを使うタッチタイピングゲームです。左右の人さし指を F と J に置き、画面のガイドを追って最初の島に挑戦しましょう。5つの世界、30の島で英字の打ち分けから日本語の文章入力まで練習できます。

主な対象は物理キーボードを接続した iPad の Safari です。記録はブラウザに保存されます。アリーナの録画リンクを知る人は誰でもそのプレイを再生できます。リンクの取り扱いにご注意ください。

| 知りたいこと | v0.21.0 を基準にしたガイド |
| --- | --- |
| 始め方、ヒント、再挑戦、録画の扱い | [操作マニュアル](docs/game/manual.md) |
| 次に開く島、練習内容、★と報酬 | [進行と解放条件](docs/game/progression.md) |
| 誰のどんな練習を助けるか | [ゲームの考え方](docs/game/concept.md) |
| 画面の見方と演出の意図 | [ビジュアル](docs/game/visuals.md) · [サウンド](docs/game/audio.md) |
| 今後の候補と検証したい仮説 | [構想と計画](docs/game/roadmap.md) |

## 開発と検証

手元ではリポジトリの [public/index.html](public/index.html) をブラウザで直接開けます。ゲームの起動にビルドは不要です。端末間で録画リンクを試す場合は [配信手順](docs/DEPLOYMENT.md) を参照してください。

- **挙動を調べる**　[実装とテストの対応](docs/qa/implementation.md) から担当コードと再現方法を探します。
- **負荷を比べる**　[計測条件と解釈](docs/qa/performance.md) を確認します。
- **変更する**　[開発ルール](AGENTS.md) と [代表への頼み方](docs/development/README.md)、[担当・統合の手順](docs/development/ORCHESTRATION.md) を確認します。ゲームの配信対象は [public/](public/) です。GitHub 上ではリポジトリ全体と履歴が公開されます。
- **経緯を調べる**　[資料台帳と試作の変遷](docs/qa/coverage.md) から過去の画面、開発手順、レビュー実験をたどれます。
