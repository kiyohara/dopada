#!/usr/bin/env python3
"""Mac で起動している間だけ、ゲームを同じ Wi-Fi の iPad に配信する。"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import errno
import re
import secrets
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
PATH = "/" + secrets.token_urlsafe(9) + "/"
FILES = {
    "index.html": "text/html; charset=utf-8",
    "game.css": "text/css; charset=utf-8",
    "keyboard.js": "text/javascript; charset=utf-8",
    "glass.js": "text/javascript; charset=utf-8",
    "hands/glass.wasm.js": "text/javascript; charset=utf-8",
    "performance.js": "text/javascript; charset=utf-8",
    "stress.js": "text/javascript; charset=utf-8",
    "game.js": "text/javascript; charset=utf-8",
    "effects.js": "text/javascript; charset=utf-8",
    "vendor/three.min.js": "text/javascript; charset=utf-8",
    "dragon.js": "text/javascript; charset=utf-8",
    "lights.js": "text/javascript; charset=utf-8",
    "sky3d.js": "text/javascript; charset=utf-8",
    "motion.js": "text/javascript; charset=utf-8",
    "ruins.png": "image/png",
    "islands.png": "image/png",
}


class Game(BaseHTTPRequestHandler):
    def do_GET(self):
        if not self.path.startswith(PATH):
            return self.send_error(404)
        name = self.path[len(PATH):] or "index.html"
        if name not in FILES:
            return self.send_error(404)
        data = (ROOT / name).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", FILES[name])
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *args):
        pass


def wifi_address():
    ports = subprocess.check_output(["/usr/sbin/networksetup", "-listallhardwareports"], text=True)
    match = re.search(r"Wi-Fi[^\n]*\n[^\n]*?\b(en\d+)\b", ports)
    if not match:
        return None
    return subprocess.check_output(["/usr/sbin/ipconfig", "getifaddr", match[1]], text=True).strip()


if __name__ == "__main__":
    try:
        address = "127.0.0.1" if "--local" in sys.argv else wifi_address()
    except subprocess.CalledProcessError:
        address = None
    if not address:
        sys.exit("Mac を Wi-Fi につないでからもう一度起動してください。")
    # 同じ IP とポートなら、配信用のパスを変えてもブラウザ内の記録を引き継げる。
    try:
        preview = ThreadingHTTPServer((address, 8791), Game)
    except OSError as error:
        if error.errno != errno.EADDRINUSE:
            raise
        print("通常のポートが使用中です。今回は別のポートで起動するため、記録は別になります。")
        preview = ThreadingHTTPServer((address, 0), Game)
    with preview as server:
        print("同じ Wi-Fi の iPad で Safari を開き、次のアドレスを入力してください。")
        print(f"\n  http://{address}:{server.server_port}{PATH}\n", flush=True)
        print("終了するにはこのウインドウで control + C を押してください。")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
