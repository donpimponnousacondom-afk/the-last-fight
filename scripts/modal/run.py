"""Ephemeral Modal workers for frame-exact Three.js captures. Only the built site and render tools travel."""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import math
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
# USD/second from https://modal.com/pricing . Cost admission estimate, not an invoice.
GPU_RATES = {
    model: hourly / 3600
    for model, hourly in {
        "RTX-PRO-6000": 3.39,
        "L40S": 1.99,
        "A10": 0.99,
        "L4": 0.74,
        "T4": 0.54,
    }.items()
}
CPU_RATE = 0.0473 / 3600
MEMORY_RATE = 0.008 / 3600
MEMORY_GIB = 8
MAX_GPUS = 10


def build_worker():
    # Keep the entry point local so Modal serializes the function by value
    # when the still reviewer imports run.py, just as when run.py is the CLI.
    def worker(job: dict) -> dict:
        # Serialized by Modal. Keep imports local and never depend on the caller's checkout.
        import json
        import os
        import tempfile
        import time
        from pathlib import Path

        entered = time.time()
        started = time.perf_counter()

        def probe(args):
            p = subprocess.run(
                args, check=False, text=True, capture_output=True, timeout=15
            )
            return (p.stdout + p.stderr).strip()[-450:]

        info = probe(
            [
                "nvidia-smi",
                "--query-gpu=name,driver_version,memory.total",
                "--format=csv,noheader",
            ]
        )
        with tempfile.TemporaryDirectory(prefix="take-") as tmp:
            folder = Path(tmp)
            spec = folder / "job.json"
            spec.write_text(json.dumps(job))
            log = folder / "runner.log"
            env = {
                **os.environ,
                "RGPU_PW_CORE": "/opt/last-fight/node_modules/playwright-core",
                "LAST_FIGHT_RENDER_HOST": "modal",
                "NODE_OPTIONS": "--require=/opt/last-fight/gpu_preload.cjs",
            }
            with log.open("w") as stream:
                p = subprocess.run(
                    ["node", "scripts/modal/worker.mjs", str(spec)],
                    check=False,
                    cwd="/opt/last-fight",
                    stdout=stream,
                    stderr=subprocess.STDOUT,
                    env=env,
                    timeout=job["timeout"] - 10,
                )
            output = folder / "result.json"
            result = json.loads(output.read_text()) if output.exists() else {}
            if job["mode"] in ("probe", "bench"):
                test = [
                    "ffmpeg",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-f",
                    "lavfi",
                    "-i",
                    "color=size=1920x1080",
                    "-frames:v",
                    "2",
                    "-c:v",
                    "h264_nvenc",
                    "-f",
                    "null",
                    "-",
                ]
                result["nvenc"] = probe(test) or "ok"
            return {
                "ok": p.returncode == 0 and output.exists(),
                "info": info,
                "log": log.read_text()[-2500:],
                "result": result,
                "files": {
                    f.name: f.read_bytes()
                    for f in folder.iterdir()
                    if f.suffix
                    in (".png", ".jpg", ".ivf", ".mp4", ".h264", ".webm", ".mkv")
                },
                "workerSeconds": time.perf_counter() - started,
                "entered": entered,
                "exited": time.time(),
            }

    return worker


def kit_preload():
    # Keep a fresh clone independent of the artist's home directory.
    override = os.getenv("REAL_GPU_KIT")
    if not override:
        return HERE / "gpu_preload.cjs"
    path = Path(override) / "scripts/rented-gpu/gpu_preload.cjs"
    if not path.is_file():
        raise FileNotFoundError(f"Missing real-gpu-bisect-kit preload at {path}")
    return path


def build_image(modal, *, bundles=None, desktop=False):
    dest = "/opt/last-fight"
    # Never mount the repository, home directory, tokens or local captures.
    img = (
        modal.Image.from_registry("node:22-bookworm-slim", add_python="3.14")
        .env(
            {
                "NVIDIA_DRIVER_CAPABILITIES": "all",
                "PLAYWRIGHT_BROWSERS_PATH": "/opt/ms-playwright",
            }
        )
        .apt_install(
            "ca-certificates",
            "libegl1",
            "libgles2",
            "libvulkan1",
            "vulkan-tools",
            "libglvnd0",
            "ffmpeg",
            "fonts-liberation",
        )
        .run_commands(
            "npm install --prefix /opt/last-fight --no-audit --no-fund --save-exact playwright-core@1.66.0",
            "node /opt/last-fight/node_modules/playwright-core/cli.js install --with-deps chromium",
        )
        .add_local_file(kit_preload(), dest + "/gpu_preload.cjs")
        .add_local_file(HERE / "desktop.mjs", dest + "/scripts/modal/desktop.mjs")
        .add_local_file(HERE / "worker.mjs", dest + "/scripts/modal/worker.mjs")
        .add_local_file(HERE / "review.mjs", dest + "/scripts/modal/review.mjs")
        .add_local_file(HERE / "video.mjs", dest + "/scripts/modal/video.mjs")
        .add_local_file(HERE / "benchmark.mjs", dest + "/scripts/modal/benchmark.mjs")
        .add_local_file(HERE / "session.mjs", dest + "/scripts/modal/session.mjs")
        .add_local_file(ROOT / "scripts/browser.mjs", dest + "/scripts/browser.mjs")
        .add_local_dir(
            ROOT / "dist",
            dest + "/dist",
            ignore=lambda p: any(
                s.startswith(".")
                or s
                in (
                    {"films", "downloads"}
                    if desktop
                    else {"films", "story", "concepts", "downloads"}
                )
                for s in Path(p).parts
            ),
        )
    )
    if bundles is not None:
        img = img.add_local_dir(bundles, dest + "/catalog")
    return img


