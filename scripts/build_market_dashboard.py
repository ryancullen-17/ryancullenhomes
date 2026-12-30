"""Build the market dashboard files: one JSON per area in src/data/market/ (served at /data/market/<slug>.json).

Usage (from the repo root):  python3 -I scripts/build_market_dashboard.py "<folder with massachusetts_sold_YYYY-MM.csv>"
Run it after scripts/build_market_data.py, with the same folder. Update ASOF, LAST_FULL_YEAR and YTD below each month.
Only medians, shares and counts are written. Addresses, agents, offices, remarks and showing fields are never read."""
import sys, json, glob, os, re, shutil
import pandas as pd, numpy as np

ASOF = "2026-12-29"             # last settled date in the files
FIRST_MONTH = "2021-07"
YEARS = [2022, 2023, 2024, 2025, 2026]   # 2026 = year to date
SEASON_YEARS = (2022, 2025)              # full years used for best-time-to-list
BANDS = [0, 300_000, 500_000, 700_000, 1_000_000, 1_500_000, 2_000_000, np.inf]
BAND_LABELS = ["Under $300K", "$300K–$500K", "$500K–$700K", "$700K–$1M", "$1M–$1.5M", "$1.5M–$2M", "$2M+"]
DTO_BINS = [-1, 7, 14, 30, 60, 90, np.inf]
DTO_LABELS = ["0–7 days", "8–14 days", "15–30 days", "31–60 days", "61–90 days", "91+ days"]
OUT = "src/data/market"

cols = ["PROP_TYPE", "TOWN", "AREA", "ZIP_CODE", "SALE_PRICE", "LIST_PRICE", "ORIG_PRICE", "SETTLED_DATE", "LIST_DATE",
        "MARKET_TIME", "DAYS_TO_OFFER", "SQUARE_FEET", "NO_BEDROOMS", "YEAR_BUILT", "HOA_FEE_CC", "TAXES", "TOTAL_RENT_MF",
        "NO_UNITS_MF", "ACRE"]
files = sorted(glob.glob(sys.argv[1].rstrip("/") + "/massachusetts_sold_*.csv"))
df = pd.concat([pd.read_csv(f, dtype=str, encoding="latin-1", keep_default_na=False, usecols=cols) for f in files], ignore_index=True)
num = lambda s: pd.to_numeric(s.str.replace(r"[^0-9.]", "", regex=True), errors="coerce")
for c in ["SALE_PRICE", "LIST_PRICE", "ORIG_PRICE", "MARKET_TIME", "DAYS_TO_OFFER", "SQUARE_FEET", "NO_BEDROOMS",
          "YEAR_BUILT", "HOA_FEE_CC", "TAXES", "TOTAL_RENT_MF", "NO_UNITS_MF", "ACRE"]:
    df[c] = num(df[c])
df["settled"] = pd.to_datetime(df["SETTLED_DATE"].str.split().str[0], errors="coerce")
df["listed"] = pd.to_datetime(df["LIST_DATE"].str.split().str[0], errors="coerce")
print("rows", len(df), flush=True)

# Same town and neighborhood rules as build_market_data.py
FIX = {"Foxboro": "Foxborough", "Manchester": "Manchester-by-the-Sea", "Middleboro": "Middleborough",
       "New Marlboro": "New Marlborough", "North Attleboro": "North Attleborough"}
df["town"] = df["TOWN"].str.replace(r",\s*MA$", "", regex=True).replace(FIX)
df = df[df["town"] != "Other"].copy()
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
isb = df["town"] == "Boston"
df["hood"] = ""
df.loc[isb, "hood"] = df[isb].apply(hood, axis=1)
df["t"] = df["PROP_TYPE"].map({"SF": "sf", "CC": "condo", "MF": "multi"})

