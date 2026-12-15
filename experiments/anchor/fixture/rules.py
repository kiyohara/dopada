"""製品で使用するボーナスとコースの設定。"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Route:
    base: int
    length: int
    token: int
    threshold: int
    finish: int


ROUTES = {
    "lake": Route(3, 4, 2, 3, 1),
    "sky": Route(4, 3, 1, 4, 2),
    "cave": Route(5, 5, 3, 3, 2),
}


@dataclass
class Chain:
    route: Route
    count: int = 0
    charge: int = 0
    shield: bool = False

    def hit(self, fast):
        value = self.route.base
        if fast:
            value += 1
        if self.charge > 0:
            self.charge -= 1
            value += self.route.token
        self.count += 1
        if self.count == self.route.threshold:
            value += 2
            self.count = 0
            self.shield = True
        return value

    def miss(self):
        if self.shield:
            self.shield = False
            return
        self.count = 0
        self.charge = 0

    def boost(self):
        self.charge = min(self.charge + 1, 2)

    def rest(self):
        if self.charge:
            self.charge -= 1
        elif self.count:
            self.count -= 1

    def carry(self):
        if self.shield and self.count:
            return self.route.finish
        return 0


def new_chain(route, seed):
    chain = Chain(route)
    if seed % 2:
        chain.shield = True
    if seed >= 4:
        chain.count = 1
    return chain
