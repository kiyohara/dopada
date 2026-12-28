"""public/ の参照先と JavaScript を検査する。--verify で公開版の内容も照合する。"""
import argparse
from html.parser import HTMLParser
import json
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


def script_assets(path):
    text = path.read_text(encoding="utf-8")
    # JS の相対 URL は HTML を基準に解決する。連結で作る語の絵は実際の先読みを使う。
    for match in re.finditer(r"""(["'`])((?:\./)?assets/[^"'`\r\n]*)\1""", text):
        link = match[2]
        if path.name == "romaji.js" and link == "assets/romaji-":
            continue
        yield link
    if path.name == "romaji.js":
        probe = Path(__file__).with_name("romaji-assets.cjs")
        yield from json.loads(subprocess.check_output(["node", probe, path]))


class PreviewImages(HTMLParser):
    """リンクカードの画像も配信対象と照合。録画情報や任意の外部URLは許さない。"""

    def __init__(self):
        super().__init__()
        self.images = {}

    def handle_starttag(self, tag, attrs):
        if tag != "meta":
            return
        properties = dict(attrs)
        name = properties.get("property") or properties.get("name")
        if name in {"og:image", "twitter:image"}:
            if name in self.images:
                raise SystemExit("共有画像の重複 " + name)
            self.images[name] = properties.get("content")


def references(files):
    root = files["index.html"].parent
    used = set()
    for name, path in files.items():
        if path.suffix in {".html", ".css"}:
            text = path.read_text(encoding="utf-8")
            links = re.findall(r"""\b(?:src|href)\s*=\s*["']([^"']+)["']""", text)
            if name == "index.html":
                parser = PreviewImages()
                parser.feed(text)
                if parser.images:
                    cover = "assets/replay-cover.png"
                    if parser.images != {"og:image": URL + cover, "twitter:image": URL + cover}:
                        raise SystemExit("共有画像は公開版の固定画像だけを指定してください")
                    links.append(cover)
            links += re.findall(r"url\(([^)]+)\)", text)
            base = path.parent
        elif name.startswith("js/") and path.suffix == ".js":
            links = script_assets(path)
            base = root
        else:
            continue
        for link in links:
            target = urlsplit(link.strip(" \"'"))
            if target.scheme or target.netloc or not target.path:
                continue
            resolved = (base / unquote(target.path)).resolve()
            if not resolved.is_relative_to(root) or resolved.relative_to(root).as_posix() not in files:
                raise SystemExit(f"公開先にない参照 {name} → {link}")
            used.add(resolved.relative_to(root).as_posix())
    return used


def check(files):
    if "index.html" not in files:
        raise SystemExit("public/index.html がありません")
    for path in files.values():
        if path.suffix == ".js":
            subprocess.run(["node", "--check", path], check=True)
    used = references(files)
    for name in sorted(set(files) - used):
        if name.startswith("assets/"):
            print("未使用候補（要確認）", name)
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