# Per-sale measures
p = df["SALE_PRICE"].where(df["SALE_PRICE"] >= 10000)
lp = df["LIST_PRICE"].where(df["LIST_PRICE"] > 0)
op = df["ORIG_PRICE"].where(df["ORIG_PRICE"] > 0)
sq = df["SQUARE_FEET"].where(df["SQUARE_FEET"] >= 200)
df["price"] = p
df["ppsf"] = p / sq
df["stl"] = p / lp
df["sto"] = p / op
df["over"] = (df["stl"] > 1).where(df["stl"].notna())
df["under"] = (df["stl"] < 1).where(df["stl"].notna())
df["prem"] = (p - lp).where(df["stl"] > 1)                       # dollars over asking, when over
df["disc"] = (1 - df["stl"]).where(df["stl"] < 1)                 # share under asking, when under
df["cut"] = (lp < op).where(lp.notna() & op.notna())
df["cutpct"] = ((op - lp) / op).where(lp < op)
df["dto"] = df["DAYS_TO_OFFER"].where(df["DAYS_TO_OFFER"] >= 0)
df["mt"] = df["MARKET_TIME"].where(df["MARKET_TIME"] >= 0)
df["sqft"] = sq
df["yb"] = df["YEAR_BUILT"].where((df["YEAR_BUILT"] >= 1700) & (df["YEAR_BUILT"] <= 2027))
df["newc"] = (df["yb"] >= df["settled"].dt.year - 1).where(df["yb"].notna())
df["hoa"] = df["HOA_FEE_CC"].where((df["t"] == "condo") & (df["HOA_FEE_CC"] > 0) & (df["HOA_FEE_CC"] < 10000))
df["tax"] = df["TAXES"].where((df["TAXES"] >= 500) & (df["TAXES"] < p * 0.05))
rent = df["TOTAL_RENT_MF"].where((df["t"] == "multi") & (df["TOTAL_RENT_MF"] >= 500))
y = rent * 12 / p
df["yield"] = y.where((y >= 0.01) & (y <= 0.2))
df["acre"] = df["ACRE"].where((df["t"] == "sf") & (df["ACRE"] > 0) & (df["ACRE"] < 50))
beds = df["NO_BEDROOMS"]
df["beds"] = np.where(beds >= 5, "5+", np.where(beds >= 1, beds.fillna(0).astype(int).astype(str), ""))
df["band"] = pd.cut(df["price"], BANDS, labels=False, right=False)
df["dtob"] = pd.cut(df["dto"], DTO_BINS, labels=False)
df["year"] = df["settled"].dt.year
df["month"] = df["settled"].dt.strftime("%Y-%m")
df["quarter"] = df["settled"].dt.year.astype("Int64").astype(str) + "Q" + df["settled"].dt.quarter.astype("Int64").astype(str)
df["lyear"] = df["listed"].dt.year
df["lmon"] = df["listed"].dt.month
df = df[df["month"] >= FIRST_MONTH]

# One row per sale per area it belongs to (state, town, Boston neighborhood), then per type (all and its own type)
keep = ["town", "hood", "t", "price", "ppsf", "stl", "sto", "over", "under", "prem", "disc", "cut", "cutpct", "dto", "mt", "sqft",
        "yb", "newc", "hoa", "tax", "yield", "acre", "beds", "band", "dtob", "year", "month", "quarter", "lyear", "lmon"]
d = df[keep]
parts = [d.assign(area="state|Massachusetts"), d.assign(area="town|" + d["town"]),
         d[d["hood"] != ""].assign(area="neighborhood|" + d.loc[d["hood"] != "", "hood"])]
x = pd.concat(parts, ignore_index=True)
x = pd.concat([x.assign(type="all"), x[x["t"].notna()].assign(type=x.loc[x["t"].notna(), "t"])], ignore_index=True)
print("expanded rows", len(x), flush=True)
G = ["area", "type"]

def r0(v): return None if pd.isna(v) else int(round(v))
def r3(v): return None if pd.isna(v) else round(float(v), 3)
def r4(v): return None if pd.isna(v) else round(float(v), 4)

# Monthly and quarterly series: n, price, $/sqft, days to offer, sale-to-list, share over asking, share with a price cut
def series(key):
    g = x.groupby(G + [key])
    s = pd.DataFrame({"n": g.size(), "price": g["price"].median(), "ppsf": g["ppsf"].median(), "dto": g["dto"].median(),
                      "stl": g["stl"].median(), "over": g["over"].mean(), "cut": g["cut"].mean()})
    return s
mon = series("month"); qtr = series("quarter")
months = sorted(df["month"].dropna().unique()); quarters = sorted(df["quarter"].dropna().unique())
print("series done", flush=True)

# Yearly, with every measure
g = x.groupby(G + ["year"])
yr = pd.DataFrame({"n": g.size(), "price": g["price"].median(), "ppsf": g["ppsf"].median(), "dto": g["dto"].median(),
                   "mt": g["mt"].median(), "stl": g["stl"].median(), "sto": g["sto"].median(), "over": g["over"].mean(),
                   "under": g["under"].mean(), "prem": g["prem"].median(), "disc": g["disc"].median(), "cut": g["cut"].mean(),
                   "cutpct": g["cutpct"].median(), "sqft": g["sqft"].median(), "yb": g["yb"].median(), "newc": g["newc"].mean(),
                   "hoa": g["hoa"].median(), "hoa_n": g["hoa"].count(), "tax": g["tax"].median(), "gy": g["yield"].median(),
                   "gy_n": g["yield"].count(), "acre": g["acre"].median()})
bands = x.dropna(subset=["band"]).groupby(G + ["year", "band"]).size()
bedg = x[x["beds"] != ""].groupby(G + ["year", "beds"])
beds_t = pd.DataFrame({"n": bedg.size(), "price": bedg["price"].median(), "ppsf": bedg["ppsf"].median()})
dtob = x.dropna(subset=["dtob"]).groupby(G + ["year", "dtob"]).size()
print("yearly done", flush=True)

