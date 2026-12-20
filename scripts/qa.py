"""Create and check local QA handoffs. Never execute content from a run."""
import argparse
import json
from pathlib import Path
import re
import secrets
import stat
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
SCOPES = ("ui", "performance", "concept", "maintenance", "static")
RUN_ID = r"q-[0-9a-f]{32}"
FILE = r"evidence/[a-z0-9][a-z0-9_-]{0,63}\.md"
RESULT = {"run_id", "scope", "sha", "environment", "status", "coverage",
          "unverified", "evidence", "findings"}
FINDING = {"id", "basis", "severity", "confidence", "steps", "expected",
           "actual", "impact", "evidence"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, stderr=subprocess.DEVNULL,
                                   text=True).strip()


def revision():
    require(ROOT == Path(git("rev-parse", "--show-toplevel")).resolve(), "対象ルートが異なります")
    require(not git("status", "--porcelain", "--untracked-files=all"),
            "対象に未コミットの変更があります。変更を保持して検査を止めてください")
    require(git("check-ignore", ".qa-runs/probe"), "出力先が Git の除外対象ではありません")
    return git("rev-parse", "--verify", "HEAD")


def folder(path):
    require(stat.S_ISDIR(path.lstat().st_mode), "実ディレクトリが必要です")
    return path


def text(path):
    info = path.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and info.st_size <= 512 * 1024,
            "通常ファイルのみ、リンク不可、各512 KiB以内です")
    data = path.read_text(encoding="utf-8")
    require(not re.search(r"[\x00-\x08\x0b-\x1f\x7f]", data), "制御文字があります")
    return data


def unique(pairs):
    obj = dict(pairs)
    require(len(pairs) == len(obj), "JSONの重複キーがあります")
    return obj


def fields(value, keys):
    require(type(value) is dict and set(value) == keys, "JSONの項目が一致しません")
    return value


def read_json(path, keys):
    return fields(json.loads(text(path), object_pairs_hook=unique), keys)


def scopes(scope):
    return SCOPES if scope == "all" else (scope,)


def initialize(scope):
    sha = revision()
    root = ROOT / ".qa-runs"
    root.mkdir(exist_ok=True, mode=0o700)
    run_id = "q-" + secrets.token_hex(16)
    run = folder(root) / run_id
    run.mkdir(mode=0o700)
    for name in scopes(scope):
        (run / name / "evidence").mkdir(parents=True, mode=0o700)
    with (run / "run.json").open("x", encoding="utf-8") as dest:
        json.dump(dict(run_id=run_id, scope=scope, sha=sha), dest)
    print(run_id)


def names(directory):
    return {entry.name for entry in directory.iterdir()}


def check_run(run_id, scope):
    require(re.fullmatch(RUN_ID, run_id), "実行IDが不正です")
    run = folder(folder(ROOT / ".qa-runs") / run_id)
    meta = read_json(run / "run.json", {"run_id", "scope", "sha"})
    require(meta["scope"] in (*SCOPES, "all") and meta["scope"] in ("all", scope)
            and meta["run_id"] == run_id, "配布された実行と観点が一致しません")
    require(names(run) == {"run.json", *scopes(meta["scope"])}, "実行の構成が異なります")
    sha = revision()
    require(meta["sha"] == sha, "対象版が変わっています")
    return run, sha


def nonempty(value):
    return isinstance(value, str) and value.strip() and value.replace("　", " ").isprintable()


def strings(values, key):
    require(type(values) is list and all(nonempty(v) for v in values),
            f"{key} は空文字を含まない文字列配列です")
    require(len(set(values)) == len(values), f"{key} に重複があります")
    return set(values)


def narrative(path, header):
    top, _, body = text(path).partition("\n")
    require(top == header and body.strip(), "成果物の先頭行または本文が不正です")
    require(not re.search(r"\[[^\n\]]+\]\s*\(|^\s*\[[^\n]+\]:|<(?:img|a|iframe)\b", body, re.I | re.M),
            "本文にリンクや埋め込みを使えません")
    return body


