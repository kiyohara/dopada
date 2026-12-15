"""同じ Wi-Fi の iPad に、指定した worktree の public/ だけを配信する。"""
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

ROOT = Path(__file__).resolve().parents[1]
ROLES = {
    "main": ("統合版", 8791),
    "game-design": ("ゲームデザイン", 8792),
    "performance": ("パフォーマンス", 8793),
}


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true", help="登録済みの全環境を一括起動")
    parser.add_argument("--list", action="store_true", help="Wi-Fi 配信中の環境と URL を表示")
    parser.add_argument("--open", action="store_true", help="Mac のブラウザで一覧を開く")
    parser.add_argument("--local", action="store_true", help="テスト用にループバックと空きポートを使用")
    args = parser.parse_args()
    roots = worktrees()
    if args.list:
        return list_running(roots)
    if not args.all:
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
    serve(roots, address, args.local, args.open)
