# ガラスの手を実験する

[glass.rs](glass.rs) は [JavaScript版](../glass.js) の `createJsHands` と同じ入力から両手のメッシュを作る。関節角度を決める `digit`、断面をつないで面を張る `tube`、左右の手を組み立てる `hand` の順に見比べられる。

## ビルドとテスト

ゲームを開くときは同梱の `glass.wasm.js` を使う。開発時に Rust を変更した場合は、リポジトリのルートから次を実行する。手元に Docker と Node.js があれば、Mac 側に Rust を入れずに再ビルドできる。

```sh
docker run --rm -v "$PWD/hands:/hands" -w /hands rust:1.98-trixie \
  sh -ec 'rustup target add wasm32-unknown-unknown && ./build.sh'
node hands/check.cjs
```

Rust の wasm32-unknown-unknown ターゲットが既にある環境では `./hands/build.sh` を直接実行する。ビルドには rustc とシェル標準のツールを使用。外部クレートは使っていない。生成した Wasm を Base64 で JavaScript に格納し、Mac で index.html を直接開く場合にも読み込めるようにしている。

一致テストは18キーそれぞれで7姿勢を作り、全三角形の頂点番号の一致と、位置・法線・材質の差が 0.00001 以下であることを確認する。手の形を変えたときは両方の実装を更新する。断面や分割数を変えるときは、頂点・インデックス配列の長さと計測ラボの頂点数表示も合わせる。

## 処理の境界

- [motion.js](../motion.js) がキーボード上の位置を読み取る。[glass.js](../glass.js) で指の伸び、持ち上げ、押し込みを計算し、姿勢が変わったときだけ選択中のエンジンを呼ぶ。
- Rust 側はホーム位置の8キーを f64 の配列で受け取る。押す指の番号、移動量、姿勢を渡して、両手を一度の呼び出しで作る。位置と法線は f64 で計算し、WebGL 用に材質と一緒に f32 で格納する。
- 頂点の Float32Array と三角形の Uint16Array は Wasm メモリを直接参照する。出力は次の呼び出しで上書きされる。GPU への転送とシェーダーは JavaScript 版と共通。
- [performance.js](../performance.js) の単体比較では、静止区間のキャッシュを通さず、すべての姿勢を生成する。プレイ中の計測には、キャッシュで省略した回数を含めない。

実験例として、`digit` の曲げ角の二分探索を両方で10回から6回に変え、再ビルドして比較する。指の曲がり具合と処理時間にどれくらい差が出るだろう。片方だけ変更した場合に一致テストが違いを検出するかも確かめられる。
