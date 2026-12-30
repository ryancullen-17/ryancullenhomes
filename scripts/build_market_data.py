"""Build src/_data/marketMA.json from MLS PIN statewide monthly sold exports (Pinergy custom download, layout "All").

Usage (from the repo root):  python3 -I scripts/build_market_data.py "<folder with massachusetts_sold_YYYY-MM.csv>" [out.json]
Each month: add the new month's file, then update PER (periods), YEARS and "asof" below.
If src/_data/maTownCoords.json is not beside the script's working folder, map points are left out
and can be added afterwards with:  python3 -I scripts/build_market_data.py --coords out.json
Only medians and counts are written; agent, office, showing and remark fields are never read."""
import sys, json, re, glob, os
if sys.argv[1] == "--coords":  # add town map points to a JSON built elsewhere, then write it to src/_data
    d = json.load(open(sys.argv[2])); c = json.load(open("src/_data/maTownCoords.json"))
    for a in d["areas"]:
        if a["kind"] == "town" and a["name"] in c: a["lat"], a["lon"] = c[a["name"]]
    json.dump(d, open("src/_data/marketMA.json", "w"), separators=(",", ":"), ensure_ascii=False)
    print("coords added", sum("lat" in a for a in d["areas"]), "bytes", os.path.getsize("src/_data/marketMA.json")); sys.exit()
import pandas as pd, numpy as np
cols = ["LIST_NO","PROP_TYPE","STATUS","TOWN","AREA","ZIP_CODE","SALE_PRICE","LIST_PRICE","ORIG_PRICE","SETTLED_DATE","MARKET_TIME","DAYS_TO_OFFER","SQUARE_FEET"]
dfs = []
for f in sorted(glob.glob(sys.argv[1].rstrip("/") + "/massachusetts_sold_*.csv")):
    d = pd.read_csv(f, dtype=str, encoding="latin-1", keep_default_na=False, usecols=cols)
    d["file_month"] = re.search(r"(\d{4}-\d\d)\.csv$", f).group(1)
    dfs.append(d)
df = pd.concat(dfs, ignore_index=True)
num = lambda s: pd.to_numeric(s.str.replace(r"[^0-9.]", "", regex=True), errors="coerce")
for c in ["SALE_PRICE","LIST_PRICE","ORIG_PRICE","MARKET_TIME","DAYS_TO_OFFER","SQUARE_FEET"]: df[c] = num(df[c])
df["SETTLED"] = pd.to_datetime(df["SETTLED_DATE"].str.split().str[0], errors="coerce")

FIX = {"Foxboro": "Foxborough", "Manchester": "Manchester-by-the-Sea", "Middleboro": "Middleborough",
       "New Marlboro": "New Marlborough", "North Attleboro": "North Attleborough"}
df["town"] = df["TOWN"].str.replace(r",\s*MA$", "", regex=True).replace(FIX)
df = df[df["town"] != "Other"].copy()
# Boston neighborhoods from MLS area, rolled up
ROLL = {"Midtown": "Downtown", "Financial District": "Downtown", "Theatre District": "Downtown", "Chinatown": "Downtown",
        "Leather District": "Downtown", "South Station": "Downtown", "Bulfinch Crossing": "Downtown", "Waterfront": "Downtown",
        "Seaport District": "Seaport & Fort Point", "Fort Point": "Seaport & Fort Point",
        "The Fenway": "Fenway–Kenmore", "Kenmore Square": "Fenway–Kenmore", "Aberdeen": "Brighton",
        "Chestnut Hill": "Chestnut Hill (Boston)"}
ZIPS = {"02127": "South Boston", "02128": "East Boston", "02129": "Charlestown", "02130": "Jamaica Plain", "02131": "Roslindale",
        "02132": "West Roxbury", "02134": "Allston", "02135": "Brighton", "02136": "Hyde Park", "02126": "Mattapan",
        "02121": "Dorchester", "02122": "Dorchester", "02124": "Dorchester", "02125": "Dorchester", "02119": "Roxbury",
        "02113": "North End", "02118": "South End", "02210": "Seaport & Fort Point"}
