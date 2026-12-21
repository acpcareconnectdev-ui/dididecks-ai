#!/usr/bin/env python3
"""Draw the data charts in a designed HTML deck, in place of their tables.

Usage:  python3 draw_charts.py deck.html [--out charted.html] [--report report.json]

A designer (or /remake-deck's design step) writes each chart as an ordinary table with
its evidence references, inside a figure that names the chart kind:

    <figure data-chart-kind="bar">
      <figcaption>Revenue</figcaption>
      <table><tbody>
        <tr><th>2024</th><td data-source-refs="F5">$1.2M</td></tr>
        <tr class="projected"><th>2026</th><td data-source-refs="F6">$7.5M</td></tr>
      </tbody></table>
    </figure>

Kinds: bar, hbar, line, market (nested TAM/SAM/SOM circles), share (stacked).
This script finds each such figure, draws its SVG chart from the numbers in the cells
(data_charts.py, from Deck V4), and leaves any table it cannot draw safely untouched,
saying why. Standard library only; no network, no model.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import xml.etree.ElementTree as ET
from html.entities import name2codepoint
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from data_charts import render_data_charts  # noqa: E402

ET.register_namespace("", "http://www.w3.org/2000/svg")

_FIGURE = re.compile(r"<figure\b[^>]*\bdata-chart-kind\s*=[^>]*>.*?</figure\s*>", re.IGNORECASE | re.DOTALL)
_NAMED_ENTITY = re.compile(r"&([A-Za-z][A-Za-z0-9]*);")
_VOID = re.compile(r"<(br|hr|img|wbr)\b([^>]*?)(?<!/)>", re.IGNORECASE)


def _xml_safe(fragment: str) -> str:
    """HTML fragments allow named entities and unclosed void tags; XML doesn't."""
    def entity(match: re.Match) -> str:
        name = match.group(1)
        if name in {"amp", "lt", "gt", "quot", "apos"}:
            return match.group(0)
        code = name2codepoint.get(name)
        return f"&#{code};" if code else html.escape(match.group(0))
    return _VOID.sub(r"<\1\2/>", _NAMED_ENTITY.sub(entity, fragment))


def draw(source: str) -> tuple[str, list[dict]]:
    report: list[dict] = []

    def replace(match: re.Match) -> str:
        fragment = match.group(0)
        try:
            root = ET.fromstring(f"<div>{_xml_safe(fragment)}</div>")
        except ET.ParseError as error:
            report.append({"ordinal": len(report) + 1, "status": "left_as_authored", "reason": f"not_well_formed: {error}"})
            return fragment
        entry = render_data_charts(root)[0]
        entry["ordinal"] = len(report) + 1
        report.append(entry)
        if entry.get("status") != "drawn":
            return fragment
        figure = root[0]
        out = ET.tostring(figure, encoding="unicode", method="html")
        # ElementTree puts the SVG namespace on the outermost element; in HTML it belongs on <svg>.
        out = out.replace(' xmlns="http://www.w3.org/2000/svg"', "", 1)
        return out.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1)

    return _FIGURE.sub(replace, source), report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("deck", type=Path)
    parser.add_argument("--out", type=Path, help="write here instead of replacing the input file")
    parser.add_argument("--report", type=Path, help="also write the per-figure report as JSON")
    args = parser.parse_args(argv)

    charted, report = draw(args.deck.read_text(encoding="utf-8"))
    (args.out or args.deck).write_text(charted, encoding="utf-8")
    if args.report:
        args.report.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    for entry in report:
        if entry.get("status") == "drawn":
            print(f"figure {entry['ordinal']}: drew a {entry['kind']} chart ({entry['rows']} rows)")
        else:
            print(f"figure {entry['ordinal']}: left as a table ({entry.get('reason')})")
    if not report:
        print("No <figure data-chart-kind> found.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
