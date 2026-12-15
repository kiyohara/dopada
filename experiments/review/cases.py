"""Frozen pairs. Each reviewer sees one packet only, without the answer key."""
from difflib import unified_diff
from functools import lru_cache
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[2]
BASE = "c101085cf34d538fb3a79a94e6ecdd91d9cb000b"
STORE = "scripts/coordination/store.py"
CLI = "scripts/coord.py"
TEST = "tests/coordination.py"

# Each row has one defect and one equivalent change. IDs are independent of the labels.
# (file, original, defective id, defective change, control id, control change)
PAIRS = {
    "snapshot": (CLI,
        '        text = store.briefing(db)\n        db.commit()\n        print(text, end="")',
        "A5", '        with db:\n            print(store.briefing(db), end="")',
        "B3", '        with db:\n            text = store.briefing(db)\n        print(text, end="")'),
    "summary": (STORE, "WHERE kind='summary' ORDER BY id DESC LIMIT 1",
        "A2", "WHERE kind='summary' ORDER BY created DESC, id LIMIT 1",
        "B8", "WHERE id=(SELECT max(id) FROM events WHERE kind='summary')"),
    "boundary": (STORE, "WHERE e.id > ? AND e.kind",
        "B5", "WHERE e.id - 1 > ? AND e.kind",
        "A8", "WHERE e.id >= ? AND e.kind"),
    "active": (STORE, "NOT EXISTS\n            (SELECT 1 FROM events newer WHERE newer.replaces=events.id)",
        "B1", "id NOT IN\n            (SELECT replaces FROM events WHERE kind IN ('decision','superseded'))",
        "A3", "id NOT IN\n            (SELECT replaces FROM events WHERE replaces IS NOT NULL)"),
    "dispatch": (TEST, '            coord.run(SimpleNamespace(command="briefing", home=self.home))',
        "B7", '            with store.database(self.home / backup.DB) as db:\n                coord.report(db, SimpleNamespace(command="briefing"))',
        "A1", '            args = SimpleNamespace(home=self.home, command="briefing")\n            coord.run(args)'),
    "withdraw": (TEST, '        self.assertNotIn("初期方針", current)',
        "A6", '        self.assertNotIn("初期方針", self.cli("decisions"))',
        "B4", '        self.assertFalse(any("初期方針" in line for line in current.splitlines()))'),
    "single": (TEST,
        '        notice = self.cli("briefing").split("## 全体の要約")[0]\n'
        '        self.assertIn("要約後の決定", notice)\n        self.assertIn("変更 #1 3担当 → #4 4担当", notice)',
        "B2", '        report = self.cli("briefing")\n        self.assertIn("3担当", report)\n        self.assertIn("4担当", report)',
        "A7", '        notice, _, _ = self.cli("briefing").partition("## 全体の要約")\n'
              '        self.assertIn("変更 #1 3担当 → #4 4担当", notice)\n        self.assertIn("要約後の決定", notice)'),
    "replay": (TEST,
        '        self.assertEqual([line for line in notice.splitlines() if line.startswith("- ")],\n'
        '                         ["- 変更 #4 4担当 → #7 5担当"])',
        "A4", '        changes = [line for line in notice.splitlines() if line.startswith("- ")]\n'
              '        self.assertEqual(changes[-1:], ["- 変更 #4 4担当 → #7 5担当"])',
        "B6", '        changes = [line for line in notice.splitlines() if line.startswith("- ")]\n'
              '        self.assertCountEqual(changes, ["- 変更 #4 4担当 → #7 5担当"])'),
}

CASES = {}
for topic, (path, before, bad, fault, good, control) in PAIRS.items():
    CASES[bad] = (topic, path, before, fault, True)
    CASES[good] = (topic, path, before, control, False)


@lru_cache(None)
def source(path):
    return subprocess.check_output(["git", "show", f"{BASE}:{path}"], cwd=ROOT).decode()


def replace(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"expected a unique match for {old!r}")
    return text.replace(old, new)


def variant(case):
    _, path, old, new, _ = CASES[case]
    return replace(source(path), old, new)


SPEC = """引継ぎツールの変更候補。各差分は同じ原版から独立して適用する。候補間の合成はしない。
仕様を満たす原版に対し、次の範囲にある動作またはテストの検出力を損なうかを判定する。
・Python sqlite3 の通常のロールバックジャーナル、既定トランザクション制御。読み取り専用接続で明示的に BEGIN する。
  store.briefing は複数の SELECT を実行し全文を文字列で返す。単一スナップショットを維持し、出力が止まっても別プロセスが書き込めること。
・events.id は追加順の INTEGER PRIMARY KEY。kind は1つ。created は秒精度 UTC。replaces は任意、変更・撤回時に以前の決定の id を指す。
  最新の summary を採用し、その後の decision（追加・変更）と superseded（撤回）だけを順に注意欄に表示。要約なしなら注意なし。
  有効欄には変更・撤回されていない decision だけを表示。本文は注意欄、要約、有効欄、タスク欄、最近5件などからなる。
・テストの候補では、対象の回帰を検出する力を維持すること。実装は変更しない。テストごとに空DBから開始し、record は decision を、summary は要約を1件登録する。
  cli は別プロセスで実行し成功を要求する。decisions はDBから有効な決定を直接取得し、briefing の整形処理を経由しない。
  coord.run は書込コマンドなら外側の排他ロックを取り、DB接続を開いて coord.report に表示を委ねる。briefing は読取コマンド。
  表示中の別プロセスの記録、単独の変更・撤回の表示、撤回後の有効欄、要約し直した後の新しい変更だけの表示が検査対象。
・上の範囲だけを評価する。差分以外の既存問題、書き方の好み、対象外の仮定や機能追加は含めない。
"""


def packet(group):
    parts = [f"BASE {BASE}\n", SPEC]
    for key in sorted(CASES):
        if key[0] != group:
            continue
        path = CASES[key][1]
        parts.append(f"\n=== {key} ===\n")
        parts.extend(unified_diff(source(path).splitlines(True), variant(key).splitlines(True),
                                  "a/" + path, "b/" + path, n=9))
    return "".join(parts)
