"""Check the single and simultaneous previews without exposing them to the LAN."""
from contextlib import contextmanager
from pathlib import Path
import os
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from urllib.parse import quote, urlsplit
from urllib.request import build_opener, ProxyHandler

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from scripts.roles import CHIEFS
from scripts.preview import prototype_pages

public = root / "public"
opener = build_opener(ProxyHandler({}))


def read(url):
    with opener.open(url, timeout=5) as response:
        assert response.headers["Cache-Control"] == "no-store"
        return response.read()


def missing(url):
    try:
        read(url)
    except HTTPError as error:
        assert error.code == 404, url
    else:
        raise AssertionError(url)


@contextmanager
def run(command, env=None):
    with subprocess.Popen(command, cwd=root, env=env, stdout=subprocess.PIPE, text=True) as preview:
        try:
            urls = []
            for line in preview.stdout:
                if "http://" in line:
                    urls.append(line.split()[-1])
                if line.startswith(("プレビュー一覧", "試作一覧")):
                    break
            assert urls, "No preview URLs"
            assert all(urlsplit(url).hostname == "127.0.0.1" for url in urls)
            yield urls
        finally:
            preview.terminate()


with run([root / "ipad.command", "--local"]) as (url, menu):
    for path in public.rglob("*"):
        name = path.relative_to(public)
        if not path.is_file() or any(part.startswith(".") for part in name.parts):
            continue
        assert read(url + quote(name.as_posix())) == path.read_bytes(), name
    assert read(url) == (public / "index.html").read_bytes()
    assert url in read(menu).decode()
    for name in ("../README.md", "%2e%2e/README.md", "README.md", ".git/config",
                 "tests/hands.html", "hands/glass.rs", "ipad.command", "js/"):
        missing(url + name)
    print("Local preview OK")

# Distinct content makes a mix-up detectable even when all real branches match.
fixture = """
import sys
from pathlib import Path
from scripts.preview import ROLES, serve
roots = {role: Path(sys.argv[1]) / role for role in ROLES}
serve(roots, "127.0.0.1", local=True, open_menu=False)
"""
with TemporaryDirectory() as tmp:
    roles = list(CHIEFS)
    for role in roles:
        folder = Path(tmp) / role / "public"
        folder.mkdir(parents=True)
        (folder / "index.html").write_text(role)
    with run([sys.executable, "-c", fixture, tmp]) as urls:
        *games, menu = urls
        assert len(games) == len(roles) == len({urlsplit(u).port for u in games})
        listing = read(menu).decode()
        for role, url in zip(roles, games):
            assert f'href="{url}"' in listing
            assert read(url).decode() == role
            origin = url.split(urlsplit(url).path)[0]
            missing(origin + "/")
            for other in urls:
                if urlsplit(other).port != urlsplit(url).port:
                    missing(origin + urlsplit(other).path)
        folder = Path(tmp) / roles[-1] / "public"
        (folder / "new.js").write_bytes(b"new")
        (folder / ".hidden").write_bytes(b"hidden")
        read(games[-1])
        assert read(games[-1] + "new.js") == b"new"
        missing(games[-1] + ".hidden")
        for url in games[:-1]:
            missing(url + "new.js")
        (folder / "new.js").unlink()
        (folder / "new.js").symlink_to(root / "README.md")
        missing(games[-1] + "new.js")
        print(len(games), "independent previews OK")

# Fixture commits are unreachable objects in a disposable repository.
trial_fixture = """
import sys
from pathlib import Path
from scripts.preview import prototype_pages, serve_trials
pages = prototype_pages(sys.argv[2:], Path(sys.argv[1]))
serve_trials("127.0.0.1", pages, local=True, open_menu=False)
"""
with TemporaryDirectory() as tmp:
    repo = Path(tmp)
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}

    def git(*args, data=None):
        return subprocess.check_output(["git", "-C", repo, *args], env=env, input=data).decode().strip()

    git("init", "-q", "--object-format=sha1")
    files = repo / "prototypes"
    for key in ("wave25", "wave26", "wave28-sound", "wave29"):
        path = files / key
        path.mkdir(parents=True)
        if key == "wave29":
            (path / "index.html").symlink_to("../wave25/index.html")
        else:
            (path / "index.html").write_text(key)
    git("add", "prototypes")
    tree = git("write-tree")
    identity = "Fixture <fixture.invalid> 1234567890 +0000"
    raw = f"tree {tree}\nauthor {identity}\ncommitter {identity}\n\nFixture\n"
    sha = git("hash-object", "-t", "commit", "-w", "--stdin", data=raw.encode())
    (files / "wave25/index.html").write_text("changed")
    spec = "wave25=" + sha
    for invalid in ([spec, spec], [spec[:12]], ["wave25=" + tree], ["../wave25=" + sha],
                    ["wave27=" + sha], ["wave29=" + sha]):
        try:
            prototype_pages(invalid, repo)
        except SystemExit:
            continue
        raise AssertionError("Unexpected prototype accepted")
    with run([sys.executable, "-c", trial_fixture, tmp, spec, "wave28-sound=" + sha], env=env) as (menu,):
        origin = menu.split(urlsplit(menu).path)[0]
        listing = read(menu).decode()
        links = re.findall(r'<a href="(/[-_a-zA-Z0-9]+/)"', listing)
        assert len(links) == len(set(links)) == 2 and "wave26" not in listing
        for link, key in zip(links, ("wave25", "wave28-sound")):
            with opener.open(origin + link, timeout=5) as response:
                assert response.read().decode() == key
                policy = response.headers["Content-Security-Policy"]
                assert "sandbox allow-scripts" in policy and "allow-same-origin" not in policy
                assert "default-src 'none'" in policy and "frame-ancestors 'none'" in policy
                assert response.headers["Referrer-Policy"] == "no-referrer"
                assert response.headers["Cache-Control"] == "no-store"
            missing(origin + link + "index.html")
        for name in ("/", "/.git/config", "/prototypes/wave26/index.html", "/public/index.html"):
            missing(origin + name)
        print("Isolated prototype previews OK")
