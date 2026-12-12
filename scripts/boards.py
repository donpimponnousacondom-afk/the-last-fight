# /// script
# requires-python = ">=3.11"
# dependencies = ["reportlab==5.1.3", "pypdf==7.3.1"]
# ///

"""Assemble the verified GPU exposures and separate concept art as a linked book.

Rebuild the JSON with scripts/boards-data.mjs before running this file.
All stills stay intact. Only the embedded copies are compressed for the PDF.
"""

import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

from pypdf import PdfReader
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen.canvas import Canvas

PUBLIC = Path(__file__).resolve().parents[1] / "public"
DOWNLOADS = PUBLIC / "downloads"
DATA = json.loads((DOWNLOADS / "shots.json").read_text())
SHOTS = DATA["shots"]
REELS = DATA["reels"]
W, H = 1500, 1424
M = 48
GAP = 38
COL = (W - 2 * M - GAP) / 2
PAGES = 1 + len(SHOTS) // 4 + len(DATA["concepts"]) // 2

BG = "#101114"
INK = "#F5F3EE"
SOFT = "#C7C9D0"
MUTED = "#A4A9B2"
RULE = "#373940"
SCARF = "#FF6357"
ROMAN, BOLD, MONO = "Helvetica", "Helvetica-Bold", "Courier-Bold"


def lines_for(text, width, font, size):
    words = text.split()
    row = ""
    for word in words:
        line = f"{row} {word}" if row else word
        if row and stringWidth(line, font, size) > width:
            yield row
            row = word
        else:
            row = line
    if row:
        yield row


def compact(src, out, width):
    subprocess.run(
        [
            "ffmpeg",
            "-nostdin",
            "-loglevel",
            "error",
            "-i",
            str(src),
            "-vf",
            f"scale={width}:-2:flags=lanczos",
            "-frames:v",
            "1",
            "-q:v",
            "3",
            "-threads",
            "1",
            str(out),
        ],
        check=True,
    )


