"""data-charts.v1: draw data charts from the designer's own grounded tables.

Copied unchanged (apart from this note) from Deck V4,
backend/app/services/rendering/data_charts.py. Run it on a designed HTML deck with
draw_charts.py in this folder.

The final designer cannot be trusted to compute chart geometry by hand, so it
writes the numbers as an ordinary table inside ``<figure data-chart-kind>``
and this module draws the chart. Three rules keep the result honest:

* Geometry comes only from the numbers in the table cells.
* Every value label is the cell's own text with the cell's own evidence
  references, so the compiler checks it against the evidence exactly as it
  would have checked the table cell.
* A table that cannot be drawn safely (a value without evidence, mixed units,
  a range, too many rows) is left untouched as a table.

No model call, no network, no new dependency.
"""
from __future__ import annotations

import math
import re
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Any

POLICY = "data-charts.v1"

_HTML_NS = "{http://www.w3.org/1999/xhtml}"
_SVG_NS = "{http://www.w3.org/2000/svg}"

_KIND_ALIASES = {
    "bar": "bar", "column": "bar", "columns": "bar",
    "hbar": "hbar", "bars": "hbar", "comparison": "hbar",
    "line": "line", "trend": "line", "area": "line",
    "market": "market", "tam-sam-som": "market", "nested": "market",
    "share": "share", "stacked": "share", "donut": "share", "pie": "share",
}
KINDS = frozenset(_KIND_ALIASES.values())

_WIDTH = 1200
# Sizes are in chart units (1200 wide). A figure at half the slide width shows
# them at 0.8, which keeps short labels above the 18px proof floor and labels
# of four or more words above the 24px floor.
_MIN_LABEL = 26
_MIN_PHRASE = 32
_CHAR = 0.6  # average glyph advance in em; deliberately a little generous
_PROJECTED_CLASSES = {"projected", "projection", "forecast", "target", "plan", "planned", "estimate", "estimated"}
_PROJECTED_LABEL = re.compile(
    r"(?i)(?:\b(?:20\d\d|fy\s?\d\d(?:\d\d)?)\s?e\b|\b(?:proj(?:ected|ection)?|forecast|target|plan(?:ned)?|est(?:imate|imated)?)\b)"
)
_EMPTY_VALUES = {"", "-", "–", "—", "n/a", "na", "tbd"}
_SCALES = {
    "k": 1e3, "thousand": 1e3, "m": 1e6, "mm": 1e6, "mn": 1e6, "million": 1e6,
    "b": 1e9, "bn": 1e9, "billion": 1e9, "t": 1e12, "tn": 1e12, "trillion": 1e12,
}
_VALUE = re.compile(
    r"^(?P<open>\()?\s*(?P<sign>[-+−–])?\s*(?P<currency>[$€£¥₹]|[A-Z]{3}\s)?\s*(?P<sign2>[-+−–])?\s*"
    r"(?P<number>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*"
    r"(?P<scale>(?:thousand|million|billion|trillion|bn|mm|mn|tn|[kKmMbBtT])(?![A-Za-z]))?\s*"
    r"(?P<mark>%|x|×)?\s*(?P<close>\))?\s*(?P<unit>[A-Za-z][A-Za-z/ ]{0,17})?$"
)


@dataclass(frozen=True)
class _Cell:
    text: str
    refs: str
    value: float | None = None
    unit: tuple[str, str, str] | None = None


@dataclass(frozen=True)
class _Row:
    label: _Cell
    values: tuple[_Cell, ...]
    projected: bool


class _Skip(Exception):
    """This table stays a table; the reason is recorded in the manifest."""


def _local(tag: object) -> str:
    return tag.rsplit("}", 1)[-1] if isinstance(tag, str) else ""


def _text_of(element: ET.Element) -> str:
    return " ".join("".join(element.itertext()).split())