def validate_scope(run, scope, sha):
    dest = folder(run / scope)
    require(names(dest) == {"evidence", "report.md", "result.json"}, "提出物の不足または余分なファイル")
    result = read_json(dest / "result.json", RESULT)
    require((result["run_id"], result["scope"], result["sha"]) == (run.name, scope, sha),
            "別実行・別観点・別版の結果です")
    header = f"{run.name} {scope} {sha}"
    report = narrative(dest / "report.md", header)
    require(re.search("[ぁ-んァ-ヶ一-龯]", report), "日本語の報告が必要です")
    require(nonempty(result["environment"]), "環境が必要です")
    status = result["status"]
    coverage = strings(result["coverage"], "coverage")
    gaps = strings(result["unverified"], "unverified")
    require(status in ("complete", "partial", "blocked")
            and bool(coverage) == (status != "blocked")
            and bool(gaps) == (status != "complete")
            and coverage.isdisjoint(gaps), "観察済み・未確認と状態が矛盾しています")
    refs = strings(result["evidence"], "evidence")
    require(refs and len(refs) <= 64 and all(re.fullmatch(FILE, f) for f in refs),
            "証拠のパスまたは個数が不正です")
    require({"evidence/" + f for f in names(folder(dest / "evidence"))} == refs,
            "証拠の過不足があります")
    for ref in refs:
        narrative(dest / ref, header)
    if scope == "ui" and coverage:
        require("evidence/first-look.md" in refs, "初回記録が必要です")

    findings = result["findings"]
    require(type(findings) is list and (not findings or coverage), "指摘の形式または観察範囲が不正です")
    ids = set()
    for item in findings:
        fields(item, FINDING)
        require(all(nonempty(item[k]) for k in FINDING - {"evidence"}), "指摘の説明が不足しています")
        key = item["id"]
        require(re.fullmatch(scope + r"-[0-9]{3}", key) and key not in ids, "指摘IDが不正または重複")
        ids.add(key)
        require(item["basis"] in ("observed", "static", "hypothesis")
                and item["severity"] in ("high", "medium", "low")
                and item["confidence"] in ("high", "medium", "low"), "指摘の分類が不正です")
        evidence = strings(item["evidence"], "finding.evidence")
        require(evidence and evidence <= refs, "指摘と証拠を対応付けてください")
    cited = set(re.findall(r"(?<![a-zA-Z0-9_-])(?:ui|performance|concept|maintenance|static)-[0-9]{3}(?![0-9])", report))
    require(cited == ids, "報告と指摘IDが一致しません")
    return status, len(ids)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for command in ("init", "check", "validate"):
        sub = commands.add_parser(command)
        if command != "init":
            sub.add_argument("run_id")
        sub.add_argument("--scope", choices=(*SCOPES, "all"), required=True)
    args = parser.parse_args()
    try:
        require(Path.cwd() == ROOT, "リポジトリのルートで実行してください")
        if args.command == "init":
            initialize(args.scope)
            return 0
        run, sha = check_run(args.run_id, args.scope)
        if args.command == "check":
            for scope in scopes(args.scope):
                dest = folder(run / scope)
                require(names(dest) == {"evidence"} and not names(folder(dest / "evidence")),
                        "空の専用出力先が必要です")
            print(sha)
            return 0
        code = 0
        for scope in scopes(args.scope):
            try:
                status, count = validate_scope(run, scope, sha)
                print(f"{scope} {status} 指摘{count}件")
                if status != "complete" and code == 0:
                    code = 2
            except (ValueError, OSError, RecursionError) as error:
                print(f"{scope} 検証不可", str(error) if type(error) is ValueError else "形式・読み取りを確認", file=sys.stderr)
                code = 1
        return code
    except (ValueError, OSError, subprocess.CalledProcessError, RecursionError) as error:
        print(str(error) if type(error) is ValueError else "実行情報・Git・ファイルを確認してください", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
