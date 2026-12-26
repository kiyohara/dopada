# Three.js

[Three.js r180](https://www.npmjs.com/package/three/v/0.180.0) を同梱。MIT ライセンスの全文は `public/vendor/three.min.js` の先頭にある。ゲームは外部への通信やビルドなしで動作する。

`file://` でも使えるように、公式パッケージの `build/three.cjs` を関数で包んで `THREE` を公開し、[Terser 5.44.1](https://www.npmjs.com/package/terser/v/5.44.1) で圧縮した。Terser は配信対象に含めない。

## 通常の確認

リポジトリのルートで `node scripts/generated.cjs` を実行する。通信・再圧縮なしで [圧縮処理](pack.cjs) と同梱 JS の SHA-256、先頭の版表示、MIT 許諾文の全文、実行時の `THREE.REVISION` を照合する。[手の生成物](../hands/README.md)も同時に確認する。固定値による検査では npm の原本から再生成できるかまでは分からない。

## 原本との照合

信頼できる展開済みパッケージがある場合は、次の取得手順を省略する。Three.js は `package.json`、`build/three.cjs`、`LICENSE`、Terser は `package.json`、`dist/bundle.min.js` が必要。両方の名前と版を確認してから圧縮し、原本の許諾文を含む全バイトを比較する。`--check` はファイルを更新しない。原本が用意できない場合は再現未確認と記録する。

Node.js でリポジトリのルートから実行する。以下の取得にはネットワークを使う。

```sh
work=$(mktemp -d)
mkdir "$work/three" "$work/terser"
npm pack --ignore-scripts --pack-destination "$work" three@0.180.0 terser@5.44.1
tar -xzf "$work/three-0.180.0.tgz" --strip-components=1 -C "$work/three" package/package.json package/build/three.cjs package/LICENSE
tar -xzf "$work/terser-5.44.1.tgz" --strip-components=1 -C "$work/terser" package/package.json package/dist/bundle.min.js
node vendor/pack.cjs --check "$work/three" "$work/terser"
```

## 意図した更新

版の変更時は両パッケージの名前・版、許諾文と利用条件を確認し、圧縮処理と手順を合わせる。上記の最後のコマンドから `--check` を外したときだけ同梱ファイルを生成する。再度 `--check` で一致を確認し、`node tests/flight.cjs` とブラウザでの描画検査を行う。差分を確認してから [固定値](../scripts/generated.cjs) と版の期待値を更新する。

```sh
shasum -a 256 vendor/pack.cjs public/vendor/three.min.js "$work/three/LICENSE"
node scripts/generated.cjs
python3 tests/ci.py
```
