"""public/ の参照先と JavaScript を検査する。--verify で公開版の内容も照合する。"""
import argparse
from pathlib import Path
import re
import subprocess
from urllib.parse import quote, unquote, urlsplit

PUBLIC = Path(__file__).resolve().parents[1] / "public"
URL = "https://kiyohara.github.io/dopada/"


def site_files(public=PUBLIC):
    if not public.is_dir() or public.is_symlink():
        raise SystemExit("public/ ディレクトリを確認してください")
    files = {}
    for path in sorted(public.rglob("*")):
        relative = path.relative_to(public)
        if path.is_symlink():
            raise SystemExit(f"公開ディレクトリ内のリンク {relative}")
        if path.is_file() and not any(part.startswith(".") for part in relative.parts):
            files[relative.as_posix()] = path
    return files


def check(files):
    if "index.html" not in files:
        raise SystemExit("public/index.html がありません")
    for name, path in files.items():
        if path.suffix == ".js":
            subprocess.run(["node", "--check", path], check=True)
        if path.suffix not in {".html", ".css"}:
            continue
        text = path.read_text(encoding="utf-8")
        links = re.findall(r"""\b(?:src|href)\s*=\s*["']([^"']+)["']""", text)
        links += re.findall(r"url\(([^)]+)\)", text)
        for link in links:
            target = urlsplit(link.strip(" \"'"))
            if target.scheme or target.netloc or not target.path:
                continue
            resolved = (path.parent / unquote(target.path)).resolve()
            if not resolved.is_relative_to(PUBLIC) or resolved.relative_to(PUBLIC).as_posix() not in files:
                raise SystemExit(f"公開先にない参照 {name} → {link}")
    print(f"public/ の {len(files)} ファイルを確認しました")


def verify(files):
    for name, path in files.items():
        url = URL + ("" if name == "index.html" else quote(name))
        data = subprocess.check_output(["curl", "-fsS", "--max-time", "30", "--retry", "2", url])
        if data != path.read_bytes():
            raise SystemExit("配信内容が一致しません " + name)
    print(URL, "全ファイル一致")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true", help="公開URLと作業中の public/ を照合する")
    args = parser.parse_args()
    files = site_files()
    check(files)
    if args.verify:
        verify(files)
