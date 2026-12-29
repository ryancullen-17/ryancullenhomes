"""Build src/_data/marketMA.json from MLS PIN (Pinergy) exports.

Usage:
  python3 scripts/import_mls.py --closed closed.csv [closed2.csv ...] --active active.csv [...] \
      --month 2026-11 --asof 2026-12-28 --coords src/_data/maTownCoords.json --out src/_data/marketMA.json

closed: closed sales covering the report month and the 12 months before it (13 months total).
active: listings for sale on the as-of date.
CSV or .xlsx. Column names are matched loosely (see ALIASES)."""
import argparse, csv, json, os, re, statistics, sys
from datetime import date, datetime

ALIASES = {
    "type":   ["prop_type", "property type", "proptype", "type", "property_type", "prop type"],
    "town":   ["town", "city", "town_name", "municipality", "town desc", "town_desc"],
    "area":   ["area", "neighborhood", "area_desc", "area desc", "subdivision", "village", "neighborhood/area"],
    "zip":    ["zip_code", "zip", "zipcode", "postal code", "zip code"],
    "list":   ["list_price", "list price", "lp", "listprice", "final list price", "current price"],
    "olist":  ["orig_price", "original list price", "orig list price", "olp", "original price"],
    "sale":   ["sale_price", "sale price", "sold price", "sp", "close price", "closing price", "settled price"],
    "close":  ["settled_date", "settled date", "close date", "closing date", "sold date", "sale date", "closed date", "settle date"],
    "dom":    ["market_time", "market time", "dom", "days on market", "days_on_market", "mt", "cdom"],
    "sqft":   ["square_feet", "sqft", "sq ft", "living area", "square feet", "approx sq ft", "living_area", "total sq ft"],
    "status": ["status", "list status", "listing status"],
}
TYPES = {"sf": ["sf", "single family", "single-family", "residential", "single family residence"],
         "condo": ["cc", "condo", "condominium", "condo/co-op", "co-op"],
         "multi": ["mf", "multi family", "multi-family", "multifamily", "2-4 family", "multi family 2-4"]}
BOSTON_ZIPS = {"02108": "Beacon Hill", "02109": "Downtown / Waterfront", "02110": "Financial District", "02111": "Chinatown / Leather District",
    "02113": "North End", "02114": "West End / Beacon Hill", "02115": "Fenway / Longwood", "02116": "Back Bay / South End", "02118": "South End",
    "02119": "Roxbury", "02120": "Mission Hill", "02121": "Dorchester (02121)", "02122": "Dorchester (02122)", "02124": "Dorchester (02124)",
    "02125": "Dorchester (02125)", "02126": "Mattapan", "02127": "South Boston", "02128": "East Boston", "02129": "Charlestown",
    "02130": "Jamaica Plain", "02131": "Roslindale", "02132": "West Roxbury", "02134": "Allston", "02135": "Brighton", "02136": "Hyde Park",
    "02199": "Back Bay (Prudential)", "02210": "Seaport", "02215": "Fenway / Kenmore"}

def norm(s): return re.sub(r"[^a-z0-9/ ]+", " ", (s or "").lower()).strip()

def load(path):
    if path.lower().endswith((".xlsx", ".xlsm")):
        import openpyxl
        ws = openpyxl.load_workbook(path, read_only=True, data_only=True).active
        it = ws.iter_rows(values_only=True); head = [str(h or "") for h in next(it)]
        return head, [dict(zip(head, r)) for r in it]
    with open(path, newline="", encoding="utf-8-sig", errors="replace") as fh:
        sample = fh.read(4096); fh.seek(0)
        d = "\t" if sample.count("\t") > sample.count(",") else ","
        rd = csv.DictReader(fh, delimiter=d)
        return rd.fieldnames, list(rd)

def colmap(head):
    m, nh = {}, {norm(h): h for h in head}
    for k, al in ALIASES.items():
        for a in al:
            if norm(a) in nh: m[k] = nh[norm(a)]; break
    return m

def money(v):
    if v is None: return None
    if isinstance(v, (int, float)): return float(v)
    v = re.sub(r"[^0-9.]", "", str(v)); return float(v) if v else None

def when(v):
    if isinstance(v, datetime): return v.date()
    if isinstance(v, date): return v
    s = str(v or "").strip()[:10]
    for f in ("%m/%d/%Y", "%Y-%m-%d", "%m/%d/%y", "%m-%d-%Y"):
        try: return datetime.strptime(s, f).date()
        except ValueError: pass
    return None

def ptype(v):
    n = norm(str(v or ""))
    for k, al in TYPES.items():
        if n in al or any(n.startswith(a) for a in al if len(a) > 2): return k
    return None

