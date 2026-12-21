"""Tests for the chart drawer (adapted from Deck V4's tests/test_data_charts.py)."""
import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from data_charts import parse_value  # noqa: E402
from draw_charts import draw  # noqa: E402


def figure(kind, rows):
    body = "".join(
        f'<tr class="{cls}"><th>{label}</th><td{f" data-source-refs={chr(34)}{ref}{chr(34)}" if ref else ""}>{value}</td></tr>'
        for cls, label, value, ref in rows
    )
    return f'<figure data-chart-kind="{kind}"><figcaption>Figures&nbsp;2026</figcaption><table><tbody>{body}</tbody></table></figure>'


REVENUE = [("", "2023", "$0.4M", "f23"), ("", "2024", "$1.2M", "f24"), ("projected", "2026", "$7.5M", "f26")]


def bar_heights(svg):
    return [float(h) for h in re.findall(r'<rect[^>]*height="([\d.]+)"', svg)][:3]


class DrawCharts(unittest.TestCase):
    def test_a_grounded_table_becomes_a_chart_whose_bars_follow_the_numbers(self):
        html, report = draw(f"<section><h1>Revenue</h1>{figure('bar', REVENUE)}</section>")
        self.assertNotIn("<table", html)
        self.assertIn("<svg", html)
        self.assertIn("<h1>Revenue</h1>", html)
        self.assertEqual(report[0]["status"], "drawn")
        self.assertEqual(report[0]["projectedRows"], 1)

    def test_every_drawn_number_keeps_its_evidence_reference(self):
        html, _ = draw(figure("bar", REVENUE))
        for value, ref in (("$0.4M", "f23"), ("$1.2M", "f24"), ("$7.5M", "f26")):
            label = re.search(rf"<text[^>]*>{re.escape(value)}</text>", html).group(0)
            self.assertIn(f'data-source-refs="{ref}"', label)

    def test_projected_rows_are_drawn_differently_and_labelled(self):
        html, _ = draw(figure("bar", REVENUE))
        self.assertIn("stroke-dasharray", html)
        self.assertIn(">Projected</text>", html)

    def test_unsafe_tables_are_left_untouched_with_a_reason(self):
        cases = [
            ([("", "LTV", "$84,000", "ltv"), ("", "CAC", "21,000 EUR", "cac")], "mixed_units"),
            ([("", "Total", "$48B", "tam"), ("", "Serviceable", "$9-10B", "sam")], "value_not_a_single_number"),
            ([("", "Total", "$48B", "tam"), ("", "Serviceable", "$9.6B", "")], "value_without_evidence"),
            ([("", "Total", "$48B", "tam")], "fewer_than_two_rows"),
        ]
        for rows, reason in cases:
            source = figure("hbar", rows)
            html, report = draw(source)
            self.assertEqual(html, source)
            self.assertEqual(report[0]["reason"], reason)

    def test_market_layers_are_nested_largest_first(self):
        html, _ = draw(figure("market", [("", "Serviceable market", "$9.6B", "sam"), ("", "Total market", "$48B", "tam")]))
        radii = [float(r) for r in re.findall(r'<circle[^>]*\br="([\d.]+)"', html)][:2]
        self.assertGreater(radii[0], radii[1])
        self.assertAlmostEqual((radii[1] / radii[0]) ** 2, 9.6 / 48, delta=0.01)

    def test_values_are_read_with_scale_and_unit(self):
        self.assertAlmostEqual(parse_value("$4.2B")[0], 4.2e9)
        self.assertAlmostEqual(parse_value("($1.2M)")[0], -1.2e6)
        for text in ["$3-5B", "about $4B", "n/a", "$4B+", ""]:
            self.assertIsNone(parse_value(text))

    def test_pages_without_charts_are_unchanged(self):
        page = "<html><body><p>No charts &amp; no tables</p></body></html>"
        self.assertEqual(draw(page), (page, []))


if __name__ == "__main__":
    unittest.main()
