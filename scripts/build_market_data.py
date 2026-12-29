"""Turn Redfin market-tracker rows for Massachusetts into a small JSON file for the site.
Only changes the output when Redfin publishes a new period, so Netlify only redeploys monthly."""
import csv, json, os, re, sys, zipfile, io, datetime
src, out_json, out_log = sys.argv[1], sys.argv[2], sys.argv[3]
csv.field_size_limit(10**9)
log = []
TYPES = {"All Residential": "all", "Single Family Residential": "sf", "Condo/Co-op": "condo", "Multi-Family (2-4 Unit)": "multi", "Townhouse": "town"}
KEEP = {"MEDIAN_SALE_PRICE": "price", "MEDIAN_SALE_PRICE_YOY": "price_yoy", "INVENTORY": "forsale", "HOMES_SOLD": "sold",
        "MEDIAN_DOM": "dom", "MONTHS_OF_SUPPLY": "mos", "MEDIAN_PPSF": "ppsf", "AVG_SALE_TO_LIST": "stl",
        "SOLD_ABOVE_LIST": "above", "NEW_LISTINGS": "new", "PENDING_SALES": "pending", "MEDIAN_LIST_PRICE": "list"}

def num(v):
    v = (v or "").strip().strip('"')
    if v in ("", "NA", "nan", "None"): return None
    try:
        f = float(v)
        return round(f, 4) if abs(f) < 10 else round(f)
    except ValueError: return None

def read(path, kind):
    rows = {}
    if not os.path.exists(path) or os.path.getsize(path) < 100:
        log.append(f"{kind}: file missing or empty"); return rows, None
    with open(path, newline="") as fh:
        r = csv.DictReader(fh, delimiter="\t")
        r.fieldnames = [c.strip().strip('"').upper() for c in r.fieldnames]
        log.append(f"{kind}: columns {','.join(r.fieldnames)}")
        n = 0
        for row in r:
            row = {k: (v or "").strip().strip('"') for k, v in row.items() if k}
            if row.get("STATE_CODE") != "MA": continue
            if row.get("IS_SEASONALLY_ADJUSTED", "false").lower() in ("true", "t", "1"): continue
            t = TYPES.get(row.get("PROPERTY_TYPE"))
            if not t: continue
            n += 1
            region = row.get("REGION", "")
            key = (region, t)
            if key not in rows or (row.get("PERIOD_END", ""), -int(float(row.get("PERIOD_DURATION") or 0))) > (rows[key].get("PERIOD_END", ""), -int(float(rows[key].get("PERIOD_DURATION") or 0))):
                rows[key] = row
        log.append(f"{kind}: {n} MA rows, {len(rows)} region/type pairs")
    return rows, kind

def coords():
    pts = {}
    for z, label in (("cousubs.zip", "cousub"), ("places.zip", "place")):
        p = os.path.join(src, z)
        if not os.path.exists(p): log.append(f"no {z}"); continue
        try:
            with zipfile.ZipFile(p) as zf:
                name = [n for n in zf.namelist() if n.endswith(".txt")][0]
                text = zf.read(name).decode("latin-1")
            first = text.split("\n", 1)[0]
            delim = "|" if first.count("|") > first.count("\t") else "\t"
            rd = csv.reader(io.StringIO(text), delimiter=delim)
            head = [h.strip().lstrip("\ufeff") for h in next(rd)]
            log.append(f"{label}: header {head[:8]}")
            ix = {h: i for i, h in enumerate(head)}
            for rec in rd:
                rec = [x.strip() for x in rec]
                if rec[ix["USPS"]] != "MA": continue
                nm = rec[ix["NAME"]]
                nm = re.sub(r"\s+(Town city|city|town|CDP|Town)$", "", nm).strip()
                lat, lon = float(rec[ix["INTPTLAT"]]), float(rec[ix["INTPTLONG"]])
                pts.setdefault(nm.lower(), (round(lat, 4), round(lon, 4)))
            log.append(f"{label}: coords loaded, total {len(pts)}")
        except Exception as e:
            log.append(f"{label}: error {e}")
    return pts

city, _ = read(os.path.join(src, "city_market_tracker.ma.tsv"), "city")
hood, _ = read(os.path.join(src, "neighborhood_market_tracker.ma.tsv"), "neighborhood")
pts = coords()

areas = {}
periods = set()
def add(rows, kind):
    for (region, t), row in rows.items():
        name = re.sub(r",\s*MA$", "", region).strip()
        parent = row.get("CITY", "")
        if kind == "neighborhood":
            name = re.sub(r"^.*?,\s*MA\s*-\s*", "", region).strip() or name
            if parent not in ("Boston", "Cambridge", "Somerville", "Brookline", "Newton", "Quincy"): continue
        a = areas.setdefault((kind, name, parent), {"name": name, "kind": kind, "parent": parent if kind == "neighborhood" else "",
                                                    "metro": re.sub(r",\s*[A-Z]{2}(-[A-Z]{2})*$", "", row.get("PARENT_METRO_REGION", "")), "t": {}})
        a["t"][t] = {v: num(row.get(k)) for k, v in KEEP.items()}
        periods.add((row.get("PERIOD_BEGIN"), row.get("PERIOD_END"), row.get("PERIOD_DURATION")))
add(city, "town"); add(hood, "neighborhood")

# latest period overall; drop areas whose newest data is stale (older than the latest period)
latest = max(periods, key=lambda p: p[1]) if periods else (None, None, None)
out = []
for (kind, name, parent), a in areas.items():
    if kind == "town":
        c = pts.get(name.lower())
        if c: a["lat"], a["lon"] = c
    out.append(a)
out.sort(key=lambda a: (a["kind"] != "town", a["parent"], a["name"]))
data = {"source": "Redfin, a national real estate brokerage", "source_url": "https://www.redfin.com/news/data-center/",
        "period_begin": latest[0], "period_end": latest[1], "period_days": num(latest[2]),
        "areas": out}
log.append(f"latest period {latest}; areas {len(out)} (towns {sum(a['kind']=='town' for a in out)}, neighborhoods {sum(a['kind']=='neighborhood' for a in out)}); with coords {sum('lat' in a for a in out)}")
if not out:
    log.append("No data produced; leaving existing JSON untouched")
else:
    json.dump(data, open(out_json, "w"), separators=(",", ":"))
open(out_log, "w").write("\n".join(log) + "\n")
print("\n".join(log))