class Book:
    def __init__(self, path, tmp):
        self.tmp = tmp
        self.c = Canvas(str(path), pagesize=(W, H), invariant=1, pageCompression=1)
        self.c.setTitle(DATA["title"] + "  /  Storyboard")
        self.c.setSubject(
            "The Last Fight  /  36 linked frames, camera moves and sound cues"
        )
        self.c.setAuthor("The Last Fight")
        self.c.setCreator("The Last Fight  /  boards.py")
        self.n = 0

    def text(
        self, x, top, value, size=17, face=ROMAN, color=INK, *, right=False, width=None
    ):
        value = str(value).replace("⅓", " 1/3").replace("→", "to")
        used = stringWidth(value, face, size)
        left = x - used if right else x
        if left < 0 or left + used > W or (width is not None and used > width + 0.01):
            raise ValueError(f"Overset on page {self.n} at {top}: {value}")
        self.c.setFillColor(HexColor(color))
        self.c.setFont(face, size)
        self.c.drawString(left, H - top, value)
        return left, H - top - size * 0.24, left + used, H - top + size

    def paragraph(self, x, y, value, width, rows, size=17, lead=20, color=SOFT):
        lines = list(lines_for(value, width, ROMAN, size))
        if len(lines) > rows:
            raise ValueError(f"Too many lines for {value}")
        for i, line in enumerate(lines):
            self.text(x, y + i * lead, line, size, ROMAN, color, width=width)

    def bar(self, x, top, length, color=RULE, height=1.5):
        self.c.setFillColor(HexColor(color))
        self.c.rect(x, H - top - height, length, height, stroke=0, fill=1)

    def photo(self, src, x, top, width, url=None):
        source = PUBLIC / src.lstrip("/")
        target = self.tmp / (source.stem + ("-cover" if width > 800 else "") + ".jpg")
        if not target.exists():
            compact(
                source,
                target,
                1122 if source.suffix == ".png" else (1600 if width > 800 else 1152),
            )
        iw, ih = ImageReader(str(target)).getSize()
        h = width * ih / iw
        self.c.drawImage(str(target), x, H - top - h, width, h)
        if url:
            self.c.linkURL(url, (x, H - top - h, x + width, H - top), thickness=0)
        return top + h

    def page(self, name, section, span):
        self.n += 1
        self.c.bookmarkPage(f"p{self.n}")
        self.c.addOutlineEntry(name, f"p{self.n}", 0, False)
        self.bar(0, 0, W, BG, H)
        self.bar(M, 37, 7, SCARF, 22)
        self.bar(M + 11, 37, 3, SCARF, 22)
        self.text(M + 29, 55, "THE LAST FIGHT", 20, BOLD)
        self.text(291, 54, section, 16, MONO, MUTED)
        self.text(W - M, 54, span, 16, MONO, INK, right=True)
        self.bar(M, 75, W - 2 * M)

    def footer(self, hint):
        self.bar(M, H - 56, W - 2 * M)
        self.text(M, H - 25, hint, 15, ROMAN, SOFT)
        self.text(
            W - M, H - 25, f"{self.n:02d} / {PAGES:02d}", 16, MONO, INK, right=True
        )
        self.c.showPage()

    def cover(self):
        self.page(
            DATA["title"], "STORYBOARD   /   SPRING ST", "36 BOARDS     01:58     60 FPS"
        )
        self.photo(SHOTS[4]["keyframe"]["still"], M, 98, W - 2 * M)
        self.text(M - 3, 990, DATA["title"], 88, BOLD)
        self.text(M, 1040, DATA["pitch"], 27)
        base = DATA["base"]
        links = [
            ("Play with sound", "/story/"),
            ("Open the 3D set", "/fight/"),
            ("Inspect the cast", "/cast/"),
        ]
        for j, (label, uri) in enumerate(links):
            area = self.text(1191, 940 + j * 46, label, 23, BOLD, SCARF)
            self.c.linkURL(base + uri, area, thickness=0)
            self.bar(area[0], H - area[1], area[2] - area[0], SCARF, 1.3)
        self.bar(M, 1096, W - 2 * M)
        self.text(M, 1135, "THE RUNNING ORDER", 17, MONO, MUTED)
        self.text(
            W - M,
            1135,
            "Select a chapter to jump to its first panel",
            16,
            ROMAN,
            MUTED,
            right=True,
        )
        cell = (W - 2 * M + 24) / 5
        for j, r in enumerate(REELS):
            x = M + (j % 5) * cell
            top = 1175 + (j // 5) * 90
            self.bar(x, top, cell - 24, r["color"], 2)
            self.text(x, top + 29, f"{j + 1:02d}", 15, MONO, r["color"])
            self.text(x + 37, top + 29, r["title"], 21, BOLD, INK, width=cell - 61)
            self.text(x + 37, top + 51, r["meter"], 14, ROMAN, MUTED)
            first = next(s["id"] for s in SHOTS if s["chapter"] == j + 1)
            self.c.linkRect(
                r["title"],
                f"p{2 + (first - 1) // 4}",
                (x, H - top - 60, x + cell - 24, H - top),
                thickness=0,
            )
        self.footer(
            "Sets and characters rendered in Three.js. The last two pages collect the early concept art."
        )

    def panel(self, shot, x, y):
        key = shot["keyframe"]
        part = REELS[shot["chapter"] - 1]
        tint = part["color"]
        end = self.photo(key["still"], x, y, COL, key["url"])
        if abs(end - y - COL * 9 / 16) > 0.01:
            raise ValueError("Panel must be 16:9")
        self.text(x, end + 32, f"{shot['id']:02d}", 23, MONO, tint)
        self.text(x + 44, end + 32, shot["name"], 24, BOLD, width=COL - 188)
        self.text(
            x + COL,
            end + 30,
            part["title"].upper(),
            15,
            MONO,
            tint,
            right=True,
            width=140,
        )
        self.text(x, end + 58, shot["in"] + "  -  " + shot["out"], 15, MONO, MUTED)
        self.text(
            x + COL,
            end + 58,
            f"{shot['mode'].upper()}    /    FRAME {key['frame']:04d}",
            15,
            MONO,
            MUTED,
            right=True,
        )
        self.paragraph(x, end + 89, shot["picture"], COL, 3, 18, 21, INK)
        for label, field, offset in [("CAMERA", "lens", 157), ("SOUND", "sound", 199)]:
            self.text(x, end + offset, label, 14, MONO, tint)
            self.paragraph(x + 82, end + offset, shot[field], COL - 82, 2, 16, 18.5)

    def sequence(self, shots):
        left, right = shots[0], shots[-1]
        span = f"BOARDS {left['id']:02d} - {right['id']:02d}"
        self.page(
            span.title() + "  /  " + left["name"],
            span,
            left["in"] + "   -   " + right["out"],
        )
        for i, shot in enumerate(shots):
            self.panel(shot, M + (i % 2) * (COL + GAP), 97 + (i // 2) * 635)
        self.footer(
            "One continuous take. Select a board to open the live frame. Timecodes show minutes, seconds and frames."
        )

    def artwork(self, notes, first):
        self.page(
            "Concepts  /  " + notes[0]["name"],
            "EARLY CONCEPT ART",
            f"PLATES {first:02d} - {first + 1:02d}",
        )
        self.text(M, 154, "Before the build", 48, BOLD)
        self.text(
            M,
            192,
            "These illustrated studies set the palette and the scale of the action. The 36 boards show the actual stage.",
            21,
            ROMAN,
            SOFT,
        )
        for i, note in enumerate(notes):
            x = M + i * (COL + GAP)
            last = self.photo(note["src"], x, 231, COL)
            self.text(x, last + 48, f"{first + i:02d}", 25, MONO, SCARF)
            self.text(x + 50, last + 48, note["name"], 29, BOLD)
            self.paragraph(x, last + 87, note["alt"], COL, 3, 20, 25)
        self.footer(
            "Illustrations by ImageGen for The Last Fight. No illustrated frames are used in the animation."
        )


def verify(file):
    reader = PdfReader(file)
    if len(reader.pages) != PAGES:
        raise ValueError("Incomplete storyboard")
    extracted = []
    for page in reader.pages[1:-2]:
        body = " ".join(page.extract_text().split())
        for node in page.get("/Annots", []):
            extracted.append(node.get_object()["/A"]["/URI"])
        for url in extracted[-4:]:
            shot = next(s for s in SHOTS if s["keyframe"]["url"] == url)
            for field in ("name", "picture", "lens", "sound"):
                if " ".join(shot[field].split()) not in body:
                    raise ValueError(f"Incomplete text for {url}")
    if extracted != [s["keyframe"]["url"] for s in SHOTS]:
        raise ValueError("Frame links do not match the live edit")


def main():
    out = DOWNLOADS / "storyboard.pdf"
    with TemporaryDirectory(dir=DOWNLOADS) as scratch:
        tmp = Path(scratch)
        draft = tmp / out.name
        book = Book(draft, tmp)
        book.cover()
        for i in range(0, len(SHOTS), 4):
            book.sequence(SHOTS[i : i + 4])
        for i in range(0, len(DATA["conceptNotes"]), 2):
            book.artwork(DATA["conceptNotes"][i : i + 2], i + 1)
        book.c.save()
        verify(draft)
        draft.replace(out)
    print(
        f"Checked {PAGES} pages and {len(SHOTS)} frame links in {out.name} ({out.stat().st_size / 1e6:.2f} MB)."
    )


if __name__ == "__main__":
    main()
