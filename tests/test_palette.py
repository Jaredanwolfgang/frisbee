"""Check the color pairs used for reading, controls and the tactics board."""
import re
import unittest
from pathlib import Path

DIST = Path(__file__).resolve().parents[1] / 'dist'


def luminance(rgb):
    def linear(channel):
        s = channel / 255
        return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4

    return sum(weight * linear(channel) for weight, channel in
               zip((0.2126, 0.7152, 0.0722), bytes.fromhex(rgb)))


class PaletteTest(unittest.TestCase):
    sheets = ('palette.css', 'styles.css')

    @classmethod
    def setUpClass(cls):
        css = ''.join((DIST / f).read_text(encoding='utf-8') for f in cls.sheets)
        cls.colors = dict(re.findall(r'--([\w-]+)\s*:\s*#([\da-fA-F]{6})\b', css))
        cls.colors['white'] = 'ffffff'

    def check_pairs(self, pairs, minimum):
        for fg, bg in pairs:
            with self.subTest(foreground=fg, background=bg):
                a, b = sorted(luminance(self.colors[k]) for k in (fg, bg))
                self.assertGreaterEqual((b + 0.05) / (a + 0.05), minimum)

    def test_reading_and_controls(self):
        self.check_pairs([
            (fg, bg) for fg in ('ink', 'muted', 'body-ink')
            for bg in ('white', 'surface-soft', 'paper', 'surface-muted', 'accent-soft')
        ] + [
            ('mention', 'mention-soft'), ('timestamp', 'timestamp-soft'),
            ('warm', 'warm-soft'), ('danger', 'mention-soft'),
            ('cream', 'brick'), ('cream', 'brick-deep'),
            ('on-gold', 'gold'), ('on-gold', 'gold-hover'), ('white', 'danger'),
            ('accent-ink', 'accent-soft'), ('accent', 'accent-soft'), ('white', 'accent'),
            ('night-ink', 'night-raised'), ('night-accent', 'night-raised'),
        ], 4.5)

    def test_focus_ring(self):
        self.check_pairs([('focus', bg) for bg in ('white', 'paper', 'accent-soft')], 3)

    def test_board(self):
        self.check_pairs([
            ('ink', 'field-run'), ('ink', 'field-defense'),
            ('white', 'accent'), ('white', 'field-mini-defense'),
        ], 4.5)
        self.check_pairs([
            (route, surface) for surface in ('field', 'field-end')
            for route in ('field-run', 'field-defense', 'field-pass')
        ] + [
            (route, surface) for surface in ('field-mini', 'field-mini-end')
            for route in ('accent', 'field-mini-defense', 'field-mini-pass')
        ], 3)


class ChristmasPaletteTest(PaletteTest):
    sheets = PaletteTest.sheets + ('christmas.css',)

    def test_christmas_tabs_and_logo(self):
        self.check_pairs([('cream', 'accent'), ('gold', 'brick')], 4.5)
