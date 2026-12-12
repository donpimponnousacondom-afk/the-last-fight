"""Write optional shot names and frame numbers for reviewing the finished MP4."""

import argparse
import json
from pathlib import Path

LEDGER = Path(__file__).resolve().parents[1] / "public/downloads/shots.json"


def timestamp(frame, fps):
    # Floor rather than round. At 60 Hz frame 1 is presented at 16.666… ms,
    # so a caption starting at 17 ms could still show frame 0 while paused.
    seconds, ms = divmod(frame * 1000 // fps, 1000)
    minutes, s = divmod(seconds, 60)
    h, m = divmod(minutes, 60)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def frame_track(ledger):
    fps = ledger["format"]["fps"]
    count = ledger["format"]["frames"]
    width = len(str(count - 1))
    frame = 0
    lines = []
    for shot in ledger["shots"]:
        if shot["start"] != frame or shot["end"] <= frame:
            raise ValueError(f"Discontinuous shot list at frame {frame}")
        while frame < shot["end"]:
            start = timestamp(frame, fps)
            end = timestamp(frame + 1, fps)
            lines.extend(
                [
                    str(frame + 1),
                    f"{start} --> {end}",
                    f"F{frame:0{width}d}  ·  {shot['name']}",
                    "",
                ]
            )
            frame += 1
    if frame != count:
        raise ValueError(f"Expected {count} frames, found {frame}")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("output", type=Path)
    args = cli.parse_args()
    if args.output.suffix.lower() != ".srt":
        cli.error("Use an .srt path for the external subtitle track")
    track = frame_track(json.loads(LEDGER.read_text(encoding="utf-8")))
    args.output.parent.mkdir(exist_ok=True, parents=True)
    with args.output.open("x", encoding="utf-8") as file:
        file.write(track)
