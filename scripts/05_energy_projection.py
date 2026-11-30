#!/usr/bin/env python3
"""
Viz 3 input - "Projected electricity consumption by data centres".

Source: EIA Annual Energy Outlook, Table 5, "Commercial Sector Key Indicators
and Consumption", the `Data Center Servers` end-use line. Two series are taken
from the same table:

  delivered   Energy Consumption by End Use        what arrives at the building
  total       Total Energy Consumption by End Use  delivered + the losses burned
                                                   at the power plant to make it

The gap between the two is the point. Electricity is roughly a third efficient
by the time it reaches a rack, so a chart that plots only the delivered line
quietly hides about half the energy the sector actually costs.

THE CAVEAT THAT HAS TO BE ON THE CHART
--------------------------------------
EIA's own footnote 1 says standalone data centres are *not* modelled as a
distinct building type in NEMS, and footnote 4 says this line covers servers in
all commercial buildings, including on-premise server rooms. So this is the
commercial-sector server load, not a census of hyperscale campuses. It is the
shape of the trend from the official US projection, not a total. The chart says
so, in the same way the choropleth says NAICS 518 is broader than data centres.

UNITS
-----
EIA publishes quadrillion Btu. Our audience is young adults who, by our own
audience note, "are unfamiliar with energy units and cannot easily picture what
the numbers mean". So every figure is also written out in TWh and in homes:

  1 quadrillion Btu = 293.07 TWh      (exact: 1e15 Btu / 3.412142e9 Btu per GWh)
  1 average US home = 10,500 kWh/yr   (EIA RECS / EPS, rounded)

Run:  python3 scripts/05_energy_projection.py
"""

import json
import pathlib

import openpyxl

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "eia_aeo_tab5.xlsx"
OUT = ROOT / "data" / "processed"

TWH_PER_QUAD = 1e15 / 3.412142e9 / 1000      # 293.07
KWH_PER_HOME_YEAR = 10_500

LABEL = "Data Center Servers"
SECTION_DELIVERED = "Energy Consumption by End Use"
SECTION_TOTAL = "Total Energy Consumption by End Use"


def load_rows(ws):
    """Every row as (section, label, values), section being the last unindented
    label seen above it. The sheet has no merged header cells to key off, so
    the indentation is the only structure there is."""
    rows = []
    section = ""
    for r in ws.iter_rows(values_only=True):
        label = r[1]
        text = "" if label is None else str(label)
        if text.strip() and not text.startswith("   "):
            section = text.strip()
        rows.append((section, text.strip(), r))
    return rows


def main():
    wb = openpyxl.load_workbook(RAW, data_only=True)
    ws = wb[wb.sheetnames[0]]
    rows = load_rows(ws)

    # Provenance, straight out of the sheet rather than typed in here.
    meta_cells = {}
    for _, _, r in rows[:8]:
        if r[2] and r[3]:
            meta_cells[str(r[2]).strip()] = str(r[3]).strip()
        if r[2] and str(r[2]).strip() == "Release Date" and r[4]:
            meta_cells["Release Date"] = str(r[4]).strip()

    # The year header is the row whose label column starts the table.
    years = None
    for _, label, r in rows:
        if label.startswith("Key Indicators and Consumption"):
            years = [c for c in r[2:] if isinstance(c, int)]
            break
    if not years:
        raise SystemExit("could not find the year header row in Table 5")

    def series(section):
        for sec, label, r in rows:
            if sec.startswith(section) and label.startswith(LABEL):
                vals = [c for c in r[2:] if isinstance(c, float)]
                # The sheet ends each row with a growth rate; drop it.
                return vals[: len(years)]
        raise SystemExit(f"no {LABEL!r} row under {section!r}")

    delivered = series(SECTION_DELIVERED)
    total = series(SECTION_TOTAL)

    OUT.mkdir(parents=True, exist_ok=True)
    out_rows = []
    for i, year in enumerate(years):
        d_quad, t_quad = delivered[i], total[i]
        d_twh, t_twh = d_quad * TWH_PER_QUAD, t_quad * TWH_PER_QUAD
        out_rows.append({
            "year": year,
            "delivered_quad_btu": round(d_quad, 5),
            "total_quad_btu": round(t_quad, 5),
            "delivered_twh": round(d_twh, 2),
            "total_twh": round(t_twh, 2),
            "losses_twh": round(t_twh - d_twh, 2),
            # The relatable unit. Homes, not terawatt hours.
            "delivered_homes_millions": round(d_twh * 1e9 / KWH_PER_HOME_YEAR / 1e6, 2),
            "total_homes_millions": round(t_twh * 1e9 / KWH_PER_HOME_YEAR / 1e6, 2),
        })

    cols = list(out_rows[0].keys())
    with (OUT / "dc_energy_projection.csv").open("w") as f:
        f.write(",".join(cols) + "\n")
        for row in out_rows:
            f.write(",".join(str(row[c]) for c in cols) + "\n")

    first, last = out_rows[0], out_rows[-1]
    meta = {
        "source": "US Energy Information Administration, Annual Energy Outlook, "
                  "Table 5: Commercial Sector Key Indicators and Consumption",
        "url": "https://www.eia.gov/outlooks/aeo/tables_ref.php",
        "report": meta_cells.get("Report", ""),
        "scenario": meta_cells.get("Scenario", ""),
        "release_date": meta_cells.get("Release Date", ""),
        "series_label": LABEL,
        "first_year": first["year"],
        "last_year": last["year"],
        "twh_per_quad_btu": round(TWH_PER_QUAD, 4),
        "kwh_per_home_year": KWH_PER_HOME_YEAR,
        "delivered_twh_first": first["delivered_twh"],
        "delivered_twh_last": last["delivered_twh"],
        "total_twh_first": first["total_twh"],
        "total_twh_last": last["total_twh"],
        "growth_multiple_delivered": round(last["delivered_twh"] / first["delivered_twh"], 2),
        "caveat": "EIA does not model standalone data centres as a distinct building "
                  "type. This line is server energy across all commercial buildings, "
                  "including on-premise server rooms, so it is the shape of the "
                  "official projection and not a census of hyperscale campuses.",
    }
    (OUT / "dc_energy_meta.json").write_text(json.dumps(meta, indent=2) + "\n")

    print(f"dc_energy_projection.csv  {len(out_rows)} rows  "
          f"{first['year']}-{last['year']}")
    print(f"  delivered {first['delivered_twh']:.0f} -> {last['delivered_twh']:.0f} TWh "
          f"({meta['growth_multiple_delivered']}x)")
    print(f"  total     {first['total_twh']:.0f} -> {last['total_twh']:.0f} TWh")


if __name__ == "__main__":
    main()
