"""Verify an MP4 and the published frame records without a GPU or a login."""

import argparse
import csv
import gzip
import hashlib
import json
from pathlib import Path

from finish import COUNT, FPS, LEDGER, ROOT, verify
from frame_track import frame_track

FILM = ROOT / "film"
DATA = FILM / "motion"


def verify_records(ledger, take=None):
    with gzip.open(DATA / "poses.json.gz", "rt", encoding="utf-8") as file:
        poses = json.load(file)
    with (DATA / "frames.csv").open(newline="", encoding="utf-8") as file:
        rows = list(csv.DictReader(file))
    if len(poses) != COUNT or len(rows) != COUNT:
        raise ValueError("Incomplete pose log or frame index")
    labels = (FILM / "review/Frames.srt").read_text(encoding="utf-8")
    if labels != frame_track(ledger):
        raise ValueError("Frame number subtitles and storyboard differ")
    cues = json.loads((ROOT / "public/sound/cues.json").read_text(encoding="utf-8"))
    for cue in cues:
        if (cue["sample"] * FPS + 47999) // 48000 != cue["frame"]:
            raise ValueError(f"Sound cue out of sync: {cue['event']}")
    for i, (row, pose) in enumerate(zip(rows, poses)):
        file = f"frame-{i:05d}.png"
        if (
            int(row["frame"]) != i
            or pose["frame"] != i
            or pose["file"] != file
            or pose["sha256"] != row["sha256_png"]
        ):
            raise ValueError(f"Frame record mismatch at F{i:04d}")
    print(
        f"{COUNT} poses, frame numbers and PNG digests agree. {len(cues)} sound cues checked."
    )
    if take is None:
        return
    with (take / "poses.json").open(encoding="utf-8") as file:
        fresh = json.load(file)
    if not fresh:
        raise ValueError("No poses to compare")
    identical = 0
    seen = set()
    for p in fresh:
        n = p["frame"]
        if n in seen or not 0 <= n < COUNT:
            raise ValueError(f"Unexpected frame {n}")
        seen.add(n)
        ref = poses[n]
        for field in ("camera", "subject", "focus", "blur", "cloth"):
            if p.get(field) != ref.get(field):
                raise ValueError(f"{field} changed at F{n:04d}")
        digest = hashlib.sha256((take / ref["file"]).read_bytes()).hexdigest()
        if digest != p["sha256"]:
            raise ValueError(f"Image damaged or missing at F{n:04d}")
        identical += int(digest == ref["sha256"])
    print(
        f"Matched {len(seen)} poses. {identical}/{len(seen)} PNGs are byte-identical."
    )
    if identical < len(seen):
        print(
            "Review pixel differences. GPU models, drivers and Chromium can affect rasterization."
        )


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "movie",
        nargs="?",
        type=Path,
        default=FILM / "The-Last-Fight-1080p60-review.mp4",
    )
    cli.add_argument(
        "--take", type=Path, help="Compare a new Modal PNG take to the published poses"
    )
    args = cli.parse_args()
    ledger = json.loads(LEDGER.read_text(encoding="utf-8"))
    verify_records(ledger, args.take)
    print(args.movie.name, json.dumps(verify(args.movie, ledger["reels"], 4)))


if __name__ == "__main__":
    main()
