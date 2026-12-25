"""Collects next-day auction prices for the countries at the other end of Britain's cables.
Source: Bundesnetzagentur | SMARD.de, the German energy regulator's market data site, CC BY 4.0.
Pounds use the European Central Bank's latest daily rate. Ireland isn't on SMARD."""
import json, re, sys, time, urllib.request
from datetime import datetime, timezone

# SMARD's number for each country's price, as listed in github.com/bundesAPI/smard-api
ZONES = {"France": 254, "Belgium": 4996, "Netherlands": 256, "Denmark": 252, "Norway": 4997}
ROOT = "https://www.smard.de/app/chart_data"

def fetch(url):
    err = None
    for wait in (0, 10, 30):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "GridCanary (github.com/padtrk/GridWatch)"}), timeout=20) as r:
                return r.read().decode()
        except Exception as e:
            print(url, e, flush=True); err = e
    raise err

xml = fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml")
rate = float(re.search(r"currency=['\"]GBP['\"] rate=['\"]([\d.]+)", xml).group(1)); rate_day = re.search(r"time=['\"]([\d-]+)", xml).group(1)
assert 0.5 < rate < 1.5, rate
out = {"made": int(time.time() * 1000), "rate": rate, "rateDay": rate_day, "zones": {}}
for name, n in ZONES.items():
    try:
        weeks = json.loads(fetch(f"{ROOT}/{n}/DE/index_hour.json"))["timestamps"][-2:]   # one file a week
        urls = [f"{ROOT}/{n}/DE/{n}_DE_hour_{w}.json" for w in weeks]
        eur = {t: p for u in urls for t, p in json.loads(fetch(u))["series"] if p is not None}
    except Exception as e: print("MISSED", name, e, flush=True); continue
    if not eur: print("EMPTY", name); continue
    out["zones"][name] = {"url": urls[-1], "eur": sorted(eur.items())}
    print(name, len(eur), "hours, last", datetime.fromtimestamp(max(eur) / 1000, timezone.utc), flush=True)
if not out["zones"]: sys.exit("No prices collected")
json.dump(out, open("neighbours.json", "w"), separators=(",", ":"))
