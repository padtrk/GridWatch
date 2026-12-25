"""Collects the official figures behind the "Your bill" page. All from Ofgem, the energy regulator.

1. Annex 9 of the price cap: what a typical home pays for each part of its electricity.
2. Annex 3: how much of the network part is for balancing the grid.
3. The unit rate and standing charge, from Ofgem's page for the public.
4. Supplier shares, from the data behind Ofgem's own chart.

Every figure is checked before it's saved. If parts 1 or 3 don't add up, nothing is saved and the job
fails, so the site keeps the last good figures and says when they run out."""
import calendar, html, io, json, re, sys, time, urllib.parse, urllib.request
import openpyxl

LEVELS = "https://www.ofgem.gov.uk/energy-regulation/domestic-and-non-domestic/energy-pricing-rules/energy-price-cap/energy-price-cap-default-tariff-levels"
RATES = "https://www.ofgem.gov.uk/your-energy-supply/your-energy-bill/energy-price-cap-unit-rates-and-standing-charges"
SHARES = "https://www.ofgem.gov.uk/news-and-insight/data/data-portal/retail-market-indicators"
MONTHS = {m.lower(): i for i, m in enumerate(calendar.month_abbr) if m}

def fetch(url):
    err = None
    for wait in (0, 10, 40):
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "GridCanary (github.com/padtrk/GridWatch)"}), timeout=90) as r: return r.read()
        except Exception as e: print(url, e, flush=True); err = e
    raise err

def span(text):
    """'Jan 2027 - Mar 2027', 'January 2027 - March 2027' or '1 January to 31 March 2027' -> first and last day"""
    t = re.findall(r"([A-Za-z]{3})[a-z]*\.?\s*(20\d\d)?", re.sub(r"\bto\b|&nbsp;", " ", str(text))); t = [(MONTHS[m.lower()], y) for m, y in t if m.lower() in MONTHS]
    if len(t) != 2 or not t[1][1]: return None
    (a, ya), (b, yb) = t; ya = int(ya or yb); yb = int(yb)
    return f"{ya}-{a:02}-01", f"{yb}-{b:02}-{calendar.monthrange(yb, b)[1]}"

num = lambda x: float(x) if isinstance(x, (int, float)) else 0.0
page = fetch(LEVELS).decode()
links = [(urllib.parse.urljoin(LEVELS, a), html.unescape(re.sub(r"<[^>]+>|\s+", " ", t)).strip()) for a, t in re.findall(r'<a[^>]+href="([^"]+\.xlsx)"[^>]*>(.*?)</a>', page, re.S)]
def book(*words):
    url = next(a for a, t in links if all(w in t.lower() for w in words)); print("Reading", url, flush=True)
    return url, openpyxl.load_workbook(io.BytesIO(fetch(url)), read_only=True, data_only=True)

# 1. What each part costs. First table on the sheet: Direct Debit, electricity, ordinary (single-rate) meter, typical use, £ a year, before VAT
annex9, b = book("annex 9"); rows = [list(r) for r in b["1c Consumption adjusted levels"].iter_rows(values_only=True, max_row=70)]
kwh = next(num(r[2]) for r in rows if str(r[1]).strip() == "Electricity: Single-rate") * 1000
top = next(i for i, r in enumerate(rows) if str(r[1]).strip() == "Typical consumption"); body = {}
for r in rows[top + 1:]:
    k = str(r[1]).strip(); body[k] = r
    if k == "Total inc VAT": break
assert str(rows[top - 21][1]).strip().startswith("Electricity: Single-Rate"), "The sheet has moved"
GROUPS = {"power": ["DF", "AA"], "ready": ["CM"], "network": ["NC"], "policy": ["PC"], "supplier": ["CO", "OC", "SMNCC", "IC", "PAAC", "PAP"], "debt": ["DRC"], "profit": ["EBIT"], "other": ["HAP", "Levelisation"]}
known = sum(GROUPS.values(), []) + ["Total_GB average", "Total inc VAT"]; assert not set(body) - set(known), ("A new cost line", set(body) - set(known))
periods = []
for col, name in enumerate(rows[top]):
    if col > 1 and str(name).strip() == "Typical consumption": break   # the next table along starts here
    when = span(name) if name and col > 1 else None
    if not when or when[0] < "2026": continue
    parts = {g: round(sum(num(body[k][col]) for k in ks if k in body), 2) for g, ks in GROUPS.items()}; net, gross = num(body["Total_GB average"][col]), num(body["Total inc VAT"][col])
    assert abs(sum(parts.values()) - net) < .1, (name, parts, net); parts["vat"] = round(gross - net, 2); assert -.01 <= parts["vat"] < net * .21
    assert 300 < gross < 5000, gross
    periods.append({"from": when[0], "to": when[1], "kwh": kwh, "total": round(gross, 2), "parts": parts})
