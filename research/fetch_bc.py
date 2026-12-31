"""Download the public British Columbia well database (GWELLS, about 20 MB) and unpack the tables used here.

Licence: Open Government Licence - British Columbia. Owner and address columns are never read.
"""

import io, pathlib, urllib.request, zipfile

URL = "https://s3.ca-central-1.amazonaws.com/gwells-export/export/v2/gwells.zip"
OUT = pathlib.Path(__file__).parent / "data" / "gwells"
OUT.mkdir(parents=True, exist_ok=True)
with urllib.request.urlopen(URL, timeout=300) as r:
    z = zipfile.ZipFile(io.BytesIO(r.read()))
for name in ("well.csv", "lithology.csv", "casing.csv"):
    (OUT / name).write_bytes(z.read(name))
    print(name, "saved")
