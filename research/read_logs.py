"""Turn real drillers' logs into the same simple layers a helper taps into the app.

Every note is reduced to: soil, soft rock, hard rock or broken rock, plus rusty colour and the depth
of any water reading. A note about something at a stated depth ("fracture @ 295") is placed at that
depth, so that a test standing at 200 ft can never see it.
"""

import json, pathlib, re
import numpy as np, pandas as pd

D = pathlib.Path(__file__).parent / "data"
L = pd.read_csv(D / "gwells/lithology.csv", low_memory=False)
L.columns = ["id", "a", "b", "raw", "desc", "mat", "hard", "col", "flow", "unit", "obs"]
W = pd.read_csv(
    D / "gwells/well.csv", low_memory=False,
    usecols=["well_tag_number", "latitude_Decdeg", "longitude_Decdeg", "construction_end_date",
             "total_depth_drilled_ft-bgl", "finished_well_depth_ft-bgl", "well_yield_usgpm",
             "well_yield_unit_code", "bedrock_depth_ft-bgl", "hydro_fracturing_performed"],
)
W = W.rename(columns={
    "well_tag_number": "id", "latitude_Decdeg": "lat", "longitude_Decdeg": "lon", "construction_end_date": "t",
    "total_depth_drilled_ft-bgl": "drilled", "finished_well_depth_ft-bgl": "finished", "well_yield_usgpm": "yld",
    "well_yield_unit_code": "yunit", "bedrock_depth_ft-bgl": "bedrock", "hydro_fracturing_performed": "hydro"})

ROCK = re.compile(r"granit|bedrock|\brocks?\b|basalt|volcan|schist|gneiss|quartz|sandstone|shale|conglom|siltst|mudst|limest|argill|andesit|diorit|slate|lava|greenst|feldsp|crystal|marble|sand stone")
LOOSE = re.compile(r"boulder|cobble|gravel|clay|\btill\b|hardpan|\bsoil|\bsilt\b|overburden|\bfill\b|\bsand\b|loam|peat")
BROKEN = re.compile(r"fract|frac\b|fracs|broken|crack|fissur|\bfault|crumbl|shatter|\bseam")
SOFT = re.compile(r"\bsoft|weather|rotten|decomp|crumbl")
HARD = re.compile(r"\bhard\b|harder|solid|\bdense\b|competent")
RUST = re.compile(r"\brust|iron|stain|oxid|\bbrown|\bred\b|orange")
NUM = r"(\d{1,4}(?:\.\d+)?)"
AT = re.compile(r"(?:@|\bat\b|from)\s*" + NUM + r"\s*(?:'|ft|feet|\b)(?!\s*(?:/|us|i)?\s*g)")
# "5 gpm @ 190'", "190' - 5 gpm", "126' (.5 gpm)"
GPM = r"(\d*\.?\d+|\d+\s*/\s*\d+|\d+\s+\d+/\d+)\s*(?:us|i)?\.?\s*(?:gpm|g\.p\.m)"
FLOW_AT = re.compile(GPM + r"\.?\s*(?:@|at|-)\s*" + NUM + r"\s*(?:'|ft|feet)")
AT_FLOW = re.compile(NUM + r"\s*(?:'|ft|feet)\s*(?:\(|-|=|@|:)?\s*" + GPM)


def number(s):
    s = s.strip()
    try:
        if "/" in s:
            whole, _, frac = s.rpartition(" ")
            a, b = (frac or s).split("/")
            return (float(whole) if whole.strip() else 0) + float(a) / float(b)
        return float(s)
    except (ValueError, ZeroDivisionError):
        return None


def readings(txt, a, b, flow):
    """[(depth, gallons a minute)] stated in one note, or None if water is reported but its depth is unclear."""
    got = [(float(d), number(g)) for g, d in FLOW_AT.findall(txt)] + [(float(d), number(g)) for d, g in AT_FLOW.findall(txt)]
    got = [(d, g) for d, g in got if g is not None and a <= d <= b and 0 < g < 500]
    if got:
        return sorted(set(got))
    amount = flow if flow > 0 else None
    if amount is None:
        m = re.search(GPM, txt)
        amount = number(m.group(1)) if m else None
    if not amount or amount >= 500:
        return []
    depths = [float(x) for x in AT.findall(txt) if a <= float(x) <= b]
    if len(depths) == 1:
        return [(depths[0], amount)]
    return [(b, amount)] if b - a <= 50 else None


