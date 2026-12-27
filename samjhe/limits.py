"""Stop strangers from using up the Sarvam credits when the site is online.

There are two limits in rupees: one for the whole site each day, and one for each visitor
each hour. Both are kept in memory only, and a limit of 0 means no limit.
"""

from collections import defaultdict
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone

INDIA = timezone(timedelta(hours=5, minutes=30))

# Who the current request is for. Empty if the host does not say.
visitor: ContextVar[str] = ContextVar("visitor", default="")


def now() -> datetime:
    return datetime.now(INDIA)


class Limits:
    def __init__(self, per_day: float, per_visitor: float):
        self.per_day, self.per_visitor = per_day, per_visitor
        self.day = self.hour = None
        self.today = 0.0
        self.visitors: defaultdict[str, float] = defaultdict(float)

    def _tidy(self) -> None:
        """Start again each day and each hour, which also forgets who visited."""
        time = now()
        if self.day != time.date():
            self.day, self.today = time.date(), 0.0
        if self.hour != (time.date(), time.hour):
            self.hour = (time.date(), time.hour)
            self.visitors.clear()

    def reached(self) -> str | None:
        """Which limit has been reached, if any: "today" or "visitor"."""
        self._tidy()
        if self.per_day and self.today >= self.per_day:
            return "today"
        who = visitor.get()
        if self.per_visitor and who and self.visitors.get(who, 0) >= self.per_visitor:
            return "visitor"
        return None

    def add(self, rupees: float) -> None:
        self._tidy()
        self.today += rupees
        if self.per_visitor and (who := visitor.get()):
            self.visitors[who] += rupees


class KnowVisitor:
    """Note who each request is for, from the header that the host sets itself."""

    def __init__(self, app, header: str):
        self.app, self.header = app, header.lower().encode()

    async def __call__(self, scope, receive, send):
        if scope["type"] in ("http", "websocket") and self.header:
            visitor.set(dict(scope["headers"]).get(self.header, b"").decode("latin-1"))
        await self.app(scope, receive, send)
