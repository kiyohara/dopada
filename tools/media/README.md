# 3D・音声・画像の制作環境

制作や解析が必要な worktree だけで使う。ゲームの起動、配信、通常の開発スクリプトには不要。
試聴音源や中間ファイルは `public/` の外に置く。音を本編に入れるのは試聴・採用後に限る。

## 準備

Python 3.13 と uv を使う。リポジトリ直下で、worktree ごとに初回と依存変更後に同期する。
pyenv を使っている場合は `pyenv which python3` が指す Python 3.13 を指定できる。

```sh
uv sync --project tools/media --locked --no-python-downloads --python "$(pyenv which python3)"
uv run --project tools/media --locked --no-python-downloads python -c 'import numpy, scipy, soundfile, matplotlib, PIL, trimesh'
```

pyenv を使わない場合は `--python python3.13` と指定する。
`pyproject.toml` と `uv.lock` を共有し、生成された `.venv/` はコピーしない。
同期後は `tools/media/.venv/bin/python` でも実行できる。
画面のない環境でグラフを保存するときは `MPLBACKEND=Agg` を指定する。

## 外部ツールの確認

Blender は内蔵 Python で動く。モデルの生成は Blender の `bpy`、
書き出した GLB の検査は制作環境の trimesh で行える。
macOS の DMG 版では、次のようにアプリ内の実行ファイルを直接呼べる。

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
  --python-exit-code 1 --python-expr 'import bpy; print(bpy.app.version_string)'
ffprobe -version
ffmpeg -hide_banner -f lavfi -i 'sine=frequency=1000:sample_rate=48000:duration=2' \
  -af 'ebur128=peak=true' -f null -
```

最後のコマンドは 2 秒の試験信号を再生せずに解析する。音量とピークが末尾に表示される。