assert periods

# 2. Balancing, the average of Ofgem's 14 regions. Annex 3 isn't reissued every quarter; if the network part hasn't moved, neither has this
src3 = None
try:
    src3, b = book("network", "annex 3", "electricity"); rows = [list(r) for r in b["2c BSUoS"].iter_rows(values_only=True, max_row=30)]
    head = next(r for r in rows if any("Charge Restriction Period" in str(x) for x in r)); first = next(i for i, r in enumerate(rows) if str(r[1]).startswith("Single-Rate")); last = None
    for p in periods:
        col = next((c for c, x in enumerate(head) if x and span(x) == (p["from"], p["to"])), None); v = [num(r[col]) for r in rows[first:first + 14]] if col else []
        bal = sum(v) / 14 if len(v) == 14 and min(v) > 0 else None
        if bal and p["from"] >= "2026-07": p["balancing"] = round(bal, 2)          # earlier columns assume a different typical use
        elif last and "balancing" in last and last["parts"]["network"] == p["parts"]["network"]: p["balancing"] = last["balancing"]
        if "balancing" in p and not 0 < p["balancing"] < p["parts"]["network"] * .6: del p["balancing"]
        last = p
except Exception as e: print("MISSED balancing:", e)

# 3. Unit rate and standing charge, checked against the totals above
text = fetch(RATES).decode(); table = next(t for t in re.findall(r"<table.*?</table>", text, re.S) if "Electricity" in t and "pence per kWh" in t.replace("&nbsp;", " "))
clean = lambda s: html.unescape(re.sub(r"<[^>]+>", " ", s)).replace("\xa0", " ")
cells = [[clean(c) for c in re.findall(r"<t[hd][^>]*>(.*?)</t[hd]>", r, re.S)] for r in re.findall(r"<tr.*?</tr>", table, re.S)]; elec = next(r for r in cells if r[0].strip() == "Electricity")
for name, cell in zip(cells[0][1:], elec[1:]):
    p = next((p for p in periods if (p["from"], p["to"]) == span(re.search(r"\d+ \w+ (?:20\d\d )?to \d+ \w+ 20\d\d", re.sub(r"\s+", " ", name)).group(0))), None)
    unit, day = float(re.search(r"([\d.]+)\s*pence per kWh", cell).group(1)), float(re.search(r"([\d.]+)\s*pence daily", cell).group(1))
    if p:
        assert abs(unit * p["kwh"] / 100 + day * 3.65 - p["total"]) < 3, (unit, day, p); p["unit"], p["day"] = unit, day
periods = [p for p in periods if "unit" in p]; assert periods, "No rates matched the totals"

# 4. Who supplies homes
shares = None
try:
    m = re.search(r"Electricity supply market shares by company: Domestic.{0,60}?&quot;chart&quot;:&quot;([\w-]+)&quot;", fetch(SHARES).decode(), re.S); chart = fetch(f"https://cloud.highcharts.com/embed/{m.group(1)}").decode()
    opts, _ = json.JSONDecoder().raw_decode(chart[re.search(r"var options\s*=\s*", chart).end():]); csv = (opts.get("data") or {}).get("csv")
    if not csv: print("CHART KEYS", list(opts), str(opts.get("data"))[:600])
    import csv as C
    d = opts["data"]; g = [r for r in C.reader(io.StringIO(csv), delimiter=d.get("itemDelimiter") or (";" if csv.count(";") > csv.count(",") else ",")) if any(r)]; names, row = g[0][1:], g[-1]
    pick = {n.strip(): float(v.replace("%", "")) for n, v in zip(names, row[1:]) if re.fullmatch(r"\s*[\d.]+%?\s*", v or "") and float(v.replace("%", "")) > 0}; whole = sum(pick.values())
    if whole < 2: pick = {k: v * 100 for k, v in pick.items()}; whole *= 100
    print("Shares", row[0], pick, whole); assert 97 < whole < 103
    shares = {"when": row[0].strip(), "rows": sorted(([k, round(v, 1)] for k, v in pick.items()), key=lambda r: -r[1])}
except Exception as e: print("MISSED shares:", repr(e))

out = {"made": int(time.time() * 1000), "periods": periods, "shares": shares, "src": {"levels": LEVELS, "annex9": annex9, "annex3": src3, "rates": RATES, "shares": SHARES}}
json.dump(out, open("bills.json", "w"), separators=(",", ":")); print(json.dumps(out, indent=1))
