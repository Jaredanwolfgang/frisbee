"""Build Tiga's original, limited display alphabet for the Dune skin.

Optional design tool only. Run with fonttools and brotli installed. Coordinates
are in font units (y up), with a 700-unit cap height and a 76-unit pen.
"""
from pathlib import Path

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

# Silhouettes for TIGA, DUNE, DRILL and WFDF. The open D and mirrored
# U/N share the same arc. Keep counters open on phone-sized labels.
LETTERS = {
    ".notdef": (600, "M70 0V700H530V0Z M146 76H454V624H146Z"),
    "space": (360, ""),
    "T": (810, "M45 624V700H765V624Z M367 0V566H443V0Z"),
    "I": (282, "M103 0V522H179V0Z M85 645Q85 701 141 701Q197 701 197 645Q197 589 141 589Q85 589 85 645Z"),
    "G": (884, "M800 529L732 491Q653 634 445 634Q135 634 135 350Q135 66 445 66Q717 66 752 294H477V368H835Q835 -10 445 -10Q55 -10 55 350Q55 710 445 710Q699 710 800 529Z"),
    "A": (848, "M18 0L405 700H443L830 0H741L424 570L107 0Z M369 151Q369 206 424 206Q479 206 479 151Q479 96 424 96Q369 96 369 151Z"),
    "D": (776, "M72 700H324Q720 700 720 350Q720 0 324 0H72V76H324Q641 76 641 350Q641 624 324 624H72Z"),
    "D.label": (776, "M72 700H324Q720 700 720 350Q720 0 324 0H72Z M150 76H324Q641 76 641 350Q641 624 324 624H150Z"),
    "I.label": (282, "M103 0V700H179V0Z"),
    "U": (832, "M64 700H142V350Q142 66 416 66Q690 66 690 350V700H768V350Q768 -10 416 -10Q64 -10 64 350Z"),
    "N": (832, "M64 0V350Q64 710 416 710Q768 710 768 350V0H690V350Q690 634 416 634Q142 634 142 350V0Z"),
    "E": (744, "M72 624V700H672V624Z M72 312V388H578V312Z M72 0V76H672V0Z"),
    "L": (688, "M72 700H150V76H646V0H72Z"),
    "R": (796, "M72 0V394H462Q645 394 645 509Q645 624 462 624H72V700H462Q723 700 723 509Q723 341 531 321L760 0H664L441 318H150V0Z"),
    "F": (708, "M72 624V700H652V624Z M72 0V388H557V312H150V0Z"),
    "W": (1124, "M24 700H111L332 151L541 700H583L792 151L1013 700H1100L813 0H772L562 543L352 0H311Z"),
}


def build():
    builder = FontBuilder(1000, isTTF=True)
    builder.setupGlyphOrder(list(LETTERS))
    builder.setupCharacterMap({32: "space", **{ord(c): c for c in LETTERS if len(c) == 1}})
    glyphs, metrics = {}, {}
    for name, (advance, path) in LETTERS.items():
        pen = TTGlyphPen(None)
        parse_path(path, pen)
        glyph = glyphs[name] = pen.glyph()
        glyph.recalcBounds(glyphs)
        metrics[name] = (advance, glyph.xMin)
    builder.setupGlyf(glyphs)
    builder.setupHorizontalMetrics(metrics)
    builder.setupHorizontalHeader(ascent=850, descent=-150)
    builder.setupNameTable(dict(familyName="Tiga Meridian", styleName="Regular",
                                fullName="Tiga Meridian Regular", psName="TigaMeridian-Regular"))
    builder.setupOS2(sTypoAscender=850, sTypoDescender=-150, usWinAscent=850,
                     usWinDescent=150, sCapHeight=700, usWeightClass=400)
    builder.setupPost()
    # Simpler silhouettes for small labels, retaining open forms on the masthead.
    addOpenTypeFeaturesFromString(builder.font,
        "feature ss01 { sub D by D.label; sub I by I.label; } ss01;")
    builder.font["head"].created = builder.font["head"].modified = 3850070400
    builder.font.recalcTimestamp = False
    builder.font.flavor = "woff2"
    builder.save(Path(__file__).resolve().parents[1] / "dist/fonts/tiga-meridian.woff2")


if __name__ == "__main__":
    build()
