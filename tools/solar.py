"""Collects Britain's solar output, half hour by half hour, because browsers can't read it from the source.
Source: Sheffield Solar PV_Live, University of Sheffield. In late December 2026 its server stopped sending the
permission (Access-Control-Allow-Origin) that lets other websites' pages read it."""
import json, sys, time, urllib.request
from datetime import datetime, timezone

HALF, DAY, KEEP = 1800, 86400, 61  # seconds, seconds, days (the page winds back 60)
API = "https://api.solar.sheffield.ac.uk/pvlive/api/v4/gsp/0"
SAVED = "https://raw.githubusercontent.com/padtrk/GridWatch/solar/solar.json"
stamp = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def fetch(url):
    head = {"User-Agent": "GridCanary (github.com/padtrk/GridWatch)", "Origin": "https://padtrk.github.io"}
    with urllib.request.urlopen(urllib.request.Request(url, headers=head), timeout=60) as r:
        if url.startswith(API): print("Open to browsers again?", r.headers.get("Access-Control-Allow-Origin") or "No", flush=True)
        return json.load(r)

now = int(time.time())
try: d = fetch(SAVED); have = {d["from"] // 1000 + i * HALF: mw for i, mw in enumerate(d["mw"]) if mw is not None}
except Exception as e: print("Starting afresh:", e); have = {}
# Recent estimates get revised, so the last two days are always read again
since = max(have) - 2 * DAY if have else now - KEEP * DAY
try:
    rows = fetch(f"{API}?start={stamp(since)}&end={stamp(now)}")["data"]
    # Each figure is stamped with the end of its half hour. This file goes by the start, like the page.
    new = {int(datetime.fromisoformat(t.replace("Z", "+00:00")).timestamp()) - HALF: round(mw) for _, t, mw in rows if mw is not None}
    if not new or not all(0 <= v < 40000 for v in new.values()): raise ValueError(f"{len(new)} figures, or some out of range")
except Exception as e:
    # Nothing is saved, and the page says solar is missing. One failed run a day is enough to send an email.
    print("Missed:", e); sys.exit(1 if time.gmtime(now).tm_hour == 9 else 0)
have.update(new)
first, last = max(min(have), now // HALF * HALF - KEEP * DAY), max(have)
json.dump({"made": now * 1000, "from": first * 1000, "mw": [have.get(t) for t in range(first, last + HALF, HALF)]}, open("solar.json", "w"), separators=(",", ":"))
print(len(new), "read,", (last - first) // HALF + 1, "kept, the last from", stamp(last), have[last], "MW")
