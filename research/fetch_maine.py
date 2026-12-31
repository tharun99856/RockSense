"""Download real hard-rock well records from the Maine Geological Survey's public service.

Addresses, owners' tax-map numbers and driller names are never requested.
Source: Maine Geological Survey, Water Well Database (MGS_Wells_Database).
"""

import csv, json, pathlib, sys, time, urllib.parse, urllib.request

URL = (
    "https://services1.arcgis.com/RbMX0mRVOFNTdLzd/ArcGIS/rest/services/"
    "MGS_Wells_Database/FeatureServer/0/query"
)
FIELDS = [
    "OBJECTID",
    "DRILL_DATE",
    "WELL_LOCATION_TOWN",
    "WELL_TYPE",
    "CASING_LENGTH_FT",
    "OVERBURDEN_THICKNESS_FT",
    "WELL_DEPTH_FT",
    "WELL_YIELD_GPM",
    "HYDROFRACTURE",
    "GEOTHERMAL_WELL",
    "LOCATION_METHOD",
    "LATITUDE",
    "LONGITUDE",
]
FIELDS += [f"VEIN{i}_{k}" for i in range(1, 5) for k in ("DEPTH_FT", "YIELD_GPM")]
OUT = pathlib.Path(__file__).parent / "data" / "maine_wells.csv"


def page(last_id):
    q = {
        "where": f"OBJECTID>{last_id} AND LATITUDE>0 AND WELL_DEPTH_FT>0",
        "outFields": ",".join(FIELDS),
        "orderByFields": "OBJECTID",
        "resultRecordCount": 2000,
        "returnGeometry": "false",
        "f": "json",
    }
    for attempt in range(5):
        try:
            with urllib.request.urlopen(URL + "?" + urllib.parse.urlencode(q), timeout=90) as r:
                d = json.load(r)
            if "error" in d:
                raise RuntimeError(d["error"])
            return [f["attributes"] for f in d["features"]]
        except Exception as e:
            print("retry", attempt, e, file=sys.stderr)
            time.sleep(3 * (attempt + 1))
    raise SystemExit("gave up")


rows, last = 0, 0
with OUT.open("w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, FIELDS)
    w.writeheader()
    while True:
        got = page(last)
        if not got:
            break
        w.writerows(got)
        rows += len(got)
        last = got[-1]["OBJECTID"]
print(rows, "wells saved to", OUT.name)