def place(r, m):
    town = str(r.get(m.get("town"), "") or "").strip().title()
    town = re.sub(r"\s+", " ", town)
    if town.lower() == "boston" or town.lower() in {n.lower() for n in BOSTON_ZIPS.values()}:
        z = str(r.get(m.get("zip"), "") or "").strip()[:5].zfill(5)
        return town or "Boston", BOSTON_ZIPS.get(z)
    return town, None

def med(xs):
    xs = [x for x in xs if x is not None]
    return statistics.median(xs) if xs else None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--closed", nargs="+", required=True); ap.add_argument("--active", nargs="+", required=True)
    ap.add_argument("--month", required=True); ap.add_argument("--asof", required=True)
    ap.add_argument("--coords"); ap.add_argument("--out", required=True)
    a = ap.parse_args()
    y, mo = map(int, a.month.split("-")); start = date(y, mo, 1); end = date(y + (mo == 12), mo % 12 + 1, 1)
    ly_start, ly_end = date(y - 1, mo, 1), date(y - 1 + (mo == 12), mo % 12 + 1, 1)
    t12_start = date(y - 1 + (mo == 12), mo % 12 + 1, 1)  # 12 full months ending with the report month
    coords = json.load(open(a.coords)) if a.coords and os.path.exists(a.coords) else {}
    stats, problems = {}, []

    def bucket(town, hood, t):
        keys = [("town", town, "")]
        if hood: keys.append(("neighborhood", hood, town))
        for k in keys:
            s = stats.setdefault(k, {}).setdefault(t, {"m": [], "ly": [], "t12": 0, "active": 0})
            yield s
            s2 = stats[k].setdefault("all", {"m": [], "ly": [], "t12": 0, "active": 0})
            if s2 is not s: yield s2

    for p in a.closed:
        head, rows = load(p); m = colmap(head)
        miss = [k for k in ("type", "town", "sale", "close") if k not in m]
        if miss: sys.exit(f"{p}: can't find columns for {miss}. Columns are: {head}")
        print(f"{os.path.basename(p)}: {len(rows)} rows; columns used {m}")
        for r in rows:
            t = ptype(r.get(m["type"])); d = when(r.get(m["close"])); sp = money(r.get(m["sale"]))
            if not t or not d or not sp: continue
            town, hood = place(r, m)
            lp = money(r.get(m.get("list"))) if "list" in m else None
            sq = money(r.get(m.get("sqft"))) if "sqft" in m else None
            dom = money(r.get(m.get("dom"))) if "dom" in m else None
            for s in bucket(town, hood, t):
                if start <= d < end:
                    s["m"].append((sp, lp, sq, dom))
                if ly_start <= d < ly_end: s["ly"].append(sp)
                if t12_start <= d < end: s["t12"] += 1
    for p in a.active:
        head, rows = load(p); m = colmap(head)
        miss = [k for k in ("type", "town") if k not in m]
        if miss: sys.exit(f"{p}: can't find columns for {miss}. Columns are: {head}")
        print(f"{os.path.basename(p)}: {len(rows)} rows")
        for r in rows:
            t = ptype(r.get(m["type"]))
            if not t: continue
            town, hood = place(r, m)
            for s in bucket(town, hood, t): s["active"] += 1

    areas = []
    for (kind, name, parent), ts in stats.items():
        if not name: continue
        out = {}
        for t, s in ts.items():
            sold = len(s["m"]); price = med([x[0] for x in s["m"]]); lyp = med(s["ly"])
            out[t] = {"price": round(price) if price else None,
                      "price_yoy": round(price / lyp - 1, 4) if price and lyp else None,
                      "forsale": s["active"], "sold": sold,
                      "dom": round(med([x[3] for x in s["m"]])) if med([x[3] for x in s["m"]]) is not None else None,
                      "mos": round(s["active"] / (s["t12"] / 12), 1) if s["t12"] else None,
                      "ppsf": round(med([x[0] / x[2] for x in s["m"] if x[2] and x[2] > 200])) if any(x[2] and x[2] > 200 for x in s["m"]) else None,
                      "stl": round(med([x[0] / x[1] for x in s["m"] if x[1]]), 4) if any(x[1] for x in s["m"]) else None}
        area = {"name": name, "kind": kind, "parent": parent, "metro": "", "t": out}
        c = coords.get(name)
        if kind == "town" and c: area["lat"], area["lon"] = c
        elif kind == "town": problems.append(name)
        areas.append(area)
    areas.sort(key=lambda x: (x["kind"] != "town", x["parent"], x["name"]))
    data = {"source": "MLS Property Information Network (MLS PIN)", "source_url": "https://www.mlspin.com/",
            "period_begin": start.isoformat(), "period_end": (end.fromordinal(end.toordinal() - 1)).isoformat(),
            "asof": a.asof, "areas": areas}
    json.dump(data, open(a.out, "w"), separators=(",", ":"))
    print(f"{len(areas)} areas written ({sum(x['kind']=='town' for x in areas)} towns). Towns with no map point: {problems[:25]}")

if __name__ == "__main__": main()
