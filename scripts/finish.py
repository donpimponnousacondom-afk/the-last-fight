"""Finish the reviewed 60 Hz Modal PNG sequence as a chaptered, streamable MP4."""

import argparse
import hashlib
import json
import subprocess
import tempfile
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AUDIO = ROOT / "public/sound/last-stop.m4a"
LEDGER = ROOT / "public/downloads/shots.json"
FPS = 60
COUNT = 7080
DURATION = COUNT // FPS
# The browser returns full-range RGB. Specify the HD matrix and resampling
# kernel, including at the narrow ink edges, before sending frames to x264.
CONVERT = (
    "format=gbrp,zscale=matrixin=gbr:matrix=709:rangein=full:range=limited:"
    "filter=spline36:dither=ordered,format=yuv420p,"
    "setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709"
)


def probe(path, *args):
    return json.loads(
        subprocess.check_output(
            ["ffprobe", "-v", "error", "-of", "json", *args, str(path)]
        )
    )


def sound_hash(path):
    # Compare compressed AAC access units, independent of the MP4 container.
    return subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-xerror",
            "-i",
            str(path),
            "-map",
            "0:a:0",
            "-c:a",
            "copy",
            "-f",
            "hash",
            "-hash",
            "sha256",
            "-",
        ],
        text=True,
    ).strip()


def preflight(source):
    plan = json.loads((source / "plan.json").read_text())
    target = {
        "scene": "fight",
        "from": 0,
        "to": COUNT - 1,
        "step": 1,
        "width": 1920,
        "height": 1080,
        "format": "png",
        "quality": "cinema",
    }
    if (
        any(plan.get(k) != v for k, v in target.items())
        or plan["project"]["fps"] != FPS
        or plan["project"]["trace"]["on"]
    ):
        raise ValueError(
            "Expected a complete 1080p60 cinema take without exposures overlaid"
        )
    result = json.loads((source / "manifest.json").read_text())["output"]
    if result.get("images") != COUNT or not result.get("hashesVerified"):
        raise ValueError("Sequence checks did not finish")
    files = sorted(source.glob("frame-*.png"))
    if [p.name for p in files] != [f"frame-{n:05d}.png" for n in range(COUNT)]:
        raise ValueError("Unexpected frame numbering")
    reels = json.loads(LEDGER.read_text())["reels"]
    if [0] + [r["end"] for r in reels] != [r["start"] for r in reels] + [DURATION]:
        raise ValueError("Chapter times are discontinuous")
    return reels


def chapters(path, reels):
    rows = [";FFMETADATA1", "title=The Last Fight", "album=Last Stop, Home"]
    for reel in reels:
        rows.extend(
            (
                "[CHAPTER]",
                "TIMEBASE=1/1000",
                "START=" + str(round(1000 * reel["start"])),
                "END=" + str(round(1000 * reel["end"])),
                "title=" + reel["title"],
            )
        )
    path.write_text("\n".join(rows) + "\n")