def parse_value(text: str) -> tuple[float, tuple[str, str, str]] | None:
    """Read one displayed figure. Returns its number and its unit signature."""
    match = _VALUE.match(" ".join(text.split()))
    if not match:
        return None
    if bool(match["open"]) != bool(match["close"]):
        return None
    number = float(match["number"].replace(",", ""))
    scale = (match["scale"] or "").lower()
    unit = (match["unit"] or "").strip().lower()
    if scale and unit and not match["currency"] and scale in {"m", "t", "b", "k"} and match["scale"].islower():
        # "12 m users" style input is ambiguous; refuse to guess.
        return None
    number *= _SCALES.get(scale, 1.0)
    negative = bool(match["open"]) or (match["sign"] or match["sign2"] or "") in {"-", "−", "–"}
    mark = "x" if match["mark"] in {"x", "×"} else (match["mark"] or "")
    return (-number if negative else number), ((match["currency"] or "").strip(), mark, unit)


def _refs(element: ET.Element, *fallbacks: ET.Element) -> str:
    for candidate in (element, *fallbacks):
        refs = " ".join((candidate.attrib.get("data-source-refs") or "").split())
        if refs:
            return refs
    return ""


def _read_table(figure: ET.Element, table: ET.Element) -> tuple[list[str], list[_Row]]:
    if any("data-bind" in node.attrib for node in figure.iter()):
        raise _Skip("metric_binding_present")
    rows = [node for node in table.iter() if _local(node.tag) == "tr"]
    parents = {child: parent for parent in table.iter() for child in parent}
    header: list[str] = []
    body: list[ET.Element] = []
    for index, row in enumerate(rows):
        cells = [cell for cell in row if _local(cell.tag) in {"th", "td"}]
        in_head = _local(parents.get(row, table).tag) == "thead"
        if not header and not body and (in_head or (index == 0 and len(rows) > 1 and all(_local(c.tag) == "th" for c in cells))):
            header = [_text_of(cell) for cell in cells]
            continue
        body.append(row)
    if any(int(cell.attrib.get(span, "1") or "1") != 1 for row in rows for cell in row for span in ("colspan", "rowspan")
           if _local(cell.tag) in {"th", "td"}):
        raise _Skip("merged_cells")
    parsed: list[_Row] = []
    width = None
    for row in body:
        cells = [cell for cell in row if _local(cell.tag) in {"th", "td"}]
        if len(cells) < 2:
            raise _Skip("row_without_value")
        if width is None:
            width = len(cells)
        if len(cells) != width or len(cells) > 4:
            raise _Skip("uneven_or_wide_rows")
        values: list[_Cell] = []
        for cell in cells[1:]:
            text = _text_of(cell)
            if text.lower() in _EMPTY_VALUES:
                values.append(_Cell(text="", refs=""))
                continue
            read = parse_value(text)
            if read is None:
                raise _Skip("value_not_a_single_number")
            refs = _refs(cell, row, table, figure)
            if not refs:
                # An unreferenced number must keep failing the way a table cell does.
                raise _Skip("value_without_evidence")
            values.append(_Cell(text=text, refs=refs, value=read[0], unit=read[1]))
        label_text = _text_of(cells[0])
        if not label_text:
            raise _Skip("row_without_label")
        own = _refs(cells[0])
        inherited = next((value.refs for value in values if value.refs), "")
        label_refs = own or (inherited if re.search(r"\d", label_text) else "")
        classes = set((row.attrib.get("class") or "").lower().split())
        status = (row.attrib.get("data-status") or "").lower()
        parsed.append(_Row(
            label=_Cell(text=label_text, refs=label_refs), values=tuple(values),
            projected=bool(classes & _PROJECTED_CLASSES) or status in _PROJECTED_CLASSES
            or bool(_PROJECTED_LABEL.search(label_text)),
        ))
    if len(parsed) < 2:
        raise _Skip("fewer_than_two_rows")
    numbers = [value for row in parsed for value in row.values if value.value is not None]
    if len(numbers) < 2:
        raise _Skip("fewer_than_two_values")
    if len({value.unit for value in numbers}) != 1:
        raise _Skip("mixed_units")
    if header and len(header) != width:
        header = []
    return header, parsed


# ── drawing ──────────────────────────────────────────────────────────────────

