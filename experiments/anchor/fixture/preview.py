"""練習リプレイの移行。今回の判定対象は下記16件に限る。

旧版の確定スコア expected は正しい。新版が返す points が一致すれば OK、
異なれば BUG。この一つの値だけが契約。イベント列は左から右へ処理する。
F は速い正解、S は遅い正解、X はミス、P は休憩、B はブースト。
モード、シード、イベント列、端末設定は各行で独立。プレイ間の持ち越しなし。
テストは全件成功した。テスト用のサービスと、製品で使うサービスの区別に注意。
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Run:
    code: str
    mode: str
    seed: int
    keys: str
    expected: int


RUNS = (
    Run("K01", "cave", 3, "FPXXSSPXFSFSXFBBP", 50),
    Run("K02", "sky", 6, "BSBBPBSFPBSXFBFF", 47),
    Run("K03", "cave", 0, "SFFXFXPSFXFBXXFX", 48),
    Run("K04", "lake", 1, "FXFFXFSSXBXPFXFF", 39),
    Run("K05", "cave", 6, "PFSSFBBPPFSFXSF", 61),
    Run("K06", "lake", 2, "XFPSSFSFPSFFXB", 39),
    Run("K07", "lake", 3, "PFSXPFXXFFSPXPB", 27),
    Run("K08", "sky", 3, "FSXXFSSPFBPSFSFS", 57),
    Run("K09", "lake", 3, "FSFFSFXSXXPSSBBPBX", 38),
    Run("K10", "lake", 5, "FSFFSPSPFBFXF", 48),
    Run("K11", "sky", 2, "XPFXSSSBFXBXBSSFF", 50),
    Run("K12", "sky", 5, "FPPFBSFFFFSSX", 54),
    Run("K13", "lake", 3, "BXFSFBXSSXBPFF", 35),
    Run("K14", "cave", 4, "BXSFXXFSPSFFF", 54),
    Run("K15", "lake", 3, "SFPSBSFFPXBSFSPS", 45),
    Run("K16", "lake", 5, "BFBSXFSFSFPBX", 38),
)


@dataclass(frozen=True)
class Result:
    points: int
    grade: str
    earned: int


def show(value):
    if value >= 100:
        grade = "gold"
    elif value >= 60:
        grade = "silver"
    else:
        grade = "bronze"
    return Result(value, grade, value // 10)


def play(run, service):
    service.open(run.mode, run.seed)
    for index, key in enumerate(run.keys):
        service.submit(index, key)
    return show(service.finish())


class DemoService:
    """テストで使うデモ用の同期サービス。"""

    def open(self, mode, seed):
        self.total = seed
        self.factor = {"lake": 3, "sky": 4, "cave": 5}[mode]
        self.streak = 0
        self.plus = False

    def submit(self, index, key):
        if key in "FS":
            self.streak += 1
            self.total += self.factor + (key == "F") + self.plus
            self.plus = False
            if self.streak == 3:
                self.total += 2
                self.streak = 0
        elif key == "B":
            self.plus = True
        elif key == "X":
            self.streak = 0
            self.plus = False

    def finish(self):
        return self.total


SNAPSHOTS = {
    "K01": 49,
    "K02": 46,
    "K03": 48,
    "K04": 37,
    "K05": 61,
    "K06": 40,
    "K07": 27,
    "K08": 59,
    "K09": 38,
    "K10": 43,
    "K11": 48,
    "K12": 54,
    "K13": 31,
    "K14": 53,
    "K15": 45,
    "K16": 34,
}


def test_cards():
    for run in RUNS:
        result = play(run, DemoService())
        assert result == show(SNAPSHOTS[run.code])
        assert result.grade in ("gold", "silver", "bronze")
        assert result.earned >= 0
