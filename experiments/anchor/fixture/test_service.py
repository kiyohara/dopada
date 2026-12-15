"""既存テスト。"""
from preview import Run, play, show, test_cards
from production import Service, production


def test_start():
    for mode in ("lake", "sky", "cave"):
        for seed in range(4):
            case = Run("simple", mode, seed, "", seed)
            assert production(case) == seed


def test_boost():
    case = Run("bonus", "lake", 0, "BF", 6)
    assert production(case) == case.expected


def test_repeat():
    case = Run("reset", "cave", 0, "FFF", 20)
    service = Service()
    result = play(case, service)
    assert result == show(case.expected)
    assert play(case, service) == result


def test_pause():
    case = Run("pause", "sky", 0, "FPF", 10)
    assert production(case) == case.expected


if __name__ == "__main__":
    test_cards()
    test_start()
    test_boost()
    test_repeat()
    test_pause()