def _fit(texts: list[str], available: float, *, largest: int, smallest: int = _MIN_LABEL) -> int | None:
    longest = max((len(text) for text in texts), default=1) or 1
    size = min(largest, int(available / (_CHAR * longest)))
    if any(len(text.split()) >= 4 for text in texts):
        smallest = max(smallest, _MIN_PHRASE)
    return size if size >= smallest else None


def _paint(series: int) -> str:
    return f"var(--chart-{series + 1},currentColor)"


def _fmt(value: float) -> str:
    return f"{value:.2f}".rstrip("0").rstrip(".")


class _Canvas:
    def __init__(self, height: float, label: str) -> None:
        self.height = height
        self.root = ET.Element(_SVG_NS + "svg", {
            "viewBox": f"0 0 {_WIDTH} {_fmt(height)}", "role": "img", "aria-label": label[:180] or "Chart",
            "preserveAspectRatio": "xMidYMid meet",
            "style": "display:block;width:100%;height:auto;max-height:100%;overflow:visible",
        })

    def shape(self, tag: str, style: str, **attrs: float | str) -> None:
        ET.SubElement(self.root, _SVG_NS + tag, {
            **{key.replace("_", "-"): (_fmt(value) if isinstance(value, (int, float)) else value) for key, value in attrs.items()},
            "style": style,
        })

    def text(self, x: float, y: float, cell: _Cell | str, size: int, *, anchor: str = "middle", bold: bool = False) -> None:
        content, refs = (cell.text, cell.refs) if isinstance(cell, _Cell) else (cell, "")
        node = ET.SubElement(self.root, _SVG_NS + "text", {
            "x": _fmt(x), "y": _fmt(y), "text-anchor": anchor, "font-size": str(size),
            "font-weight": "700" if bold else "500", "fill": "currentColor",
        })
        if refs:
            node.attrib["data-source-refs"] = refs
        node.text = content


def _bar_style(series: int, count: int, projected: bool) -> str:
    opacity = (1.0, 0.58, 0.32)[series] if count > 1 else 1.0
    if projected:
        return (f"fill:{_paint(series)};fill-opacity:{_fmt(opacity * 0.3)};stroke:{_paint(series)};"
                "stroke-width:3;stroke-dasharray:10 8")
    return f"fill:{_paint(series)};fill-opacity:{_fmt(opacity)}"


def _legend_entries(names: list[str], projected: bool) -> list[tuple[str, str]]:
    entries = [(name, _bar_style(index, len(names), False)) for index, name in enumerate(names) if name]
    if len(entries) < 2:
        entries = []
    if projected:
        entries.append(("Projected", _bar_style(0, 1, True)))
    return entries


def _legend(canvas: _Canvas, names: list[str], projected: bool, y: float) -> None:
    x = 24.0
    entries = _legend_entries(names, projected)
    for name, style in entries:
        canvas.shape("rect", style, x=x, y=y - 22, width=28, height=28, rx=5)
        canvas.text(x + 40, y + 2, name, 28, anchor="start")
        x += 40 + _CHAR * 28 * len(name) + 44


def _series(header: list[str], rows: list[_Row]) -> tuple[int, list[str]]:
    count = len(rows[0].values)
    return count, (header[1:] if header else [""] * count)


