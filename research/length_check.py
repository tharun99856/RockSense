"""How often would the length checks raise a false alarm on real, honest logs? Sets the app's limits."""
import json, pathlib
import numpy as np, pandas as pd
H = pathlib.Path(__file__).parent; D = H / "data/gwells"
L = pd.read_csv(D / "lithology.csv", low_memory=False, usecols=[0, 1, 2]); L.columns = ["id", "a", "b"]
W = pd.read_csv(D / "well.csv", low_memory=False, usecols=["well_tag_number", "total_depth_drilled_ft-bgl", "bedrock_depth_ft-bgl", "construction_end_date"]); 
W = W.rename(columns={"well_tag_number": "id", "total_depth_drilled_ft-bgl": "depth", "bedrock_depth_ft-bgl": "rock", "construction_end_date": "t"}).set_index("id")
W = W[W.depth.between(30, 2000)]
j = L.groupby("id").b.max().to_frame("bottom").join(W, how="inner")
gap = j.depth - j.bottom
out = {"lengthWells": len(j), "within20ft": round(float((gap.abs() <= 20).mean()), 4), "billLongerThanLayersBy20": round(float((gap > 20).mean()), 4)}
C = pd.read_csv(D / "casing.csv", low_memory=False); print(list(C.columns))
to = [c for c in C.columns if "to_" in c][0]
k = C.groupby("well_tag_number")[to].max().to_frame("casing").join(W[W.rock.between(1, 500)], how="inner").dropna(subset=["casing"])
past = k.casing - k.rock
out |= {"casingWells": len(k), "casingPastRockMedian": float(past.median()), "casingPastRock90": float(past.quantile(.9)), "casingPastRock95": float(past.quantile(.95))}
json.dump(out, open(H / "length_results.json", "w"), indent=1); print(out)
