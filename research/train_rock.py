"""Train the rock-layer model on wells drilled before 2015, then test it once on wells drilled later.

Choices (penalty, model type, clues) are made by cross-validation inside the older wells only.

An earlier version also used small water readings on the way down and scored better (1.6% on the later wells).
It was dropped: many drillers never write small readings down, so the gain came partly from who takes notes,
and it told the helper that damp dust is bad news.
"""

import json, pathlib, sys
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

H = pathlib.Path(__file__).parent
rng = np.random.default_rng(7)


def load(target):
    d = json.load(open(H / f"data/rock_rows_{target}.json"))
    R = d["rows"]
    g = lambda k: np.array([r[k] for r in R], float)
    return d, np.array([r["clues"] for r in R], float), g("hit"), g("seen"), g("test") == 1, g("id"), g("area"), g("ft")


def loss(y, p, w):  # a stretch only half drilled while dry counts as half
    p = np.clip(p, 0.002, 0.995)
    return -(y * np.log(p) + (1 - y) * w * np.log(1 - p))


def linear(X, y, w, C):
    mean, spread = X.mean(0), X.std(0) + 1e-9
    m = LogisticRegression(C=C, max_iter=2000).fit((X - mean) / spread, y, sample_weight=w)
    return lambda Z: m.predict_proba((Z - mean) / spread)[:, 1], (m, mean, spread)


def trees(X, y, w, leaf):
    # A better area, broken rock and rusty rock may raise the chance or leave it alone, never lower it.
    up = [1, 0, 0, 1, 1, 1, 0][: X.shape[1]]
    m = HistGradientBoostingClassifier(max_iter=120, learning_rate=0.05, max_leaf_nodes=6, min_samples_leaf=leaf, l2_regularization=5, monotonic_cst=up, random_state=1).fit(X, y, sample_weight=w)
    return lambda Z: m.predict_proba(Z)[:, 1], m


def cv(fit, X, y, w, g):
    out = np.zeros(len(y))
    for a, b in GroupKFold(5).split(X, y, g):
        out[b] = fit(X[a], y[a], w[a])[0](X[b])
    return loss(y, out, w).mean()


def gain(y, p, q, w, g, n=1000):
    """How much lower the error of p is than that of q, in %, with a 95% range from resampling whole wells."""
    ids, k = np.unique(g, return_inverse=True)
    a = np.bincount(k, loss(y, p, w)); b = np.bincount(k, loss(y, q, w))
    draws = [(lambda i: 100 * (1 - a[i].sum() / b[i].sum()))(rng.integers(0, len(ids), len(ids))) for _ in range(n)]
    return round(100 * (1 - a.sum() / b.sum()), 2), [round(x, 2) for x in np.percentile(draws, [2.5, 97.5])]


def export(m, names):
    """Trees as plain lists for the phone: [clue, cut, left, right] at a fork, [value] at a leaf."""
    trees_out = []
    for (p,) in m._predictors:
        t = []
        for n in p.nodes:
            assert not n["is_categorical"]
            t.append([round(float(n["value"]), 5)] if n["is_leaf"] else [int(n["feature_idx"]), float(n["num_threshold"]), int(n["left"]), int(n["right"])])
        trees_out.append(t)
    return {"clues": names, "base": float(np.ravel(m._baseline_prediction)[0]), "trees": trees_out}


def run(target, final):
    d, X, y, w, test, g, area, ft = load(target)
    tr, T = ~test, test
    names = d["clues"]
    kinds = {f"linear {C}": (lambda C: lambda a, b, c: linear(a, b, c, C))(C) for C in (0.01, 0.1, 1)}
    kinds |= {f"trees {n}": (lambda n: lambda a, b, c: trees(a, b, c, n))(n) for n in (40, 100)}
    pick, scores = {}, {}
    # The fair opponent sees the neighbours and the depth, is fitted the same way, and never sees the rock.
    for name, cols in {"noRock": [0, 1], "rock": list(range(len(names)))}.items():
        s = {k: cv(f, X[tr][:, cols], y[tr], w[tr], g[tr]) for k, f in kinds.items()}
        best = min(s, key=s.get)
        pick[name], scores[name] = kinds[best](X[tr][:, cols], y[tr], w[tr])[0](X[T][:, cols]), {"chosen": best, **{k: round(v, 5) for k, v in s.items()}}
        if final and name == "rock":
            assert best.startswith("trees")
            _, m = kinds[best](X[tr], y[tr], w[tr])
            json.dump(export(m, names), open(H.parent / "app/data/rock-model.json", "w"), separators=(",", ":"))
            k = np.flatnonzero(T)[::97]
            json.dump({"clues": X[k].tolist(), "chance": m.predict_proba(X[k])[:, 1].tolist()}, open(H.parent / "tests/rock-model-check.json", "w"))
    yt, wt, gt, ftt, P = y[T], w[T], g[T], ft[T], {**pick, "area": area[T]}
    res = {"target": target, "olderWellsScores": scores, "trainWells": len(np.unique(g[tr])), "testWells": len(np.unique(gt)), "testDecisions": int(T.sum()), "foundNext": round(yt.mean(), 3)}
    for k in P:
        res["auc_" + k] = round(roc_auc_score(yt, P[k]), 3)
    res["rockVsNoRock"], res["rockVsRange"] = gain(yt, P["rock"], P["noRock"], wt, gt)
    res["rockVsArea"], res["rockVsAreaRange"] = gain(yt, P["rock"], P["area"], wt, gt)
    res["sameDepth"] = []
    for f in (100, 200, 300, 400):
        i = ftt == f
        row = {"at": f, "n": int(i.sum())}
        for k in ("rock", "noRock"):
            o = np.argsort(P[k][i], kind="stable"); n = len(o) // 5
            row[k + "Best"], row[k + "Worst"] = round(yt[i][o[-n:]].mean(), 3), round(yt[i][o[:n]].mean(), 3)
        r = X[T][i][:, names.index("rustNear")] > 0
        row |= {"rust": round(yt[i][r].mean(), 3), "rustN": int(r.sum()), "noRust": round(yt[i][~r].mean(), 3)}
        res["sameDepth"].append(row)
    o = np.argsort(P["rock"])
    res["honest"] = [{"said": round(P["rock"][c].mean(), 3), "happened": round(yt[c].mean(), 3), "n": len(c)} for c in np.array_split(o, 8)]
    print(json.dumps(res, indent=1))
    return res


main = run(5, True)
other = run(10, False)
json.dump({"main": main, "at10": other, "counts": json.load(open(H / "data/bc_counts.json"))}, open(H / "rock_results.json", "w"), indent=1)