def _draw_bar(header: list[str], rows: list[_Row], label: str) -> ET.Element:
    count, names = _series(header, rows)
    if len(rows) > 12 or count > 3:
        raise _Skip("too_many_rows_or_series")
    projected = any(row.projected for row in rows)
    shift = 0.0 if _legend_entries(names, projected) else 84.0
    left, right, top, bottom, height = 24.0, _WIDTH - 24.0, 100.0 - shift, 560.0 - shift, 640.0 - shift
    column = (right - left) / len(rows)
    bar = column * 0.74 / count
    value_size = _fit([v.text for row in rows for v in row.values], bar + (column * 0.2 / count), largest=36)
    label_size = _fit([row.label.text for row in rows], column * 0.94, largest=32)
    if value_size is None or label_size is None:
        raise _Skip("labels_do_not_fit")
    values = [v.value for row in rows for v in row.values if v.value is not None]
    low, high = min(0.0, min(values)), max(0.0, max(values))
    if high == low:
        raise _Skip("all_values_zero")
    plot_top = top + value_size + 12
    plot_bottom = bottom - (value_size + 12 if low < 0 else 0)
    def y_at(value: float) -> float:
        return plot_top + (plot_bottom - plot_top) * (high - value) / (high - low)
    canvas = _Canvas(height, label)
    _legend(canvas, names, projected, 44)
    zero = y_at(0.0)
    canvas.shape("line", "stroke:currentColor;stroke-opacity:.35;stroke-width:2", x1=left, y1=zero, x2=right, y2=zero)
    for row_index, row in enumerate(rows):
        start = left + column * row_index + column * 0.13
        for series, cell in enumerate(row.values):
            if cell.value is None:
                continue
            edge = y_at(cell.value)
            size = max(abs(zero - edge), 4.0 if cell.value else 0.0)
            box_top = zero - size if cell.value >= 0 else zero
            x = start + bar * series
            canvas.shape("rect", _bar_style(series, count, row.projected), x=x + 3, y=box_top, width=bar - 6, height=size, rx=6)
            text_y = box_top - 12 if cell.value >= 0 else box_top + size + value_size + 4
            canvas.text(x + bar / 2, text_y, cell, value_size, bold=True)
        canvas.text(left + column * (row_index + 0.5), bottom + label_size + 14, row.label, label_size)
    return canvas.root


def _draw_hbar(header: list[str], rows: list[_Row], label: str) -> ET.Element:
    count, names = _series(header, rows)
    if len(rows) > 10 or count > 2:
        raise _Skip("too_many_rows_or_series")
    values = [v.value for row in rows for v in row.values if v.value is not None]
    if min(values) < 0:
        raise _Skip("negative_values_need_a_bar_chart")
    high = max(values)
    if high <= 0:
        raise _Skip("all_values_zero")
    label_size = _fit([row.label.text for row in rows], _WIDTH * 0.36, largest=34)
    if label_size is None:
        raise _Skip("labels_do_not_fit")
    value_size = 36
    label_width = max(_CHAR * label_size * len(row.label.text) for row in rows) + 28
    value_width = max(_CHAR * value_size * len(v.text) for row in rows for v in row.values) + 24
    bar_left, bar_span = 24 + label_width, _WIDTH - 48 - label_width - value_width
    if bar_span < 240:
        raise _Skip("labels_do_not_fit")
    projected = any(row.projected for row in rows)
    legend = projected or (count > 1 and all(names))
    top = 84.0 if legend else 16.0
    bar_height, gap = (54.0, 38.0) if count == 1 else (42.0, 34.0)
    row_height = bar_height * count + gap
    canvas = _Canvas(top + row_height * len(rows), label)
    if legend:
        _legend(canvas, names, projected, 44)
    for row_index, row in enumerate(rows):
        y = top + row_height * row_index
        canvas.text(24, y + bar_height * count / 2 + label_size * 0.35, row.label, label_size, anchor="start")
        for series, cell in enumerate(row.values):
            if cell.value is None:
                continue
            width = max(bar_span * cell.value / high, 4.0 if cell.value else 0.0)
            bar_y = y + bar_height * series
            canvas.shape("rect", _bar_style(series, count, row.projected), x=bar_left, y=bar_y + 2, width=width, height=bar_height - 4, rx=6)
            canvas.text(bar_left + width + 16, bar_y + bar_height / 2 + value_size * 0.35, cell, value_size, anchor="start", bold=True)
    return canvas.root


