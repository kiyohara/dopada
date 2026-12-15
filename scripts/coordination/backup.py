"""Consistent online snapshots. Each generation is self-contained."""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from uuid import uuid4

from . import store

DB = "coordination.sqlite3"
FILES = (DB, "export.json", "briefing.md")
FORMAT = "dopada-coordination-v1"
README = """# DOPADA 開発情報のバックアップ

代表と各チーフの共有DBの非公開バックアップです。ゲームのプレイ記録、ソースコード、
Codex の会話本文、端末の設定は含みません。このフォルダは公開リポジトリに追加しないでください。
暗号化していないため、保管先と転送先のアクセス権を限定してください。

- metadata.json は最後に検証した世代の情報です。各世代は単独で復元できます。
- 各世代の manifest.json に形式、スキーマ、作成時刻（UTC）、種類、件数、SHA-256 を記録します。
- coordination.sqlite3 は一貫したスナップショット、export.json は再構築用、briefing.md は引継ぎ用です。
- 変更時に自動保存し、日次14・週次8・月次12の最新世代の和集合を保持します。
  manual、migration、schema は自動削除しません。作成途中の隠しフォルダは移行に使いません。

## Mac を移行する

旧 Mac で開発を止め、リポジトリのルートから `python3 scripts/coord.py backup --reason migration`
を実行します。未 push の Git 履歴や未コミット変更は別途保全し、このフォルダを新 Mac に転送します。
新 Mac で対応するソースコードを用意し、次を実行します。GENERATION はコピーした世代ディレクトリの絶対パスです。

```sh
python3 scripts/coord.py verify "$GENERATION"
python3 scripts/coord.py restore "$GENERATION"
python3 scripts/coord.py config --backup-dir "$HOME/projects/dopada-ai-devel-backup"
python3 scripts/coord.py backup
python3 scripts/coord.py doctor
python3 scripts/coord.py briefing
```

復元は既存DBを上書きしません。SQLite が破損している場合は、信頼できる世代の
`restore "$GENERATION" --from-json` で JSON のみを検証して再構築できます。
移行後は専用 worktree、会話ID、確認位置を新しい環境で再設定してください。
詳細はリポジトリの docs/development/COORDINATION.md を参照してください。
"""


def write_json(path, value):
    temp = path.with_name("." + path.name + "." + uuid4().hex)
    try:
        temp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def outside_git(path):
    path = path.expanduser().resolve()
    if any((p / ".git").exists() for p in (path, *path.parents)):
        raise ValueError("保存先は Git 作業フォルダの外にしてください")
    return path


def prepare(folder):
    folder = outside_git(folder)
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    readme = folder / "README.md"
    if readme.is_symlink() or (readme.exists() and not readme.read_text(encoding="utf-8").startswith(
            "# DOPADA 開発情報のバックアップ")):
        raise ValueError("保存先に既存の README があります。専用の空ディレクトリを指定してください")
    meta = folder / "metadata.json"
    if meta.exists() and read_json(meta).get("format") != FORMAT:
        raise ValueError("別の用途の metadata.json があります")
    if not readme.exists():
        with readme.open("x", encoding="utf-8") as f:
            f.write(README)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verify(folder, from_json=False):
    manifest = read_json(folder / "manifest.json")
    if manifest["format"] != FORMAT or manifest["schema"] not in store.SUPPORTED:
        raise ValueError("形式またはスキーマが異なります")
    for name in ("export.json",) if from_json else FILES:
        path = folder / name
        if path.is_symlink() or digest(path) != manifest["sha256"][name]:
            raise ValueError(f"SHA-256 不一致 {name}")
    data = read_json(folder / "export.json")
    if data["schema"] != manifest["schema"]:
        raise ValueError("スキーマの不一致")
    if not from_json:
        with store.database(folder / DB, versions=store.SUPPORTED) as db:
            store.check(db)
            # The roster in briefing.md is historical. Verify its checksum above.
            if store.export(db) != data:
                raise ValueError("SQLite とエクスポートの不一致")
    if (data["tables"]["project"] != [{"id": manifest["project"]}]
            or manifest["counts"] != {t: len(data["tables"][t]) for t in store.tables_for(data["schema"])}):
        raise ValueError("プロジェクトまたは件数の不一致")
    return data


