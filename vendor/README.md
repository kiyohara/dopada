# Three.js

[Three.js r180](https://www.npmjs.com/package/three/v/0.180.0) を同梱。MIT ライセンスの全文は `public/vendor/three.min.js` の先頭にある。ゲームは外部への通信やビルドなしで動作する。

`file://` でも使えるように、公式パッケージの `build/three.cjs` を関数で包んで `THREE` を公開し、[Terser 5.44.1](https://www.npmjs.com/package/terser/v/5.44.1) で圧縮した。Terser は配信対象に含めない。

## 同梱ファイルの再生成

Node.js でリポジトリのルートから実行する。作業用の空ディレクトリに npm のアーカイブを展開し、ライブラリ本体を更新する。

```sh
work=$(mktemp -d)
mkdir "$work/three" "$work/terser"
npm pack --ignore-scripts --pack-destination "$work" three@0.180.0 terser@5.44.1
tar -xzf "$work/three-0.180.0.tgz" --strip-components=1 -C "$work/three" package/build/three.cjs package/LICENSE
tar -xzf "$work/terser-5.44.1.tgz" --strip-components=1 -C "$work/terser" package/dist/bundle.min.js
node vendor/pack.cjs "$work/three" "$work/terser"
```
