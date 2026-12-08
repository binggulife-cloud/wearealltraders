"""Generate the public museum fixtures using only mathematical curves and a fixed seed."""
import csv
import datetime as dt
import hashlib
import json
import math
import random
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "app" / "data"
TOTAL_DAYS = 950
KNOTS = [0, 90, 160, 250, 340, 410, 495, 565, 605, 665, 730, 810, 865, 910, 949]
CASES = [
    (
        "컵앤핸들 돌파형",
        "Cup and handle",
        [24, 27, 25, 42, 56, 72, 50, 71, 66, 94, 88, 134, 162, 144, 136],
    ),
    (
        "고변동성 베이스 돌파형",
        "Volatile base",
        [18, 25, 21, 38, 54, 38, 60, 43, 61, 86, 78, 122, 148, 128, 119],
    ),
    (
        "IPO 베이스 급등형",
        "IPO base surge",
        [22, 24, 33, 27, 46, 63, 52, 62, 59, 89, 83, 131, 174, 152, 145],
    ),
]
FIELDS = ["date", "o", "h", "l", "c", "v", "maShort", "maLong", "benchmark", "rs"]
RELEASE = "synthetic-v1"


def daily(case, anchors):
    rng = random.Random(803 + case)
    rows = []
    day = dt.date(2021, 1, 4)
    start = 75 if case == 3 else 0
    for i in range(TOTAL_DAYS):
        if i >= start:
            k = next(j for j in range(1, len(KNOTS)) if i <= KNOTS[j])
            t = (i - KNOTS[k - 1]) / (KNOTS[k] - KNOTS[k - 1])
            level = anchors[k - 1] + t * (anchors[k] - anchors[k - 1])
            # Tighter volatility during handle / base contraction (565..608)
            in_handle = 565 <= i <= 608
            in_breakout = 609 <= i <= 645
            in_climax = 845 <= i <= 885
            wave_amp = 0.009 if in_handle else (0.025 if case == 2 else 0.015)
            noise_amp = 0.008 if in_handle else 0.015
            close = level * (1 + wave_amp * math.sin(i * 0.85) + rng.uniform(-noise_amp, noise_amp))
            opening = (rows[-1]["c"] if rows else close) * rng.uniform(0.987, 1.013)
            base_vol = rng.uniform(0.45, 1.15) * 980_000
            if in_handle:
                base_vol *= 0.58  # volume dry-up in handle
            elif in_breakout:
                base_vol *= 2.25  # institutional breakout surge
            elif 160 <= i <= 190:
                base_vol *= 1.65  # 1st stage breakout
            elif in_climax or i >= 905:
                base_vol *= 2.10  # climax / distribution churning
            high_mult = rng.uniform(1.002, 1.012 if in_handle else 1.021)
            low_mult = rng.uniform(0.988 if in_handle else 0.979, 0.998)
            bm = round(3700 + i * 1.85 + 115 * math.sin(i / 38) + 45 * math.cos(i / 17), 2)
            rows.append(
                dict(
                    zip(
                        FIELDS[:6],
                        (
                            day.isoformat(),
                            round(opening, 2),
                            round(max(opening, close) * high_mult, 2),
                            round(min(opening, close) * low_mult, 2),
                            round(close, 2),
                            round(base_vol),
                        ),
                    ),
                    benchmark=bm,
                )
            )
        day += dt.timedelta(days=3 if day.weekday() == 4 else 1)
    return rows


def weekly(rows):
    weeks = {}
    for row in rows:
        week = dt.date.fromisoformat(row["date"]).isocalendar()[:2]
        weeks.setdefault(week, []).append(row)
    return [
        dict(
            date=w[-1]["date"],
            o=w[0]["o"],
            h=max(r["h"] for r in w),
            l=min(r["l"] for r in w),
            c=w[-1]["c"],
            v=sum(r["v"] for r in w),
            benchmark=w[-1]["benchmark"],
        )
        for w in weeks.values()
    ]


