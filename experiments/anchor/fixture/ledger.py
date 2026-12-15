"""製品の精算処理。"""
from dataclasses import dataclass


@dataclass
class Ledger:
    total: int
    period: int
    used: int = 0
    pending: int = 0
    rests: int = 0

    def book(self, value):
        self.used += 1
        self.pending += value
        if self.used == self.period:
            self.flush(True)

    def pause(self):
        self.rests += 1
        self.flush(False)

    def flush(self, full):
        if full and self.pending % 2:
            self.pending += 1
        self.total += self.pending
        self.pending = 0
        self.used = 0

    def final(self, extra):
        self.flush(False)
        return self.total + extra


def new_ledger(route, seed):
    return Ledger(seed, route.length)
