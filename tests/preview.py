"""Check the iPad preview at a random subpath, without exposing it to the LAN."""
from pathlib import Path
import subprocess
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import build_opener, ProxyHandler

root = Path(__file__).resolve().parents[1]
public = root / "public"
opener = build_opener(ProxyHandler({}))
with subprocess.Popen([root / "ipad.command", "--local"], stdout=subprocess.PIPE, text=True) as preview:
    try:
        url = next(line.strip() for line in preview.stdout if "http://" in line)
        for path in public.rglob("*"):
            name = path.relative_to(public)
            if not path.is_file() or any(part.startswith(".") for part in name.parts):
                continue
            with opener.open(url + quote(name.as_posix()), timeout=5) as response:
                assert response.read() == path.read_bytes(), name
        with opener.open(url, timeout=5) as response:
            assert response.read() == (public / "index.html").read_bytes()
        for name in ("../README.md", "%2e%2e/README.md", "README.md", ".git/config",
                     "tests/hands.html", "hands/glass.rs", "ipad.command", "js/"):
            try:
                opener.open(url + name, timeout=5)
            except HTTPError as error:
                assert error.code == 404, name
            else:
                raise AssertionError(name)
        print("Local preview OK")
    finally:
        preview.terminate()
