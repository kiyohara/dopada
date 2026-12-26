"""同じ Wi-Fi の iPad に、本編の public/ または指定した単体試作を別々に配信する。"""
import argparse
from contextlib import ExitStack
import errno
from html import escape
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import secrets
import signal
import subprocess
import sys
from threading import Thread
from urllib.parse import unquote, urlsplit

from .pages import site_files
from .roles import CHIEFS as ROLES

ROOT = Path(__file__).resolve().parents[1]


def git(root, *args):
    result = subprocess.run(["git", "--no-optional-locks", "-C", root, *args],
                            capture_output=True, text=True)
    return result.stdout.rstrip("\n") if result.returncode == 0 else ""


def worktrees():
    # Git の一覧の先頭は元の作業フォルダ。追加分は担当を登録したものだけ扱う。
    records = git(ROOT, "worktree", "list", "--porcelain", "-z")
    paths = [Path(s[9:]).resolve() for s in records.split("\0") if s.startswith("worktree ")]
    if not paths:
        return {"main": ROOT}
    found = {"main": paths[0]}
    for path in paths[1:]:
        if not path.is_dir():
            continue
        role = git(path, "config", "--worktree", "--get", "dopada.preview")
        if not role:
            continue
        if role not in ROLES or role in found:
            sys.exit(f"dopada.preview の担当が不明または重複しています。{path} ({role})")
        found[role] = path
    return {role: found[role] for role in ROLES if role in found}


def revision(root):
    branch = git(root, "branch", "--show-current") or "detached"
    commit = git(root, "rev-parse", "--short", "HEAD") or "—"
    dirty = git(root, "status", "--porcelain", "--", "public")
    return f"{branch} · {commit}" + (" · 変更あり" if dirty else "")


def wifi_address():
    ports = subprocess.check_output(["/usr/sbin/networksetup", "-listallhardwareports"], text=True)
    match = re.search(r"Wi-Fi[^\n]*\n[^\n]*?\b(en\d+)\b", ports)
    if match:
        return subprocess.check_output(["/usr/sbin/ipconfig", "getifaddr", match[1]], text=True).strip()


def qr_codes(urls):
    # URL は外部サービスに渡さず、macOS の Core Image でまとめて生成する。
    if sys.platform == "darwin":
        try:
            output = subprocess.check_output(
                ["/usr/bin/swift", Path(__file__).with_name("qr.swift"), *urls],
                text=True, timeout=30)
            images = output.splitlines()
            if len(images) == len(urls):
                return dict(zip(urls, images))
        except (OSError, subprocess.SubprocessError):
            pass
    print("QRコードを生成できません。表示された URL から開いてください。")
    return {}


def dashboard(servers, menu, codes):
    def qr(url):
        if url in codes:
            return f'<img alt="iPad で読み取るQRコード" src="data:image/png;base64,{codes[url]}">'
        return ""

    cards = []
    for server in servers:
        cards.append(f"""<a class="{server.role}" href="{server.url}">
            <span>{server.role.upper()}　/　{server.server_port}</span>
            <h2>{ROLES[server.role][0]}</h2>
            <code>{escape(revision(server.root))}</code>
            {qr(server.url)}
            <strong>ゲームを開く　↗</strong></a>""")
    template = Path(__file__).with_name("preview.html").read_text(encoding="utf-8")
    if not codes:
        template = template.replace("iPad のカメラでこの一覧の QR コードを読み取るか、<br>", "")
    return template.replace("<!--menu-->", qr(menu)).replace("<!--cards-->", "".join(cards)).encode()


