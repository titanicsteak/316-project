#!/usr/bin/env python3
"""
Draft-viz input - "How much solid waste do data centres generate?"

Source: Google's 2025 Environmental Report, the waste table on p.109, which
reports data centres and offices separately. Only the data centre block is
taken here. Google is not the industry, but it is the one hyperscaler that
publishes an audited waste figure split into diverted and disposed, so it is
the only series of this kind we can stand behind.

The split is the whole reason this is a stacked bar and not a single bar: the
total went up every year, and so did the part that still went to landfill or
an incinerator, even while the diversion *rate* held around 83%. A rate that
holds steady while the base grows is the quiet version of the same story the
rest of this piece tells.

Parsed out of the text layer of the PDF rather than retyped, so the numbers in
the chart can be traced back to a line in data/raw/google_env_waste.txt.

Run:  python3 scripts/06_waste.py
"""

import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "google_env_waste.txt"
OUT = ROOT / "data" / "processed"

# The three blocks on the page, in order. We want the first.
BLOCK = "Data centers"


def numbers(line):
    """Every thousands-separated integer on a line, in order."""
    return [int(n.replace(",", "")) for n in re.findall(r"\b\d{1,3}(?:,\d{3})+\b|\b\d+\b", line)]


def main():
    text = RAW.read_text()
    lines = text.splitlines()

    # The header row carries the years; everything below is positional.
    years = None
    start = None
    for i, line in enumerate(lines):
        if "Waste generation" in line and "Unit" in line:
            years = [n for n in numbers(line) if 2000 < n < 2100]
            start = i
            break
    if not years:
        raise SystemExit("could not find the waste table header")

    # The block label sits between its own rows in the text layer, so take the
    # first diverted/disposed pair after the header and check the label is
    # nearby rather than assuming a fixed offset.
    window = lines[start: start + 14]
    if not any(BLOCK in ln for ln in window):
        raise SystemExit(f"{BLOCK!r} block not found under the waste header")

    diverted = disposed = subtotal = rate = None
    for line in window:
        if diverted is None and "Waste diverted" in line:
            diverted = numbers(line)[-len(years):]
        elif disposed is None and "Waste disposed" in line:
            disposed = numbers(line)[-len(years):]
        elif subtotal is None and "Subtotal waste generated" in line:
            subtotal = numbers(line)[-len(years):]
        elif rate is None and "Waste diversion rate" in line:
            rate = numbers(line)[-len(years):]

    if not all([diverted, disposed, subtotal, rate]):
        raise SystemExit("waste table is missing a row")

    # The published subtotal is the check on our parse, not a third series.
    for i, year in enumerate(years):
        if diverted[i] + disposed[i] != subtotal[i]:
            raise SystemExit(
                f"{year}: {diverted[i]} + {disposed[i]} != published {subtotal[i]}")

    OUT.mkdir(parents=True, exist_ok=True)
    cols = ["year", "diverted_t", "disposed_t", "total_t", "diversion_rate_pct"]
    with (OUT / "google_dc_waste.csv").open("w") as f:
        f.write(",".join(cols) + "\n")
        for i, year in enumerate(years):
            f.write(f"{year},{diverted[i]},{disposed[i]},{subtotal[i]},{rate[i]}\n")

    meta = {
        "source": "Google 2025 Environmental Report, waste table, p.109",
        "url": "https://www.rivista.ai/wp-content/uploads/2025/06/"
               "google-2025-environmental-report.pdf",
        "scope": "Google-owned and -operated data centres only. Offices are "
                 "reported separately on the same page and are excluded here.",
        "unit": "metric tons",
        "first_year": years[0],
        "last_year": years[-1],
        "total_first": subtotal[0],
        "total_last": subtotal[-1],
        "disposed_first": disposed[0],
        "disposed_last": disposed[-1],
        "rate_first": rate[0],
        "rate_last": rate[-1],
        "note": "Google recalculated some earlier waste figures in 2024, so the "
                "2020-2023 values here are the restated ones printed in the 2025 "
                "report, not the numbers as first published.",
    }
    (OUT / "google_dc_waste_meta.json").write_text(json.dumps(meta, indent=2) + "\n")

    print(f"google_dc_waste.csv  {len(years)} rows  {years[0]}-{years[-1]}")
    print(f"  total    {subtotal[0]:,} -> {subtotal[-1]:,} t")
    print(f"  disposed {disposed[0]:,} -> {disposed[-1]:,} t "
          f"(diversion rate {rate[0]}% -> {rate[-1]}%)")


if __name__ == "__main__":
    main()