def verify(movie, reels, threads):
    data = probe(movie, "-show_streams", "-show_chapters")
    videos = [s for s in data["streams"] if s["codec_type"] == "video"]
    audio = [s for s in data["streams"] if s["codec_type"] == "audio"]
    if len(videos) != 1 or len(audio) != 1:
        raise ValueError("Expected one picture and one sound stream")
    v, a = videos[0], audio[0]
    target = {
        "width": 1920,
        "height": 1080,
        "r_frame_rate": "60/1",
        "avg_frame_rate": "60/1",
        "codec_name": "h264",
        "pix_fmt": "yuv420p",
        "color_space": "bt709",
        "color_primaries": "bt709",
        "color_transfer": "bt709",
    }
    if any(v.get(k) != val for k, val in target.items()):
        raise ValueError("Wrong video dimensions, cadence, colour or codec")
    if a["codec_name"] != "aac" or a["sample_rate"] != "48000" or a["channels"] != 2:
        raise ValueError("Expected the stereo 48 kHz score")
    if sound_hash(movie) != sound_hash(AUDIO):
        raise ValueError("AAC packets changed")
    for s in (v, a):
        if (
            s["start_pts"] != 0
            or s["duration_ts"] * Fraction(s["time_base"]) != DURATION
        ):
            raise ValueError(
                "The soundtrack and action must run together from 0 to 118 s"
            )
    if [
        (c["tags"]["title"], float(c["start_time"]), float(c["end_time"]))
        for c in data["chapters"]
    ] != [(c["title"], c["start"], c["end"]) for c in reels]:
        raise ValueError("Incorrect chapter times")
    frames = probe(
        movie,
        "-threads",
        str(threads),
        "-select_streams",
        "v:0",
        "-show_entries",
        "frame=best_effort_timestamp",
    )["frames"]
    tick = Fraction(v["time_base"]) * FPS
    if len(frames) != COUNT or any(
        f["best_effort_timestamp"] * tick != i for i, f in enumerate(frames)
    ):
        raise ValueError("Decoded picture timestamps are discontinuous")
    with movie.open("rb") as f:
        digest = hashlib.file_digest(f, "sha256").hexdigest()
    return {
        "frames": len(frames),
        "seconds": DURATION,
        "chapters": len(reels),
        "bytes": movie.stat().st_size,
        "sha256": digest,
        "audio": "AAC packets identical",
    }


def finish(source, output, compact, threads):
    if output.exists():
        raise FileExistsError(output)
    reels = preflight(source)
    output.parent.mkdir(exist_ok=True, parents=True)
    # A keyframe on each chapter and the title makes seeks precise. Preserve
    # every input timestamp, including the holds, with no interpolation.
    starts = [str(c["start"]) for c in reels] + ["116.8"]
    profile = (
        ["-preset", "medium", "-crf", "18", "-maxrate", "6050k", "-bufsize", "18M"]
        if compact
        else ["-preset", "slow", "-crf", "14", "-maxrate", "58M", "-bufsize", "60M"]
    )
    # Keep an intermediate file for diagnosis if decoding or verification fails.
    movie = output.with_suffix(".partial.mp4")
    if movie.exists():
        raise FileExistsError(movie)
    with tempfile.TemporaryDirectory(dir=output.parent, prefix=".finish-") as tmp:
        meta = Path(tmp) / "chapters.txt"
        chapters(meta, reels)
        subprocess.run(
            [
                "ffmpeg",
                "-hide_banner",
                "-n",
                "-nostdin",
                "-v",
                "warning",
                "-xerror",
                "-nostats",
                "-stats_period",
                "10",
                "-progress",
                "pipe:1",
                "-threads",
                "3",
                "-framerate",
                str(FPS),
                "-start_number",
                "0",
                "-i",
                str(source / "frame-%05d.png"),
                "-i",
                str(AUDIO),
                "-f",
                "ffmetadata",
                "-i",
                str(meta),
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-map_metadata",
                "2",
                "-map_chapters",
                "2",
                "-filter_threads",
                "2",
                "-vf",
                CONVERT,
                "-fps_mode:v",
                "passthrough",
                "-c:v",
                "libx264",
                "-threads:v",
                str(threads),
                "-profile:v",
                "high",
                "-level:v",
                "4.2",
                "-refs",
                "4",
                "-g",
                str(FPS * 2),
                "-force_key_frames",
                ",".join(starts),
                *profile,
                "-c:a",
                "copy",
                "-video_track_timescale",
                "60000",
                "-movflags",
                "+faststart+write_colr",
                str(movie),
            ],
            check=True,
        )
        proof = verify(movie, reels, threads)
        movie.rename(output)
        print(output, json.dumps(proof))


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("output", type=Path)
    cli.add_argument(
        "--compact", action="store_true", help="Limit bandwidth for sharing"
    )
    cli.add_argument("--threads", type=int, default=6)
    args = cli.parse_args()
    finish(args.source, args.output, args.compact, args.threads)