def rebuild(path, data, migrate):
    # Always use the local schema, including when the source was SQLite.
    with store.database(path, "rwc") as db:
        store.load(db, data)
        if migrate:
            for row in db.execute("SELECT * FROM tasks WHERE state NOT IN ('done','linked')").fetchall():
                retired = row["owner"] and row["owner"] not in store.ROLES
                if retired or row["state"] == "running":
                    store.task(db, "main", row["code"], "review", owner="main" if retired else None,
                               ref="移行後に状況確認")
    with store.database(path) as db:
        store.check(db)


def restore(folder, dest, from_json=False):
    if any(dest.with_name(dest.name + s).exists() for s in ("", "-wal", "-shm", "-journal")):
        raise ValueError("既存DBは上書きできません。別の --home に復元してください")
    data = verify(folder, from_json)
    with TemporaryDirectory(dir=dest.parent) as tmp:
        path = Path(tmp) / DB
        rebuild(path, data, True)
        os.link(path, dest)  # atomic, refuses replacement


def expired(names):
    # Name ordering matches UTC creation time. One archive can serve multiple periods.
    days, weeks, months = set(), set(), set()
    for name in sorted(names, reverse=True):
        date = datetime.strptime(name[5:13], "%Y%m%d").date()
        keep = False
        for periods, key, limit in ((days, date, 14), (weeks, date.isocalendar()[:2], 8),
                                    (months, (date.year, date.month), 12)):
            if len(periods) < limit and key not in periods:
                periods.add(key)
                keep = True
        if not keep:
            yield name


def prune(folder, project, current):
    # Ignore unrelated folders, modified archives, manual saves and other databases.
    names = []
    for path in folder.glob("auto-*"):
        if path.is_symlink() or not path.is_dir() or not re.fullmatch(r"auto-\d{8}T\d{12}Z-[a-f0-9]{8}", path.name):
            continue
        try:
            m = read_json(path / "manifest.json")
            if (m["format"], m["project"], m["generation"], m["reason"]) != (
                    FORMAT, project, path.name, "auto"):
                continue
            datetime.strptime(path.name[5:13], "%Y%m%d")
            names.append(path.name)
        except (OSError, KeyError, ValueError, TypeError):
            continue
    for name in expired(names):
        path = folder / name
        if name == current or {p.name for p in path.iterdir()} != {*FILES, "manifest.json"}:
            continue
        m = read_json(path / "manifest.json")
        if all(digest(path / f) == m["sha256"][f] for f in FILES):
            for f in (*FILES, "manifest.json"):
                (path / f).unlink()
            path.rmdir()


def snapshot(source, folder, reason):
    prepare(folder)
    stamp = datetime.now(timezone.utc)
    name = f"{reason}-{stamp:%Y%m%dT%H%M%S%f}Z-{uuid4().hex[:8]}"
    with TemporaryDirectory(dir=folder, prefix=".building-") as tmp:
        stage = Path(tmp)
        with store.database(source, versions=store.SUPPORTED) as db, store.database(stage / DB, "rwc") as copy:
            db.backup(copy)
        with store.database(stage / DB, versions=store.SUPPORTED) as copy:
            store.check(copy)
            data = store.export(copy)
            latest = folder / "metadata.json"
            if latest.exists() and read_json(latest)["project"] != data["tables"]["project"][0]["id"]:
                raise ValueError("異なる DB の保存先です。別の保存先を設定してください")
            write_json(stage / "export.json", data)
            (stage / "briefing.md").write_text(store.briefing(copy), encoding="utf-8")
        manifest = dict(format=FORMAT, schema=data["schema"], generation=name, reason=reason,
                        project=data["tables"]["project"][0]["id"], created=stamp.isoformat(),
                        counts={t: len(rows) for t, rows in data["tables"].items()},
                        sha256={f: digest(stage / f) for f in FILES})
        write_json(stage / "manifest.json", manifest)
        with TemporaryDirectory() as test:
            rebuild(Path(test) / DB, verify(stage), False)
        stage.rename(folder / name)
    write_json(folder / "metadata.json", manifest)
    if reason == "auto":
        prune(folder, manifest["project"], name)
    return folder / name
