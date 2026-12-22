"""Regenerate the Night Dragon webfont offline with fonttools[woff].

Pass the original fusion-pixel-font-12px-monospaced-ttf.woff2-v2026.11.10.zip
from https://github.com/TakWolf/fusion-pixel-font/releases/tag/2026.11.10
"""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile

from fontTools import subset
from fontTools.ttLib import TTFont

DIST = Path(__file__).resolve().parents[1] / 'dist'
SHA256 = '48bed8f8b0e8990bc8d3ed124a1987820b6d6c79bacbdb6bfcbbdad549177824'


def build(archive):
    if sha256(archive.read_bytes()).hexdigest() != SHA256:
        raise ValueError('Expected the upstream Fusion Pixel 12px monospaced WOFF2 release')
    with ZipFile(archive) as release:
        font = TTFont(BytesIO(release.read('fusion-pixel-12px-monospaced-zh_hans.ttf.woff2')))
        licenses = [release.read(f).decode('utf-8').strip()
                    for f in release.namelist() if f.endswith('.txt')]

    # Include both levels of GB 2312 for teammate-defined titles, plus UI labels.
    chars = {chr(i) for i in range(32, 127)}
    for row in range(0xb0, 0xf8):
        for col in range(0xa1, 0xff):
            chars.update(bytes([row, col]).decode('gb2312', errors='ignore'))
    for src in [DIST / 'index.html', *DIST.glob('*.js')]:
        chars.update(c for c in src.read_text(encoding='utf-8') if '\u3400' <= c <= '\u9fff')
    chars.update('·—–《》“”‘’、。！？，：（）【】「」…×')
    options = subset.Options()
    options.name_IDs += [13, 14]
    cutter = subset.Subsetter(options)
    cutter.populate(text=''.join(sorted(chars)))
    cutter.subset(font)
    out = DIST / 'fonts'
    font.save(out / 'fusion-pixel-zh-hans.woff2')
    notices = '\n\n'.join(licenses)
    (out / 'FusionPixel-LICENSES.txt').write_text(
        ''.join(line.rstrip() + '\n' for line in notices.splitlines()), encoding='utf-8')


if __name__ == '__main__':
    build(Path(sys.argv[1]))