class Game(BaseHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if self.server.menu_path and path == self.server.menu_path:
            return self.send_data(self.server.render_menu(), "text/html; charset=utf-8")
        if not path.startswith(self.server.prefix):
            return self.send_error(404)
        name = unquote(path[len(self.server.prefix):]) or "index.html"
        # ブランチ切り替えやファイル追加も再読み込みで反映する。
        try:
            if name == "index.html":
                self.server.files = site_files(self.server.root / "public")
            file = self.server.files.get(name)
            if not file or file.resolve() != file or not file.is_file():
                return self.send_error(404)
            data = file.read_bytes()
        except (SystemExit, OSError):
            return self.send_error(404)
        self.send_data(data, mimetypes.guess_type(name)[0] or "application/octet-stream")

    def send_data(self, data, mime):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


class Preview(ThreadingHTTPServer):
    menu_path = None

    def __init__(self, address, role, root, local=False):
        self.root = root.resolve()
        self.role = role
        self.files = site_files(self.root / "public")
        if "index.html" not in self.files:
            sys.exit(f"{role} の public/index.html がありません。")
        port = 0 if local else ROLES[role][1]
        try:
            super().__init__((address, port), Game)
        except OSError as error:
            if error.errno != errno.EADDRINUSE:
                raise
            sys.exit(f"{role} のポート {port} は使用中です。./ipad.command --list で確認してください。")
        self.prefix = "/" + secrets.token_urlsafe(12) + "/"
        self.origin = f"http://{address}:{self.server_port}"
        self.url = self.origin + self.prefix


def marker(root):
    directory = git(root, "rev-parse", "--absolute-git-dir")
    return Path(directory) / "dopada-preview.json" if directory else None


def preview_status(root):
    path = marker(root)
    if not path:
        return "稼働未確認", None
    try:
        info = json.loads(path.read_text())
        if not info["url"] or not info["menu"] or info["pid"] <= 0:
            return "稼働未確認", None
        try:
            os.kill(info["pid"], 0)
        except PermissionError:
            return "稼働未確認", info
    except (FileNotFoundError, ProcessLookupError):
        return "停止中", None
    except (OSError, ValueError, KeyError, TypeError, OverflowError):
        return "稼働未確認", None
    return "配信中", info


def list_running(roots):
    for role, root in roots.items():
        state, info = preview_status(root)
        if not info:
            print(f"{role}　{state}")
            continue
        print(f'{role}　{state}　{revision(root)}　{info["url"]}\n  一覧　{info["menu"]}')


def serve(roots, address, local, open_menu):
    # 全ポートを確保してから配信を開始する。途中で失敗したらすべて閉じる。
    with ExitStack() as stack:
        servers = [stack.enter_context(Preview(address, role, root, local))
                   for role, root in roots.items()]
        first = servers[0]
        first.menu_path = "/" + secrets.token_urlsafe(12) + "/"
        menu = first.origin + first.menu_path
        codes = {} if local else qr_codes([menu] + [s.url for s in servers])
        first.render_menu = lambda: dashboard(servers, menu, codes)
        for server in servers:
            path = None if local else marker(server.root)
            if path:
                info = {"pid": os.getpid(), "url": server.url, "menu": menu}
                path.write_text(json.dumps(info))
                stack.callback(path.unlink, missing_ok=True)
            if server is not first:
                Thread(target=server.serve_forever, daemon=True).start()
                stack.callback(server.shutdown)
            print(f"{server.role}　{revision(server.root)}\n  {server.url}")
        print(f"プレビュー一覧　{menu}\n終了するには control + C を押してください。", flush=True)
        if open_menu:
            subprocess.run(["open", menu], check=False)
        try:
            first.serve_forever()
        except KeyboardInterrupt:
            pass


PROTOTYPES = {
    "wave25": "お題と日本語の想起",
    "wave26": "数字と運指",
    "wave27": "新しい島と算数",
    "wave28": "星の成長と上位形態",
    "wave28-sound": "音の試聴",
    "wave29": "完走と制覇",
}


def prototype_pages(specs, root=ROOT):
    """指定したコミットの通常ファイルだけを起動時に読み、以後は Git を参照しない。"""
    pages = {}
    for spec in specs:
        key, _, sha = spec.partition("=")
        if key not in PROTOTYPES or key in pages or not re.fullmatch("[0-9a-f]{40}", sha):
            sys.exit("試作は重複しない wave番号=完全なコミットSHA で指定してください。")
        path = f"prototypes/{key}/index.html"
        if git(root, "cat-file", "-t", sha) != "commit":
            sys.exit(f"{key} のコミットを確認してください。")
        entry = git(root, "ls-tree", sha, "--", path)
        match = re.fullmatch(r"100(?:644|755) blob ([a-f0-9]{40})\t" + re.escape(path), entry)
        if not match:
            sys.exit(f"{key} の単体 HTML が見つかりません。")
        data = subprocess.check_output(["git", "-C", root, "cat-file", "blob", match[1]])
        if not data.strip():
            sys.exit(f"{key} の単体 HTML が空です。")
        pages[key] = data
    return pages


class Trial(BaseHTTPRequestHandler):
    """本編と別ポートで、一覧と指定した HTML だけを返す。"""

    def do_GET(self):
        data = self.server.routes.get(self.path)
        if data is None:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        # 試作間でも保存領域を共有しない。外部素材・通信・フォーム・埋め込みを許さない。
        policy = ("default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; "
                  "media-src data: blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
        if self.path != self.server.menu_path:
            policy += "; sandbox allow-scripts; script-src 'unsafe-inline'"
        self.send_header("Content-Security-Policy", policy)
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


def trial_menu(pages, qr):
    links = "".join(f'<a href="{path}"><small>{key}</small>{PROTOTYPES[key]}　›</a>'
                    for key, path in pages.items())
    image = f'<img alt="試作一覧の QR コード" src="data:image/png;base64,{qr}">' if qr else ""
    return f"""<!doctype html><html lang="ja"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DOPADA 試作一覧</title>
<style>
body{{background:#06162d;color:white;font:17px/1.6 system-ui;max-width:44rem;margin:5vh auto;padding:1rem}}
a{{display:block;background:#102c4b;color:white;border:1px solid #386587;
border-radius:12px;margin:12px 0;padding:16px;font-weight:600;text-decoration:none}}
a:focus-visible{{outline:3px solid gold}} small{{display:inline-block;color:#74fbea;min-width:9em}}
img{{display:block;width:180px;max-width:100%;margin:2em auto}}
</style><h1>DOPADA　試作一覧</h1>
<p>比較用の試作です。本編の記録は使いません。試した後はブラウザの「戻る」で一覧へ。</p>
<nav>{links}</nav>{image}</html>""".encode()


def serve_trials(address, pages, local, open_menu):
    with ThreadingHTTPServer((address, 0), Trial) as server:
        def route():
            return "/" + secrets.token_urlsafe(18) + "/"

        server.menu_path = route()
        menu = f"http://{address}:{server.server_port}{server.menu_path}"
        paths = {key: route() for key in pages}
        codes = {} if local else qr_codes([menu])
        server.routes = {path: pages[key] for key, path in paths.items()}
        server.routes[server.menu_path] = trial_menu(paths, codes.get(menu))
        print(f"試作一覧　{menu}", flush=True)
        if open_menu:
            subprocess.run(["open", menu], check=False)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true", help="登録済みの全環境を一括起動")
    parser.add_argument("--list", action="store_true", help="Wi-Fi 配信中の環境と URL を表示")
    parser.add_argument("--open", action="store_true", help="Mac のブラウザで一覧を開く")
    parser.add_argument("--local", action="store_true", help="テスト用にループバックと空きポートを使用")
    parser.add_argument("--prototype", action="append", metavar="wave番号=SHA",
                        help="指定コミットの試作だけを別ポートから配信（複数指定可）")
    args = parser.parse_args()
    if args.prototype and (args.all or args.list):
        parser.error("試作は本編の一括配信や一覧確認と併用できません。")
    roots = {} if args.prototype else worktrees()
    if args.list:
        return list_running(roots)
    if not args.prototype and not args.all:
        roots = {role: path for role, path in roots.items() if path == ROOT}
        if not roots and args.local:
            roots = {"main": ROOT}
        if not roots:
            sys.exit("この worktree の dopada.preview を設定してください。docs/DEPLOYMENT.md を参照。")
    try:
        address = "127.0.0.1" if args.local else wifi_address()
    except (OSError, subprocess.CalledProcessError):
        address = None
    if not address:
        sys.exit("Mac を Wi-Fi につないでからもう一度起動してください。")
    signal.signal(signal.SIGTERM, signal.default_int_handler)
    if args.prototype:
        return serve_trials(address, prototype_pages(args.prototype), args.local, args.open)
    serve(roots, address, args.local, args.open)