def _draw_line(header: list[str], rows: list[_Row], label: str) -> ET.Element:
    count, names = _series(header, rows)
    if len(rows) > 16 or count > 3 or len(rows) < 3:
        raise _Skip("line_needs_three_to_sixteen_points")
    if any(cell.value is None for row in rows for cell in row.values):
        raise _Skip("line_has_gaps")
    values = [v.value for row in rows for v in row.values]
    low, high = min(0.0, min(values)), max(0.0, max(values))
    if high == low:
        raise _Skip("all_values_zero")
    every_point = count == 1
    end_width = 0.0 if every_point else max(_CHAR * 30 * len(row.values[i].text) for row in rows[-1:] for i in range(count)) + 28
    projected = any(row.projected for row in rows)
    shift = 0.0 if _legend_entries(names, projected) else 84.0
    left, right, top, bottom, height = 60.0, _WIDTH - 60.0 - end_width, 100.0 - shift, 560.0 - shift, 640.0 - shift
    step = (right - left) / (len(rows) - 1)
    value_size = _fit([row.values[0].text for row in rows], step * 0.92, largest=32) if every_point else 30
    label_size = _fit([row.label.text for row in rows], step * 0.92, largest=30)
    if value_size is None or label_size is None:
        raise _Skip("labels_do_not_fit")
    plot_top = top + value_size + 24
    def y_at(value: float) -> float:
        return plot_top + (bottom - plot_top) * (high - value) / (high - low)
    canvas = _Canvas(height, label)
    _legend(canvas, names, projected, 44)
    canvas.shape("line", "stroke:currentColor;stroke-opacity:.35;stroke-width:2", x1=left - 36, y1=y_at(0.0), x2=right + 36, y2=y_at(0.0))
    ends: list[tuple[float, _Cell]] = []
    for series in range(count):
        points = [(left + step * index, y_at(row.values[series].value)) for index, row in enumerate(rows)]
        opacity = (1.0, 0.62, 0.38)[series] if count > 1 else 1.0
        for index in range(len(points) - 1):
            dashed = ";stroke-dasharray:14 10" if rows[index + 1].projected else ""
            canvas.shape("line", f"stroke:{_paint(series)};stroke-opacity:{_fmt(opacity)};stroke-width:6;stroke-linecap:round{dashed}",
                         x1=points[index][0], y1=points[index][1], x2=points[index + 1][0], y2=points[index + 1][1])
        for index, (x, y) in enumerate(points):
            canvas.shape("circle", f"fill:{_paint(series)};fill-opacity:{_fmt(opacity)}", cx=x, cy=y, r=9)
            if every_point:
                canvas.text(x, y - 22, rows[index].values[series], value_size, bold=True)
        ends.append((points[-1][1], rows[-1].values[series]))
    if not every_point:
        placed = -1e9
        for y, cell in sorted(ends, key=lambda item: item[0]):
            placed = max(y + 10, placed + 36)
            canvas.text(right + 22, placed, cell, 30, anchor="start", bold=True)
    for index, row in enumerate(rows):
        canvas.text(left + step * index, bottom + label_size + 18, row.label, label_size)
    return canvas.root


def _single(rows: list[_Row], *, most: int) -> list[_Row]:
    if len(rows[0].values) != 1 or len(rows) > most:
        raise _Skip("needs_one_value_column")
    if any(row.values[0].value is None or row.values[0].value < 0 for row in rows):
        raise _Skip("needs_non_negative_values")
    return rows


def _draw_market(header: list[str], rows: list[_Row], label: str) -> ET.Element:
    rows = sorted(_single(rows, most=4), key=lambda row: -row.values[0].value)
    largest = rows[0].values[0].value
    if largest <= 0:
        raise _Skip("all_values_zero")
    height, radius, centre, floor = 620.0, 290.0, 320.0, 600.0
    value_size = _fit([row.values[0].text for row in rows], 500, largest=72, smallest=40)
    label_size = _fit([row.label.text for row in rows], 470, largest=34)
    if value_size is None or label_size is None:
        raise _Skip("labels_do_not_fit")
    canvas = _Canvas(height, label)
    opacities = {1: (0.85,), 2: (0.22, 0.85), 3: (0.16, 0.42, 0.9), 4: (0.14, 0.3, 0.55, 0.92)}[len(rows)]
    previous = radius + 30
    band = (height - 40) / len(rows)
    for index, row in enumerate(rows):
        # Area follows the number; a floor keeps the smallest layer visible.
        r = min(radius * max(math.sqrt(row.values[0].value / largest), 0.2), previous - 30)
        previous = r
        canvas.shape("circle", f"fill:{_paint(0)};fill-opacity:{_fmt(opacities[index])}", cx=centre, cy=floor - r, r=r)
    for index, row in enumerate(rows):
        y = 20 + band * index + band / 2
        canvas.shape("circle", f"fill:{_paint(0)};fill-opacity:{_fmt(opacities[index])}", cx=690, cy=y - value_size * 0.3, r=16)
        canvas.text(726, y, row.values[0], value_size, anchor="start", bold=True)
        canvas.text(726, y + label_size + 12, row.label, label_size, anchor="start")
    return canvas.root


