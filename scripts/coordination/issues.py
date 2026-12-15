"""Issue references are local. Only an explicit status lookup makes a GET."""
import json
import re
import subprocess

from ..pages import URL

# The canonical public Pages URL fixes the repository independently of local Git remotes.
_site = re.fullmatch(r"https://([a-zA-Z0-9-]+)\.github\.io/([a-zA-Z0-9_.-]+)/", URL)
if not _site:
    raise ValueError("公開サイトのリポジトリを確認してください")
REPOSITORY = "/".join(_site.groups())
PREFIX = f"https://github.com/{REPOSITORY}/issues/"


def number(url):
    if not isinstance(url, str) or not re.fullmatch(re.escape(PREFIX) + r"[1-9][0-9]{0,18}", url):
        raise ValueError("このリポジトリの Issue の正規 URL を指定してください（末尾は番号のみ）")
    return url[len(PREFIX):]


def status(url):
    # Never pass local titles, IDs, comments, search strings or credentials as arguments.
    issue = number(url)
    try:
        result = subprocess.run(
            ["gh", "api", "--hostname", "github.com", "--method", "GET",
             f"repos/{REPOSITORY}/issues/{issue}"],
            capture_output=True, timeout=10, check=True)
        data = json.loads(result.stdout)
        if not isinstance(data, dict) or "pull_request" in data or data.get("html_url") != url:
            return "未確認（リンク先を要確認）"
        if data.get("state") in ("open", "closed"):
            return data["state"]
    except (OSError, subprocess.SubprocessError, ValueError):
        pass
    return "未確認"