def layers_of(rows):
    out, water = [], []
    for r in rows:
        if not (r.b > r.a >= 0):
            continue
        txt = " ".join(str(x) for x in (r.raw, r.mat, r.obs) if isinstance(x, str)).lower()
        rock = bool(ROCK.search(txt)) and not re.search(r"boulder|cobble", txt)
        if not rock and not LOOSE.search(txt) and out and out[-1]["rock"]:
            rock = True  # "fractured", "same", "hard grey": still in the rock above
        got = readings(txt, r.a, r.b, r.flow if r.flow == r.flow else 0)
        if got is None:
            return None
        water += got
        hard = str(r.hard).lower()
        soft = bool(SOFT.search(txt)) or "soft" in hard
        col = str(r.col).lower()
        spots = [float(x) for x in AT.findall(txt) if r.a <= float(x) <= r.b] if BROKEN.search(txt) else []
        out.append({"from": r.a, "to": r.b, "rock": rock,
                    "kind": "soil" if not rock else "broken" if BROKEN.search(txt) and not spots else "weathered" if soft else "hard",
                    "rust": bool(RUST.search(txt)) or col in ("brown", "red", "rust-coloured", "tan"),
                    "saidHard": bool(HARD.search(txt)) or hard in ("hard", "very hard"),
                    "spots": spots})
    return out, water


def main():
    W["year"] = pd.to_numeric(W.t.astype(str).str[:4], errors="coerce")
    W["depth"] = W.drilled.fillna(W.finished)
    W["depth"] = W[["depth", "finished"]].max(axis=1)
    ok = W[W.lat.between(48, 60.1) & W.lon.between(-139.1, -114) & W.year.between(1985, 2026) & W.depth.between(30, 2000)
           & W.yld.between(0, 500) & W.yunit.isin(["GPM", "USGPM", "IGM", "DRY"])].set_index("id")
    counts = {"wells in file": len(W), "usable place, date, depth and yield": len(ok)}
    ll = L[L.id.isin(ok.index)].sort_values(["id", "a", "b"])
    out, why = [], {"no rock layers": 0, "water depth unclear": 0, "layers do not reach the bottom": 0}
    for i, rows in ll.groupby("id", sort=False):
        got = layers_of(list(rows.itertuples()))
        if got is None:
            why["water depth unclear"] += 1
            continue
        layers, water = got
        w = ok.loc[i]
        rock = [x for x in layers if x["rock"]]
        if not rock or sum(x["to"] - x["from"] for x in rock) < 0.5 * w.depth:
            why["no rock layers"] += 1
            continue
        if max(x["to"] for x in layers) < 0.9 * w.depth:
            why["layers do not reach the bottom"] += 1
            continue
        # A well with no reading is kept and marked. Leaving such wells out would leak the answer: "no water yet"
        # would then always mean "some is coming", which nobody beside a real rig could know.
        water.sort()
        out.append({"lat": round(w.lat, 5), "lon": round(w.lon, 5), "t": str(w.t)[:10], "year": int(w.year), "depthFt": float(w.depth),
                    "yield": float(w.yld), "water": water, "layers": [{k: v for k, v in x.items() if k != "rock"} for x in layers]})
    out.sort(key=lambda x: x["t"])
    json.dump(out, open(D / "bc_logs.json", "w"))
    counts.update({"left out: " + k: v for k, v in why.items()})
    counts["kept"] = len(out)
    counts["kept without any water reading"] = sum(not x["water"] for x in out)
    json.dump(counts, open(D / "bc_counts.json", "w"), indent=1)
    print(json.dumps(counts, indent=1))
    y = np.array([x["yield"] for x in out])
    print("yield>=5:", (y >= 5).mean().round(3), ">=10:", (y >= 10).mean().round(3))
    kinds = pd.Series([l["kind"] for x in out for l in x["layers"]]).value_counts()
    print(kinds.to_dict(), "rust", np.mean([l["rust"] for x in out for l in x["layers"]]).round(3))


main()