def _draw_share(header: list[str], rows: list[_Row], label: str) -> ET.Element:
    rows = _single(rows, most=8)
    total = sum(row.values[0].value for row in rows)
    if total <= 0:
        raise _Skip("all_values_zero")
    columns = 1 if len(rows) <= 4 else 2
    width = (_WIDTH - 48) / columns
    value_size = 38
    value_width = max(_CHAR * value_size * len(row.values[0].text) for row in rows) + 24
    label_size = _fit([row.label.text for row in rows], width - 60 - value_width, largest=32)
    if label_size is None:
        raise _Skip("labels_do_not_fit")
    per_column = math.ceil(len(rows) / columns)
    canvas = _Canvas(150 + 74 * per_column + 10, label)
    ladder = (1.0, 0.72, 0.5, 0.34, 0.22, 0.6, 0.42, 0.28)
    x = 24.0
    for index, row in enumerate(rows):
        style = f"fill:{_paint(index % 4)};fill-opacity:{_fmt(ladder[index])}"
        span = (_WIDTH - 48) * row.values[0].value / total
        if span > 0:
            canvas.shape("rect", style, x=x + 2, y=16, width=max(span - 4, 2), height=92, rx=8)
        x += span
        column_x = 24 + width * (index // per_column)
        y = 150 + 74 * (index % per_column) + 44
        canvas.shape("rect", style, x=column_x, y=y - 28, width=32, height=32, rx=6)
        canvas.text(column_x + 48, y, row.values[0], value_size, anchor="start", bold=True)
        canvas.text(column_x + 48 + value_width, y, row.label, label_size, anchor="start")
    return canvas.root


_DRAW = {"bar": _draw_bar, "hbar": _draw_hbar, "line": _draw_line, "market": _draw_market, "share": _draw_share}


def render_data_charts(document: ET.Element) -> list[dict[str, Any]]:
    """Replace each chartable figure table with its drawn chart, in place.

    Returns one record per ``figure[data-chart-kind]`` saying whether it was
    drawn and, if not, why it stayed a table.
    """
    report: list[dict[str, Any]] = []
    figures = [node for node in document.iter()
               if _local(node.tag) == "figure" and "data-chart-kind" in node.attrib]
    for ordinal, figure in enumerate(figures, 1):
        requested = (figure.attrib.get("data-chart-kind") or "").strip().lower()
        kind = _KIND_ALIASES.get(requested)
        entry: dict[str, Any] = {"ordinal": ordinal, "requestedKind": requested[:40]}
        report.append(entry)
        tables = [node for node in figure.iter() if _local(node.tag) == "table"]
        if kind is None or len(tables) != 1:
            entry.update(status="left_as_authored", reason="unknown_kind" if kind is None else "needs_exactly_one_table")
            continue
        table = tables[0]
        caption = next((_text_of(node) for node in figure.iter() if _local(node.tag) == "figcaption"), "")
        try:
            header, rows = _read_table(figure, table)
            try:
                drawn, svg = kind, _DRAW[kind](header, rows, caption or requested)
            except _Skip as crowded:
                # Many or long labels read better as horizontal bars.
                if kind != "bar" or str(crowded) != "labels_do_not_fit":
                    raise
                drawn, svg = "hbar", _draw_hbar(header, rows, caption or requested)
        except _Skip as skipped:
            entry.update(status="left_as_table", reason=str(skipped))
            continue
        parent = next(node for node in figure.iter() if table in list(node))
        position = list(parent).index(table)
        svg.tail = table.tail
        parent.remove(table)
        parent.insert(position, svg)
        figure.attrib["data-chart-kind"] = drawn
        entry.update(status="drawn", kind=drawn, rows=len(rows), series=len(rows[0].values),
                     projectedRows=sum(row.projected for row in rows))
    return report
