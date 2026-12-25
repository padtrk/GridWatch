"""Collects next-day auction prices for the countries at the other end of Britain's cables.
Source: Energy-Charts (Fraunhofer ISE), data Bundesnetzagentur | SMARD.de, CC BY 4.0. Pounds use the European Central Bank's daily rate.
A zone is only kept if its own reply says CC BY 4.0, because the terms differ by country and could change."""
import json, re, sys, time, urllib.request
from datetime import datetime, timedelta, timezone

ZONES = {"FR": "France", "BE": "Belgium", "NL": "Netherlands", "DK1": "Denmark", "NO2": "Norway"}
HALF = 1800

def fetch(url):
    for wait in (0, 20, 60):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "GridCanary (github.com/padtrk/GridWatch)"}), timeout=60) as r:
                return r.read().decode()
        except Exception as e:
            print(url, e); err = e
    raise err

xml = fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml")
rate = float(re.search(r"currency='GBP' rate='([\d.]+)'", xml).group(1)); rate_day = re.search(r"time='([\d-]+)'", xml).group(1)
assert 0.5 < rate < 1.5, rate
today = datetime.now(timezone.utc).date(); a, b = today - timedelta(days=8), today + timedelta(days=1)
out = {"made": int(time.time() * 1000), "rate": rate, "rateDay": rate_day, "zones": {}}
for z, name in ZONES.items():
    url = f"https://api.energy-charts.info/price?bzn={z}&start={a}&end={b}"
    try: d = json.loads(fetch(url))
    except Exception: continue
    lic = d.get("license_info") or ""
    if "CC BY 4.0" not in lic: print("SKIPPED", name, "licence:", lic); continue
    rows = sorted((t, p) for t, p in zip(d["unix_seconds"], d["price"]) if p is not None)
    if not rows or "EUR" not in d.get("unit", ""): print("SKIPPED", name, d.get("unit")); continue
    halves = {}
    for i, (t, p) in enumerate(rows):
        step = min(3600, rows[i + 1][0] - t if i + 1 < len(rows) else t - rows[i - 1][0])   # 15, 30 or 60 minutes
        for h in range(t // HALF * HALF, t + step, HALF): halves.setdefault(h, []).append(p)
    out["zones"][name] = {"licence": lic, "url": url, "eur": [[h, round(sum(v) / len(v), 2)] for h, v in sorted(halves.items())]}
    print(name, len(rows), "prices,", len(halves), "half hours, last", datetime.fromtimestamp(max(halves), timezone.utc)); time.sleep(3)
if not out["zones"]: sys.exit("No prices collected")
json.dump(out, open("neighbours.json", "w"), separators=(",", ":"))