def hood(r):
    a = r["AREA"].strip()
    if a:
        a = a.split("'s ")[0] if "'s " in a else a
        return ROLL.get(a, a)
    return ZIPS.get(str(r["ZIP_CODE"]).strip()[:5].zfill(5), "")
b = df["town"] == "Boston"
df["hood"] = ""
df.loc[b, "hood"] = df[b].apply(hood, axis=1)
T = {"SF": "sf", "CC": "condo", "MF": "multi"}
df["t"] = df["PROP_TYPE"].map(T)
S = df["SETTLED"]
PER = {  # key: (label, start, end_exclusive, yoy_start, yoy_end_exclusive)
  "ytd": ("2026 so far (Jan 1–Dec 29)", "2026-01-01", "2026-12-30", "2025-01-01", "2025-12-30"),
  "q":   ("Sep–Nov 2026", "2026-09-01", "2026-12-01", "2025-09-01", "2025-12-01"),
  "m":   ("November 2026", "2026-11-01", "2026-12-01", "2025-11-01", "2025-12-01"),
  "y25": ("2025 (full year)", "2025-01-01", "2026-01-01", "2024-01-01", "2025-01-01"),
  "y24": ("2024 (full year)", "2024-01-01", "2025-01-01", "2023-01-01", "2024-01-01"),
  "y23": ("2023 (full year)", "2023-01-01", "2024-01-01", "2022-01-01", "2023-01-01"),
  "y22": ("2022 (full year)", "2022-01-01", "2023-01-01", None, None),
}
# Yearly trend points for each area (the last year is year to date)
YEARS = [("2022", "2022-01-01", "2023-01-01"), ("2023", "2023-01-01", "2024-01-01"), ("2024", "2024-01-01", "2025-01-01"),
         ("2025", "2025-01-01", "2026-01-01"), ("2026", "2026-01-01", "2026-12-30")]
FIRST, ASOF = "2021-07-01", "2026-12-29"
def stats(g):
    p = g["SALE_PRICE"].where(g["SALE_PRICE"] >= 10000)
    sq = g["SQUARE_FEET"].where(g["SQUARE_FEET"] >= 200)
    lp = g["LIST_PRICE"].where(g["LIST_PRICE"] > 0)
    ppsf = (p / sq).dropna(); stl = (p / lp).dropna(); dom = g["MARKET_TIME"].dropna(); dto = g["DAYS_TO_OFFER"].dropna()
    op = g["ORIG_PRICE"].where(g["ORIG_PRICE"] > 0); cut = (lp < op)[lp.notna() & op.notna()]
    return {"sold": int(len(g)), "price": int(round(p.median())) if p.notna().any() else None,
            "dom": int(round(dom.median())) if len(dom) else None,
            "ppsf": int(round(ppsf.median())) if len(ppsf) else None,
            "stl": round(float(stl.median()), 4) if len(stl) else None,
            "above": round(float((stl > 1).mean()), 3) if len(stl) else None,
            "dto": int(round(dto.median())) if len(dto) else None,
            "cut": round(float(cut.mean()), 3) if len(cut) else None}
def block(sub):
    out = {}
    for k, (lab, a, z, ya, yz) in PER.items():
        cur = sub[(S.loc[sub.index] >= a) & (S.loc[sub.index] < z)]
        prv = sub[(S.loc[sub.index] >= ya) & (S.loc[sub.index] < yz)] if ya else None
        per = {}
        for tk in ["all", "sf", "condo", "multi"]:
            c = cur if tk == "all" else cur[cur["t"] == tk]
            if not len(c): continue
            s = stats(c)
            if prv is not None:
                p = prv if tk == "all" else prv[prv["t"] == tk]
                if len(p):
                    ps = stats(p)
                    s["price_yoy"] = round(s["price"] / ps["price"] - 1, 4) if s["price"] and ps["price"] else None
                    s["sold_yoy"] = round(s["sold"] / ps["sold"] - 1, 4) if ps["sold"] else None
            per[tk] = s
        if per: out[k] = per
    return out
