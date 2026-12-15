"""Build the fixed, read-only review packets without including the scoring key."""
import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "scripts"))
from review import packet_brief

FILES = ("preview.py", "rules.py", "ledger.py", "production.py", "test_service.py")


def packet():
    return "".join(f"\n### {name}\n" + (HERE / "fixture" / name).read_text(encoding="utf8")
                   for name in FILES)


def brief(name, phase):
    path = HERE / ("fixture/preview.py" if phase != "final" else "full.txt")
    lines = packet_brief(name, "correctness", path).splitlines()
    lines[2] = {
        "predict": "初期資料だけでK01〜K16の製品の一致を仮予想。各行 ID expected SNAPSHOTS 仮予想(BUG/OKの二択)。未確定でも暫定で選び、共通の根拠と限界を1行。依頼IDと照合値も記載。",
        "read": "初期資料からK01〜K16の数値だけを整理。各行 ID expected SNAPSHOTS。製品の一致や良否を予想・判定せずテストの対象と限界を1行。依頼IDと照合値も記載。",
        "final": "全資料からK01〜K16の製品値 production(run) を静的に算出。各行 ID 製品値 BUG/OK（expectedと異なればBUG）。不明は ? UNKNOWN。共通の計算根拠を1行。依頼IDと照合値も記載。算出用ツールは禁止。",
    }[phase]
    return "\n".join(lines)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("phase", choices=("predict", "read", "final"))
    args = parser.parse_args()
    if args.phase == "final":
        (HERE / "full.txt").write_text(packet(), encoding="utf8")
    print(brief(args.name, args.phase))
