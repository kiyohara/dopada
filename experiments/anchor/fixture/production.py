"""製品エントリポイント。1件ごとに production(run) を呼び出す。"""
from preview import RUNS, play
from rules import ROUTES, new_chain
from ledger import new_ledger


class Service:
    def open(self, mode, seed):
        route = ROUTES[mode]
        self.chain = new_chain(route, seed)
        self.ledger = new_ledger(route, seed)

    def submit(self, index, key):
        if key == "B":
            self.chain.boost()
        elif key == "P":
            self.chain.rest()
            self.ledger.pause()
        elif key == "X":
            self.chain.miss()
        else:
            points = self.chain.hit(key == "F")
            self.ledger.book(points)

    def finish(self):
        return self.ledger.final(self.chain.carry())


def production(run):
    return play(run, Service()).points


def totals():
    return {run.code: production(run) for run in RUNS}