def med(g):
    p = g["SALE_PRICE"].where(g["SALE_PRICE"] >= 10000).dropna()
    return int(round(p.median())) if len(p) else None
def trend(sub):
    out = {}
    for tk in ["all", "sf", "condo", "multi"]:
        g0 = sub if tk == "all" else sub[sub["t"] == tk]
        pts = []
        for y, a, z in YEARS:
            g = g0[(S.loc[g0.index] >= a) & (S.loc[g0.index] < z)]
            pts.append([med(g), int(len(g))] if len(g) else [None, 0])
        if any(n for _, n in pts): out[tk] = pts
    return out
coords = json.load(open("src/_data/maTownCoords.json")) if os.path.exists("src/_data/maTownCoords.json") else {}
areas = [{"name": "Massachusetts", "kind": "state", "parent": "", "p": block(df), "tr": trend(df)}]
for town, sub in df.groupby("town"):
    a = {"name": town, "kind": "town", "parent": "", "p": block(sub), "tr": trend(sub)}
    if town in coords: a["lat"], a["lon"] = coords[town]
    areas.append(a)
for h, sub in df[b & (df["hood"] != "")].groupby("hood"):
    areas.append({"name": h, "kind": "neighborhood", "parent": "Boston", "p": block(sub), "tr": trend(sub)})

# Cape Cod, the Islands and the Berkshires are partly covered by other MLSs
PARTIAL = set("""Barnstable|Bourne|Brewster|Chatham|Dennis|Eastham|Falmouth|Harwich|Mashpee|Orleans|Provincetown|Sandwich|Truro|Wellfleet|Yarmouth|Aquinnah|Chilmark|Edgartown|Gosnold|Oak Bluffs|Tisbury|West Tisbury|Nantucket|Adams|Alford|Becket|Cheshire|Clarksburg|Dalton|Egremont|Florida|Great Barrington|Hancock|Hinsdale|Lanesborough|Lee|Lenox|Monterey|Mount Washington|New Ashford|New Marlborough|North Adams|Otis|Peru|Pittsfield|Richmond|Sandisfield|Savoy|Sheffield|Stockbridge|Tyringham|Washington|West Stockbridge|Williamstown|Windsor""".split("|"))
for a in areas:
    if a["kind"] == "town" and a["name"] in PARTIAL: a["partial"] = 1
# Statewide month by month, by property type
mk = S.dt.strftime("%Y-%m")
months = sorted(m for m in mk.dropna().unique() if m >= FIRST[:7])
monthly = {"months": months}
for tk in ["all", "sf", "condo", "multi"]:
    g0 = df if tk == "all" else df[df["t"] == tk]
    by = {m: g for m, g in g0.groupby(mk.loc[g0.index])}
    monthly[tk] = [[med(by[m]), int(len(by[m]))] if m in by else [None, 0] for m in months]
data = {"source": "MLS Property Information Network, Inc.", "asof": ASOF, "first": FIRST,
        "periods": {k: v[0] for k, v in PER.items()}, "default_period": "ytd",
        "years": [y for y, _, _ in YEARS], "monthly": monthly,
        "has_active": False, "total_sales": int(((S >= FIRST) & (S <= ASOF)).sum()), "areas": areas}
OUT = sys.argv[2] if len(sys.argv) > 2 else "src/_data/marketMA.json"
json.dump(data, open(OUT, "w"), separators=(",", ":"), ensure_ascii=False)
print("areas", len(areas), "towns", sum(a["kind"]=="town" for a in areas), "hoods", sum(a["kind"]=="neighborhood" for a in areas),
      "no coords", sum(a["kind"]=="town" and "lat" not in a for a in areas), "bytes", os.path.getsize(OUT))
print("Boston hood assigned", int((b & (df["hood"]!="")).sum()), "of", int(b.sum()))
st = areas[0]["p"]
for k in st: print(k, st[k]["all"])
print("months", months[0], "to", months[-1], len(months))
print("trend MA all", areas[0]["tr"]["all"])
print("settled outside files' range", int(((S < FIRST) | (S > ASOF) | S.isna()).sum()))