def run(jobs, folder, *, budget, submit, cores=4, bundles=None):
    counts = {
        gpu: sum(j["gpu"] == gpu for j in jobs) for gpu in {j["gpu"] for j in jobs}
    }
    if not 1 <= len(jobs) <= MAX_GPUS:
        raise ValueError("Use one to ten workers per batch.")
    for job in jobs:
        job["rate"] = (
            GPU_RATES[job["gpu"]] + cores * CPU_RATE + MEMORY_GIB * MEMORY_RATE
        )
    max_cost = sum((j["timeout"] + 5) * j["rate"] for j in jobs)
    print(
        f"{len(jobs)} workers {counts} · projected timeout compute ${max_cost:.4f}",
        flush=True,
    )
    if not submit:
        print("Dry run. No remote app was started.")
        return
    if not budget or not math.isfinite(budget) or budget < max_cost:
        raise ValueError(
            "Choose an explicit --budget-usd covering the timeout estimate."
        )
    import modal

    folder.mkdir(parents=True, exist_ok=False)
    print("Saving to", folder, flush=True)
    started = time.monotonic()
    app = modal.App("the-last-fight-render")
    image = build_image(
        modal,
        bundles=bundles,
        desktop=any(j["mode"] == "desktop" and j["scope"] == "all" for j in jobs),
    )
    worker = build_worker()
    funcs = {}
    for gpu, count in counts.items():
        funcs[gpu] = app.function(
            name="render-" + gpu.lower(),
            image=image,
            gpu=gpu,
            cpu=(cores, cores),
            memory=(MEMORY_GIB * 1024, MEMORY_GIB * 1024),
            timeout=max(j["timeout"] for j in jobs),
            retries=0,
            startup_timeout=120,
            max_containers=count,
            scaledown_window=2,
            serialized=True,
            include_source=False,
        )(worker)
    reports = []

    def invoke(job):
        t = time.monotonic()
        launch_time = time.time()
        call = funcs[job["gpu"]].spawn(job)
        try:
            result = call.get(timeout=job["timeout"] + 180)
        except BaseException:
            call.cancel(terminate_containers=True)
            raise
        elapsed = time.monotonic() - t
        received = time.time()
        files = result.pop("files")
        out = folder / job["id"]
        out.mkdir()
        for name, data in files.items():
            (out / Path(name).name).write_bytes(data)
        report = {
            **result,
            "job": job,
            "wallSeconds": elapsed,
            "startupSeconds": result["entered"] - launch_time,
            "returnSeconds": received - result["exited"],
            "bytes": sum(map(len, files.values())),
            "workerUSD": result["workerSeconds"] * job["rate"],
        }
        (out / "report.json").write_text(json.dumps(report, indent=2))
        print(
            job["id"],
            result["info"],
            f"wall {elapsed:.2f}s worker {result['workerSeconds']:.2f}s",
            "PASS" if report["ok"] else "FAIL",
            result["log"][-750:],
            flush=True,
        )
        return report

    with modal.enable_output(), app.run():
        ready = time.monotonic()
        with concurrent.futures.ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            futures = {pool.submit(invoke, j): j for j in jobs}
            for f in concurrent.futures.as_completed(futures):
                try:
                    reports.append(f.result())
                except Exception as e:  # noqa: BLE001 - record each remote worker failure
                    job = futures[f]
                    reports.append({"job": job, "ok": False, "error": str(e)[:800]})
                    print(
                        job["id"], "ERROR", type(e).__name__, str(e)[:350], flush=True
                    )
        end = time.monotonic()
    summary = {
        "appStartupSeconds": ready - started,
        "parallelSeconds": end - ready,
        "totalSeconds": time.monotonic() - started,
        "workerUSD": sum(r.get("workerUSD", 0) for r in reports),
        "workers": reports,
    }
    (folder / "summary.json").write_text(json.dumps(summary, indent=2))
    print(
        "Total measured worker compute estimate",
        round(summary["workerUSD"], 5),
        "USD",
        flush=True,
    )
    if not all(r["ok"] for r in reports):
        sys.exit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["probe", "bench", "fight-bench"])
    parser.add_argument("--gpus", default="RTX-PRO-6000,L40S,A10,L4")
    parser.add_argument(
        "--out",
        type=Path,
        default=ROOT / "renders/modal" / time.strftime("%Y%m%d-%H%M%S"),
    )
    parser.add_argument("--budget-usd", type=float)
    parser.add_argument("--submit", action="store_true")
    parser.add_argument("--cores", type=int, choices=[2, 4, 8], default=4)
    parser.add_argument("--samples", type=int, default=24)
    args = parser.parse_args()
    if not 3 <= args.samples <= 600:
        parser.error("Use 3 to 600 frames per test.")
    timeout = {"probe": 60, "bench": 120, "fight-bench": 180}[args.mode]
    if args.mode == "fight-bench" and args.samples > 24:
        parser.error("Choose at most 24 isolated samples per fight shot.")
    jobs = []
    for i, gpu in enumerate(args.gpus.split(",")):
        if gpu not in GPU_RATES:
            parser.error("Select from " + ", ".join(GPU_RATES))
        jobs.append(
            {
                "gpu": gpu,
                "mode": args.mode,
                "id": f"{i + 1:02d}-{gpu}",
                "timeout": timeout,
                "samples": args.samples,
            }
        )
    run(jobs, args.out, budget=args.budget_usd, submit=args.submit, cores=args.cores)