def indicators(rows, short, long):
    base = rows[0]["c"] / rows[0]["benchmark"]
    for i, row in enumerate(rows):
        for key, period in (("maShort", short), ("maLong", long)):
            row[key] = round(sum(x["c"] for x in rows[i - period + 1 : i + 1]) / period, 4) if i + 1 >= period else None
        row["rs"] = round(row["c"] / row["benchmark"] / base * 100, 4)
    return rows


def tags(rows, case):
    offset = 75 if case == 3 else 0
    base_start = 400 - offset
    base_end = 608 - offset
    pivot = max(row["h"] for row in rows[base_start:base_end])
    index = next(i for i in range(base_end, len(rows)) if rows[i]["c"] > pivot)
    candidates = [
        ("base-contraction", "베이스 수축", "Base contraction", 585 - offset, 602 - offset, None),
        ("first-close-above-pivot", "피벗 돌파", "Pivot breakout", index, index, pivot),
        ("range-expansion", "클라이맥스 변동폭 확대", "Climax range expansion", 862 - offset, 862 - offset, None),
    ]
    return [
        dict(
            id=rule,
            kind="line" if price else "tag",
            tag=ko,
            tagEn=en,
            startDate=rows[anchor]["date"],
            knownAt=rows[max(anchor, known)]["date"],
            price=price,
            ruleId=rule,
            ruleVersion=1,
            confidence="illustrative",
            author="WAT synthetic fixture",
            releaseId=RELEASE,
            evidence={
                "close": rows[anchor]["c"],
                "range": round(rows[anchor]["h"] - rows[anchor]["l"], 2),
                "volume": rows[anchor]["v"],
                "pivot": price,
            },
        )
        for rule, ko, en, anchor, known, price in candidates
    ]


def main():
    charts, files = [], []
    folder = DATA / "charts"
    folder.mkdir(parents=True, exist_ok=True)
    for case, (ko, en, anchors) in enumerate(CASES, 1):
        rows = daily(case, anchors)
        chart_id = f"SYN-{case:03}"
        series = {"daily": indicators(rows, 50, 200), "weekly": indicators(weekly(rows), 10, 40)}
        chart = dict(
            version=1,
            chartId=chart_id,
            instrumentId=chart_id,
            symbol=chart_id,
            title=ko,
            titleEn=en,
            exchange="SYNTHETIC",
            timeZone="UTC",
            currency="USD",
            priceBasis="splitAdjusted",
            sourceId=RELEASE,
            releaseId=RELEASE,
            volumeUnit="shares",
            benchmarkId="SYN-SP500",
            series=series,
            annotations=tags(rows, case),
        )
        charts.append(chart)
        path = folder / f"{chart_id}.json"
        path.write_text(json.dumps(chart, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        outputs = [(path, sum(map(len, series.values())))]
        for tf, bars in series.items():
            path = folder / f"{chart_id}-{tf}.csv"
            with path.open("w", newline="", encoding="utf-8") as file:
                writer = csv.DictWriter(file, fieldnames=FIELDS, lineterminator="\n")
                writer.writeheader()
                writer.writerows(bars)
            outputs.append((path, len(bars)))
        for path, count in outputs:
            data = path.read_bytes()
            files.append(
                dict(
                    path=str(path.relative_to(DATA)),
                    sha256=hashlib.sha256(data).hexdigest(),
                    bytes=len(data),
                    rows=count,
                    format=path.suffix[1:],
                    rightsId="WAT-SYNTHETIC-1",
                )
            )
    manifest = dict(
        schemaVersion=1,
        releaseId=RELEASE,
        charts=[c["chartId"] for c in charts],
        files=files,
        sources=[
            dict(
                id=RELEASE,
                rightsId="WAT-SYNTHETIC-1",
                license="CC0-1.0",
                provenance="Independently generated from mathematical curves and seeded noise",
                benchmark="Synthetic S&P 500 proxy",
                methodologyVersion=1,
            )
        ],
    )
    (DATA / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    (DATA / "catalog.js").write_text(
        "window.WAT_DEMOS = " + json.dumps(charts, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
