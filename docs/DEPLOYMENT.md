# DOPADA の公開と更新

[公開版](https://kiyohara.github.io/dopada/) ／ [友だちに見せるQRコード](dopada-qr.png) ／ [GitHub Actions](https://github.com/kiyohara/dopada/actions/workflows/pages.yml)

## 開発から公開まで

開発用の `main` と必要に応じた作業ブランチを同じリポジトリで管理する。ゲームは [public/](../public/) 内で直接開発する。Mac で開くファイルは [public/index.html](../public/index.html)。[iPad 用のプレビュー](../ipad.command) と GitHub Pages も同じディレクトリを配信する。

| 操作 | 自動テスト | 公開 |
| --- | --- | --- |
| `main` 宛てのプルリクエスト | 実行 | 変更なし |
| `main` への push | 実行 | 変更なし |
| `main` の履歴上のコミットに `vX.Y.Z` タグを付けて push | 実行 | 成功後に更新 |
| 既存のリリースタグを指定して手動実行 | 実行 | 成功後にその版を再公開 |

[ワークフロー](../.github/workflows/pages.yml) は数値3つのタグを対象とし、`git merge-base --is-ancestor` で `main` に含まれるコミットか確認する。テスト後に `public/` の内容だけを Pages 用の成果物として送る。HTML からの参照は `/dopada/` のようなサブパスとファイルの直接起動に対応できるよう相対パスで書く。

GitHub の [Pages 設定](https://github.com/kiyohara/dopada/settings/pages) の公開元は GitHub Actions。`github-pages` 環境では `v*` タグからのデプロイを許可する。[GitHub Pages のワークフローの仕組み](https://docs.github.com/ja/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)も参照。旧 `gh-pages` ブランチには移行前の配信履歴を残す。今後は更新しない。

リポジトリ自体は公開されており、`public/` の外にあるソース、資料、Git 履歴も GitHub から閲覧できる。個人のプレイ記録や認証情報はコミットしない。

**公開時の必須ルール**　[開発ルール](../AGENTS.md)に従い、利用者本人と子供の情報を公開しない。通常の Git 設定で記録する本人の author 情報と同じ本人の committer 情報は例外とする。push する全コミットの差分・メッセージ、CI に出る内容、添付・生成物のメタデータを確認する。確認できないものは公開しない。

## iPad で複数の開発版を比べる

1. Mac と iPad を同じ信頼できる Wi-Fi につなぐ。[ipad-all.command](../ipad-all.command) を Finder でダブルクリックする。
2. Mac のブラウザに開いた一覧の上部にある QR コードを iPad で読み取る。個別の QR コードから直接ゲームを開くこともできる。一覧はブランチ名、短いコミット ID、`public/` の未コミット変更の有無を再読み込み時に表示する。
3. 一覧で環境を選び、別の環境を試すときは Safari で戻る。開発中のファイル変更や追加はゲームを再読み込みすると反映される。配信を終えるときは起動したターミナルで control + C を押す。

| 担当 | ポート | worktree 内の設定 |
| --- | --- | --- |
| 統合版 | 8791 | 元の作業フォルダ。設定不要 |
| ゲームデザイン | 8792 | `git config --worktree dopada.preview game-design` |
| パフォーマンス | 8793 | `git config --worktree dopada.preview performance` |
| グラフィックデザイン | 8794 | `git config --worktree dopada.preview graphic-design` |
| サウンドデザイン | 8795 | `git config --worktree dopada.preview sound-design` |

担当は初回だけ各専用 worktree で設定する。`git config --get extensions.worktreeConfig` が有効なリポジトリで使う。ブランチ名を変えてもポートは変わらない。worktree を作り直す場合は旧担当の設定を `git config --worktree --unset dopada.preview` で外すか、旧 worktree を整理してから新しい場所で設定する。未登録の追加 worktree は一括配信に含まれない。

- `./ipad.command --list` で配信中の URL を確認する。`./ipad.command` は現在の環境だけ、`./ipad.command --all` は登録した全環境をブラウザを開かずに起動する。使用中のポートがあると起動を中止する。配信中の版はそのまま再利用する。他の担当の配信を終了しない。
- URL は起動ごとに変わる。一覧の URL を知る人はすべての配信先を開けるので、公開しない。記録は同じブラウザでも IP アドレスやポートごとに分かれる。ブランチを切り替えても同じ接続先なら記録を共有する。
- QR コードは Mac 上の Swift と Core Image で生成する。生成できない場合はターミナルに表示された URL を使う。プレビュー用の一覧や QR コードは GitHub Pages の配信対象に含めない。
- 自動テスト用の `--local` はループバックの空きポートのみを使う。Wi-Fi 配信の一覧には表示されない。

### 単体の試作を比べる

担当から受け取った**完全なコミット SHA** と内容を確認する。`prototypes/wave25/index.html` などの単体 HTML が対象。意図しない転送やリンク、外部依存、個人情報がないことを先に点検する。配信先の制限だけで未確認のコードを安全にはできない。

```sh
./ipad.command --local --prototype wave25="$sha25" --prototype wave26="$sha26"
```

変数には確認した SHA を設定する。同じ形式で `wave27`、`wave28`、`wave28-sound`、`wave29` も指定できる。まずこの Mac のみで確認し、終了後、信頼できる Wi-Fi で試すときは `--local` を `--open` に置き換える。表示した一覧の QR を iPad で読み取る。試作からはブラウザの「戻る」で一覧に戻る。

試作は専用の空きポートを使い、通常の一覧と `--list` には載せない。起動時のファイルだけをメモリに保持し、ブランチの切り替えや本編への取り込みは不要。外部の読み込みと永続保存を制限するので、スクリプト、スタイル、絵や音は HTML 内で完結させる。リンクは非公開で扱い、比較を終えたら試作用ターミナルで control + C を押す。

## リリース手順

**公開前の確認事項**　[配信範囲と公開判断](game/assets.md#配信範囲と公開判断) に従い、旧背景の PNG 2点が配信対象から外れ、ショーの新背景が表示されることを確認する。疑義があれば公開を保留する。保留中は公開リポジトリへの送信、リリースタグの作成、手動配信を行わない。下記のローカル検査は実施できる。

リポジトリのルートで実行する。テストには Node.js と Python 3.9 以降、配信確認には curl を使う。

```sh
python3 scripts/pages.py
python3 tests/preview.py
python3 tests/development.py
python3 tests/coordination.py
python3 tests/qa.py
python3 tests/ci.py
node tests/hands.cjs
node tests/flight.cjs
node tests/replay-link.cjs
node tests/score.cjs
node tests/spelling.cjs
node tests/tone-contract.cjs
```

[CI](../.github/workflows/pages.yml) では上記を実行する。手の形状に加え、飛行姿勢、録画リンクの往復、採点、別綴り、打鍵音の商品と音源の対応を Chrome なしで検査する。[QA の検査](../tests/qa.py) は架空の報告を使い、外部サービスを呼び出さない。

[配信ファイル検査](../scripts/pages.py) は HTML・CSS の参照、`public/js/` にある引用符付きの `assets/` パスをたどる。語の絵は[先読み処理を実行](../scripts/romaji-assets.cjs)して組み立て後の名前を列挙する。参照切れは失敗、参照の見つからない素材は確認候補とし自動削除しない。コメントや動的な式を一般に解析する仕組みではないため、新しい組み立て方を導入する際は列挙方法と[欠落テスト](../tests/ci.py)も追加する。

### Chrome での回帰検査

macOS または Linux で、手元の Chrome を使って[検査を順番に実行](../scripts/browser.py)する。標準の Mac 版か PATH 上の `google-chrome` を使う。別の場所なら環境変数 `CHROME_BIN` に実行ファイルを指定する。

```sh
python3 scripts/browser.py smoke
python3 scripts/browser.py release
python3 scripts/browser.py all --list
python3 scripts/browser.py all
```

タグからの公開では、`release` が成功してから Pages 用のファイルを梱包する。短時間版に加えて30島と旧記録、キー操作、位置復元と競合、成績、購入、録画を検査する。Chrome が見つからない場合も失敗として扱う。タグを作る前に同じコミットで手元の `release` と全件版を確認する。個別の検査名は `python3 scripts/browser.py release --list` で確認できる。

短時間版は別綴りでの入力と再開・アリーナ・地図の移動を検査する。全件版は `tests/*.cjs` から上の Node 専用6件を除いて自動列挙し、クジラのブラウザ検査も有効にする。実データを使わず、個別検査向けの地図URLや画像出力の環境変数は引き継がない。1件ずつ上限180秒（`--timeout 秒数` で調整）で実行し、失敗があれば最後に一覧を出して非ゼロで終了する。再現時は該当のファイルを単独で実行する。実機での確認と HTML の検査は別に行う。

Chrome や Safari で描画も確認するときは [tests/hands.html](../tests/hands.html) を開く。ゲームの動作確認では最初の島で F と J を24回打ち、再読み込みしても★が残るかを確認する。

公開するコミットを `main` に統合して push した後、対象を選ぶ。例ではリモートの `main` の先頭を使う。過去の版を選ぶ場合は `rev` にそのコミットIDを指定する。

```sh
git fetch origin main --tags
rev=$(git rev-parse origin/main)
git show --stat "$rev"
git merge-base --is-ancestor "$rev" origin/main
```

対象の SHA と main のテスト結果を [Actions](https://github.com/kiyohara/dopada/actions/workflows/pages.yml) で照合する。ローカルとリモートで未使用の版番号を選び、同じ SHA に注釈付きタグを作る。次の例では `vX.Y.Z` を承認された版番号に置き換える。照合に失敗したら送信しない。

```sh
tag=vX.Y.Z
if printf '%s\n' "$tag" | grep -Eq '^v[0-9]+[.][0-9]+[.][0-9]+$' &&
   git merge-base --is-ancestor "$rev" origin/main &&
   ! git show-ref --verify --quiet "refs/tags/$tag" &&
   remote_tag=$(git ls-remote --refs origin "refs/tags/$tag") &&
   test -z "$remote_tag"
then
  git tag -a "$tag" "$rev" -m "DOPADA $tag" &&
    git -c push.followTags=false push origin "refs/tags/$tag"
fi
```

[実行結果](https://github.com/kiyohara/dopada/actions/workflows/pages.yml) で test と deploy の成功を確認する。手元の `public/` が公開対象と一致していれば `python3 scripts/pages.py --verify` で配信ファイルを照合できる。共有作業中の未コミット変更やキャッシュによる差分にも注意する。

## 切り戻し

Actions 移行後に作成した公開済みのタグを指定する。GitHub CLI で次を実行すると、そのタグのワークフローが再度実行される。既存タグや `main` の巻き戻しは不要。

```sh
gh workflow run pages.yml --ref v0.7.0
```

## 友だちに試してもらう

物理キーボードをつないで「挑戦する」→「ノーマル」を選ぶ。名前は「プレイヤー1」のままで遊べる。ニックネームと進み具合はブラウザ内に保存される。同じ端末・ブラウザを共有する場合はプレイヤーを切り替える。自宅内の試用URLから公開版に記録は自動で移らない。

プレイ中に打鍵を自動送信する機能はない。アリーナの「共有」で作る録画リンクには出題・打鍵・誤打や時間の情報が含まれ、リンクを知る人が再生できる。ゲーム内の公開版QRと録画リンクは用途が異なる。試遊の報告には実際の録画リンクを貼らず、架空の入力で再現できる手順を書く。

初見の操作を観察するときは、説明やマニュアルを先に渡さない。独立したセッションで試した後、どの操作で迷ったかを画面上の要素とともに整理する。[実装とテストの対応](qa/implementation.md) で確認範囲を切り分ける。