# Best time to list: by month listed, for listings from full years; price premium vs that area's median for the list year
sx = x[(x["lyear"] >= SEASON_YEARS[0]) & (x["lyear"] <= SEASON_YEARS[1]) & x["price"].notna()].copy()
base = sx.groupby(G + ["lyear"])["price"].median().rename("base")
sx = sx.join(base, on=G + ["lyear"])
sx["idx"] = sx["price"] / sx["base"]
sg = sx.groupby(G + ["lmon"])
season = pd.DataFrame({"n": sg.size(), "idx": sg["idx"].median(), "dto": sg["dto"].median(), "over": sg["over"].mean(), "stl": sg["stl"].median()})
print("season done", flush=True)

def slug(area):
    kind, name = area.split("|", 1)
    s = re.sub(r"[^a-z0-9]+", "-", name.lower().replace("&", "and").replace("–", "-")).strip("-")
    return {"state": "state", "town": "town", "neighborhood": "hood"}[kind] + "-" + s

def rows_for(frame, area, tp):
    try: return frame.loc[(area, tp)]
    except KeyError: return None

if os.path.isdir(OUT): shutil.rmtree(OUT)
os.makedirs(OUT)
index = {}
total = x[x["type"] == "all"].groupby("area").size()
for area in sorted(x["area"].unique()):
    kind, name = area.split("|", 1)
    out = {"name": name, "kind": kind, "asof": ASOF, "types": {}}
    big = total.get(area, 0) >= 600   # monthly lines only where there are enough sales to read them
    for tp in ["all", "sf", "condo", "multi"]:
        Y = rows_for(yr, area, tp)
        if Y is None or Y["n"].sum() == 0: continue
        T = {}
        def ser(frame, keys):
            f = rows_for(frame, area, tp)
            if f is None: return None
            f = f.reindex(keys)
            return [[0, None, None, None, None, None, None] if pd.isna(r.n) else
                    [int(r.n), r0(r.price), r0(r.ppsf), r0(r.dto), r4(r.stl), r3(r.over), r3(r.cut)] for r in f.itertuples()]
        if big: T["m"] = ser(mon, months)
        T["q"] = ser(qtr, quarters)
        Yr = Y.reindex(YEARS)
        T["y"] = [None if pd.isna(r.n) else {
            "n": int(r.n), "price": r0(r.price), "ppsf": r0(r.ppsf), "dto": r0(r.dto), "mt": r0(r.mt), "stl": r4(r.stl), "sto": r4(r.sto),
            "over": r3(r.over), "under": r3(r.under), "prem": r0(r.prem), "disc": r4(r.disc), "cut": r3(r.cut), "cutpct": r4(r.cutpct),
            "sqft": r0(r.sqft), "yb": r0(r.yb), "newc": r3(r.newc), "hoa": r0(r.hoa) if r.hoa_n >= 5 else None, "tax": r0(r.tax),
            "yield": r4(r.gy) if r.gy_n >= 5 else None, "acre": r3(r.acre)} for r in Yr.itertuples()]
        B = rows_for(bands, area, tp)
        T["bands"] = [[int(B.get((yv, bi), 0)) if B is not None else 0 for bi in range(len(BAND_LABELS))] for yv in YEARS]
        BD = rows_for(beds_t, area, tp)
        T["beds"] = [[[int(BD.loc[(yv, b)].n), r0(BD.loc[(yv, b)].price), r0(BD.loc[(yv, b)].ppsf)] if BD is not None and (yv, b) in BD.index else [0, None, None]
                      for b in ["1", "2", "3", "4", "5+"]] for yv in YEARS]
        D = rows_for(dtob, area, tp)
        T["dtob"] = [[int(D.get((yv, bi), 0)) if D is not None else 0 for bi in range(len(DTO_LABELS))] for yv in YEARS]
        SN = rows_for(season, area, tp)
        if SN is not None:
            SN = SN.reindex(range(1, 13))
            T["season"] = [[0, None, None, None, None] if pd.isna(r.n) else [int(r.n), r4(r.idx), r0(r.dto), r3(r.over), r4(r.stl)] for r in SN.itertuples()]
        out["types"][tp] = T
    s = slug(area)
    json.dump(out, open(f"{OUT}/{s}.json", "w"), separators=(",", ":"), ensure_ascii=False)
    index[area] = s

meta = {"asof": ASOF, "months": months, "quarters": quarters, "years": YEARS, "ytd_year": YEARS[-1],
        "season_years": list(SEASON_YEARS), "bands": BAND_LABELS, "dto_bins": DTO_LABELS, "beds": ["1", "2", "3", "4", "5+"],
        "slugs": index}
json.dump(meta, open(f"{OUT}/index.json", "w"), separators=(",", ":"), ensure_ascii=False)
sizes = [os.path.getsize(f) for f in glob.glob(f"{OUT}/*.json")]
print("files", len(sizes), "total MB", round(sum(sizes) / 1e6, 2), "largest KB", round(max(sizes) / 1e3, 1))
st = json.load(open(f"{OUT}/state-massachusetts.json"))["types"]["all"]
for yv, r in zip(YEARS, st["y"]): print(yv, {k: r[k] for k in ["n", "price", "dto", "over", "cut", "cutpct", "hoa", "tax", "yield", "newc"]})
print("season", st["season"])
print("DONE")
