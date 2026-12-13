"""Compute v4 editorial points on comparable evidence only. Read JSON from stdin."""
import json
import sys

WEIGHTS = dict(S=30, A=25, C=25, D=15, T=5)
POINTS = {f"{key}{i}": weight // 5 for key, weight in WEIGHTS.items() for i in range(1, 6)}


def summary(row):
    if not isinstance(row, dict) or set(row) - POINTS.keys():
        raise ValueError("Expected an object with criterion IDs S1 through T5 per scorecard")
    known = {k: v for k, v in row.items() if v is not None}
    if any(type(v) not in (int, float) or v not in (0, 0.5, 1) for v in known.values()):
        raise ValueError("Use 0, 0.5, 1 or null")
    def counts(keys):
        return {"earned": sum(POINTS[k] * known[k] for k in keys),
                "assessable": sum(POINTS[k] for k in keys)}
    result = counts(known)
    result["total_100"] = result["earned"] if result["assessable"] == 100 else None
    result["unknown"] = sorted(POINTS.keys() - known.keys())
    result["dimensions"] = {key: counts([i for i in known if i.startswith(key)]) for key in WEIGHTS}
    return result


def score(data):
    if not isinstance(data, dict) or not data or set(data) - {"current", "proposed"}:
        raise ValueError("Supply current and/or proposed")
    result = {k: summary(row) for k, row in data.items()}
    if len(data) == 2:
        shared = [k for k in POINTS if all(row.get(k) is not None for row in data.values())]
        before, after = [summary({k: data[version][k] for k in shared})
                         for version in ("current", "proposed")]
        result["comparison"] = dict(ids=shared, assessable=before["assessable"],
                                    current=before["earned"], proposed=after["earned"],
                                    delta=after["earned"] - before["earned"] if shared else None)
    return result


if __name__ == "__main__":
    try:
        print(json.dumps(score(json.load(sys.stdin)), indent=2))
    except ValueError as exc:
        sys.exit(str(exc))
