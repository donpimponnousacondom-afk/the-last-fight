"""Render isolated production-quality review stills. Never encode a movie."""

import argparse
import hashlib
import json
import time
from pathlib import Path

from run import GPU_RATES, MAX_GPUS, ROOT, run


def review_main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--scene", choices=["fight", "pressure", "studio"], default="fight")
    p.add_argument("--frames", required=True)
    p.add_argument(
        "--out",
        type=Path,
        default=ROOT / "renders/review" / time.strftime("%Y%m%d-%H%M%S"),
    )
    p.add_argument("--format", choices=["jpg", "png"], default="jpg")
    p.add_argument("--workers", type=int, default=1, choices=range(1, MAX_GPUS + 1))
    p.add_argument("--timeout", type=int, default=120)
    p.add_argument("--gpu", choices=GPU_RATES, default="A10")
    p.add_argument("--check", action="store_true")
    p.add_argument("--clean", action="store_true", help="Disable the fight's finishing flash and lens shock pass.")
    p.add_argument("--shutter", type=float, default=0)
    p.add_argument("--budget-usd", type=float)
    p.add_argument("--submit", action="store_true")
    args = p.parse_args()
    frames = [int(v) for v in args.frames.split(",")]
    if len(set(frames)) != len(frames) or min(frames) < 0 or len(frames) > 256:
        p.error("Choose up to 256 distinct non-negative frame numbers.")
    if not 0 <= args.shutter <= 360 or not 30 <= args.timeout <= 600:
        p.error("Use a shutter from 0 to 360 and a timeout from 30 to 600 s.")
    n = min(args.workers, len(frames))
    jobs = []
    for i in range(n):
        group = frames[len(frames) * i // n : len(frames) * (i + 1) // n]
        jobs.append(
            {
                "id": f"stills-{i + 1:02d}",
                "mode": "review",
                "gpu": args.gpu,
                "scene": args.scene,
                "frames": group,
                "timeout": args.timeout,
                "check": args.check,
                "format": args.format,
                "shutter": args.shutter,
                "clean": args.clean,
            }
        )
    run(jobs, args.out, budget=args.budget_usd, submit=args.submit, cores=4)
    if not args.submit:
        return
    summary = json.loads((args.out / "summary.json").read_text())
    poses = {}
    for worker in summary["workers"]:
        verified = worker["result"].get("repeat")
        if verified and not verified["identical"]:
            print("Different image after re-seeking frame", verified["frame"])
        for pose in worker["result"]["poses"]:
            image = args.out / worker["job"]["id"] / pose["file"]
            if hashlib.sha256(image.read_bytes()).hexdigest() != pose["sha256"]:
                raise ValueError(f"Corrupt download {image}")
            destination = args.out / f"{pose['frame']:04d}.{args.format}"
            destination.write_bytes(image.read_bytes())
            poses[pose["frame"]] = pose
    (args.out / "cameras.json").write_text(
        json.dumps([poses[f] for f in frames], indent=2)
    )
    print("Verified", len(poses), "NVIDIA captures.")
    if args.check and not all(
        w["result"]["repeat"]["identical"] and w["result"]["repeat"]["pose"]
        for w in summary["workers"]
    ):
        raise RuntimeError("Check the repeated frame and pose in the worker reports.")


if __name__ == "__main__":
    review_main()
