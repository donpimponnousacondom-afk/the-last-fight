"""Render on up to ten Modal GPUs with a shared queue or a recorded draw order."""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import math
import shutil
import struct
import subprocess
import time
from bisect import bisect_right
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from run import CPU_RATE, GPU_RATES, MAX_GPUS, MEMORY_GIB, MEMORY_RATE, build_image


def consume(plan, queue, index):
    # All dependencies here run in the rented container. Leave the local Python
    # environment, workspace and login files behind.
    import json
    import os
    import subprocess
    import tempfile
    import time
    from pathlib import Path

    entered = time.time()
    # Keep a serial take self-contained. No per-chunk round trips for one GPU.
    local_ranges = iter(queue) if isinstance(queue, list) else None
    if local_ranges is None and queue.len() == 0:
        return None
    with tempfile.TemporaryDirectory(prefix="frames-") as tmp:
        folder = Path(tmp)
        spec = folder / "take.json"
        spec.write_text(json.dumps(plan))
        env = {
            **os.environ,
            "RGPU_PW_CORE": "/opt/last-fight/node_modules/playwright-core",
            "LAST_FIGHT_RENDER_HOST": "modal",
            "NODE_OPTIONS": "--require=/opt/last-fight/gpu_preload.cjs",
        }
        log = folder / "worker.log"
        with (
            log.open("w") as stream,
            subprocess.Popen(
                ["node", "scripts/modal/session.mjs", str(spec)],
                cwd="/opt/last-fight",
                text=True,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=stream,
                env=env,
            ) as process,
        ):

            def receive():
                for line in process.stdout:
                    if line.startswith("@frame "):
                        return json.loads(line[7:])
                raise RuntimeError(
                    "Chromium worker stopped. " + log.read_text()[-1400:]
                )

            try:
                ready = receive()
                if "nvidia" not in ready["info"]["renderer"].lower():
                    raise RuntimeError("GPU verification failed")
                while True:
                    task = (
                        next(local_ranges, None)
                        if local_ranges is not None
                        else queue.get(block=False)
                    )
                    if task is None:
                        break
                    process.stdin.write(json.dumps(task) + "\n")
                    process.stdin.flush()
                    segment = receive()
                    # Stream one range at a time. Reading an entire PNG take
                    # back into a single serialized response can exhaust RAM
                    # on the quickest (and therefore busiest) workers.
                    files = {}
                    for f in folder.iterdir():
                        if f.suffix in (".png", ".jpg", ".ivf", ".h264"):
                            if not task.get("warm"):
                                files[f.name] = f.read_bytes()
                            f.unlink()
                    if task.get("warm"):
                        continue
                    yield {
                        "index": index,
                        "entered": entered,
                        "ready": ready,
                        "segment": segment,
                        "files": files,
                        "exited": time.time(),
                    }
                    del files

                process.stdin.write("end\n")
                process.stdin.flush()
                if process.wait(timeout=10):
                    raise RuntimeError(log.read_text()[-1200:])
            finally:
                if process.poll() is None:
                    process.kill()


def split_ranges(plan, workers):
    if workers != "auto" and not 1 <= int(workers) <= MAX_GPUS:
        raise ValueError("Use auto or 1 to 10 workers.")
    first, last, step = plan["from"], plan["to"], plan["step"]
    total = (last - first) // step + 1
    # Make the range size independent of allocation and queue order. Two exports
    # with different worker counts then share exactly the same codec key frames.
    chunk = plan.get("chunk") or (12 if plan["format"] in ("webm", "mp4") else 3)
    if not 1 <= chunk <= 120:
        raise ValueError("Chunk must be 1 to 120 frames.")
    ranges = [
        {"first": first + offset * step, "count": min(chunk, total - offset)}
        for offset in range(0, total, chunk)
    ]
    # On a five-second 24 fps shot the single worker was within one second
    # of the 10-worker ceiling at about a quarter of the total cost.
    if workers == "auto":
        per_worker = {"webm": 120, "mp4": 120, "jpg": 48, "png": 16}[plan["format"]]
        workers = min(MAX_GPUS, math.ceil(total / per_worker))
    return ranges, min(int(workers), len(ranges))


def replay_batches(order, ranges, workers, pending):
    """Recreate each browser's draw history, including on partial recovery."""
    tasks = {item["first"]: item for item in ranges}
    if not isinstance(order, list) or len(order) != workers:
        raise ValueError("The recorded draw order must match the worker count.")
    if any(not isinstance(group, list) or not group for group in order):
        raise ValueError("Every recorded worker must have one or more ranges.")
    starts = [n for group in order for n in group]
    if (
        any(type(n) is not int for n in starts)
        or len(starts) != len(tasks)
        or set(starts) != tasks.keys()
    ):
        raise ValueError("The draw order must cover each range exactly once.")
    needed = {item["first"] for item in pending}
    batches = {}
    for index, group in enumerate(order):
        # A previous browser may have initialized transparent layers before
        # the missing frame. Replay its prefix without transferring those PNGs.
        stop = max((i + 1 for i, n in enumerate(group) if n in needed), default=0)
        if stop:
            batches[index] = [
                tasks[n] if n in needed else dict(tasks[n], warm=True)
                for n in group[:stop]
            ]
    return batches


def planned_timeout(plan, ranges, workers, gpu):
    """Allow for scene construction, warmed draws, encoding and queue traffic."""
    if not ranges or plan.get("scene") != "fight":
        return 60
    # Fit the 1080p samples with headroom, especially for the wide shots.
    # A non-zero shutter integrates three subframes on the same worker.
    normal, shutter = {
        "RTX-PRO-6000": (0.100, 0.175),
        "A10": (0.165, 0.315),
        "L40S": (0.160, 0.300),
    }.get(gpu, (0.32, 0.58))
    draw = shutter if plan.get("shutter") else normal
    output = {"png": 0.26, "jpg": 0.13, "mp4": 0.046, "webm": 0.049}[plan["format"]]
    cuts = plan.get("cuts", [0])
    visited = {
        bisect_right(cuts, chunk["first"] + i * plan["step"])
        for chunk in ranges
        for i in range(chunk["count"])
    }
    frames = math.ceil(sum(c["count"] for c in ranges) / workers)
    packets = math.ceil(len(ranges) / workers)
    # Late workers can leave the early ones with an extra chunk or two.
    # Include the cold scenes still present after checkpoint recovery.
    setup = 20 + 3 * len(visited)
    seconds = setup + frames * (draw + output) + 0.12 * packets
    return min(1800, max(60, 30 * math.ceil(seconds / 30)))


def join_ivf(paths, dest, total):
    written = 0
    original = None
    with dest.open("xb") as out:
        for path in paths:
            with path.open("rb") as src:
                header = src.read(32)
                if (
                    len(header) != 32
                    or header[:4] != b"DKIF"
                    or header[8:12] != b"VP90"
                ):
                    raise ValueError(f"Invalid VP9 segment {path.name}")
                if original is None:
                    original = header[:24]
                    out.write(original + struct.pack("<II", total, 0))
                elif header[:24] != original:
                    raise ValueError("Segment settings changed mid-shot.")
                frames = struct.unpack_from("<I", header, 24)[0]
                for n in range(frames):
                    size, timestamp = struct.unpack("<IQ", src.read(12))
                    packet = src.read(size)
                    if len(packet) != size or not size or timestamp != n:
                        raise ValueError("Incomplete or reordered segment.")
                    out.write(struct.pack("<IQ", size, written))
                    out.write(packet)
                    written += 1
                if src.read(1):
                    raise ValueError("Unexpected trailing data.")
    if written != total:
        raise ValueError("Wrong number of encoded frames.")


def assemble(folder, plan, segments):
    expected = list(range(plan["from"], plan["to"] + 1, plan["step"]))
    poses = [p for segment in segments for p in segment["poses"]]
    if [p["frame"] for p in poses] != expected:
        raise ValueError("Missing, duplicate or reordered frame poses.")
    (folder / "poses.json").write_text(json.dumps(poses, indent=2))
    if plan["format"] in ("png", "jpg"):
        for pose in poses:
            f = folder / pose["file"]
            if hashlib.sha256(f.read_bytes()).hexdigest() != pose["sha256"]:
                raise ValueError(f"Frame checksum failed for {f.name}.")
        return {"images": len(poses), "hashesVerified": True}
    paths = [folder / "segments" / s["file"] for s in segments]
    total = len(expected)
    target = folder / ("take." + plan["format"])
    fps = plan["project"]["fps"]
    args = ["ffmpeg", "-hide_banner", "-v", "error", "-n"]
    if plan["format"] == "webm":
        raw = folder / "segments" / "assembled.ivf"
        join_ivf(paths, raw, total)
        args.extend(["-i", str(raw), "-c:v", "copy"])
    else:
        raw = folder / "segments" / "assembled.h264"
        with raw.open("xb") as out:
            for path in paths:
                with path.open("rb") as src:
                    shutil.copyfileobj(src, out)
        args.extend(
            [
                "-fflags",
                "+genpts",
                "-r",
                str(fps),
                "-f",
                "h264",
                "-i",
                str(raw),
                "-c:v",
                "copy",
                "-movflags",
                "+faststart",
            ]
        )
    subprocess.run(
        args + ["-an", "-map_metadata", "-1", "-fflags", "+bitexact", str(target)],
        check=True,
    )
    raw.unlink()
    streams = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_entries",
                "stream=codec_name,codec_type,width,height,r_frame_rate",
                "-of",
                "json",
                str(target),
            ]
        )
    )["streams"]
    if (
        len(streams) != 1
        or streams[0]["codec_type"] != "video"
        or (streams[0]["width"], streams[0]["height"])
        != (plan["width"], plan["height"])
        or streams[0]["r_frame_rate"] != f"{fps}/1"
    ):
        raise ValueError("Unexpected stream, dimensions or frame rate.")
    result = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-xerror", "-i", str(target), "-f", "framemd5", "-"],
        text=True,
    )
    lines = [
        line.split(",") for line in result.splitlines() if not line.startswith("#")
    ]
    if len(lines) != total or any(int(line[2]) != i for i, line in enumerate(lines)):
        raise ValueError(
            "Decoded frame count or timestamps do not match the requested take."
        )
    return dict(
        **streams[0],
        file=target.name,
        decoded=len(lines),
        distinct=len({line[-1] for line in lines}),
        sha256=hashlib.sha256(target.read_bytes()).hexdigest(),
    )


def build_key(gpu):
    # A resume must never combine different source builds or GPU models.
    from run import HERE, ROOT

    dist = ROOT / "dist"
    items = [p for p in dist.rglob("*") if p.is_file() and "films" not in p.parts]
    items.extend(
        [HERE / name for name in ("session.mjs", "video.mjs", "benchmark.mjs")]
    )
    items.append(ROOT / "scripts/browser.mjs")
    digest = hashlib.sha256(gpu.encode())
    for item in sorted(items):
        digest.update(item.relative_to(ROOT).as_posix().encode())
        digest.update(hashlib.sha256(item.read_bytes()).digest())
    return digest.hexdigest()


def filenames(plan, seg):
    first = seg["first"]
    expected = list(range(first, first + seg["count"] * plan["step"], plan["step"]))
    if [p["frame"] for p in seg["poses"]] != expected:
        raise ValueError("Invalid pose sequence in range.")
    fmt = plan["format"]
    if fmt in ("png", "jpg"):
        names = [f"frame-{n:05d}.{fmt}" for n in expected]
        if names != [p["file"] for p in seg["poses"]]:
            raise ValueError("Unexpected frame filenames.")
        return names
    suffix = "ivf" if fmt == "webm" else "h264"
    if seg["file"] != f"part-{first:05d}.{suffix}":
        raise ValueError("Unexpected segment filename.")
    return [seg["file"]]


def artifact(folder, name):
    return (
        folder / name if name.endswith((".png", ".jpg")) else folder / "segments" / name
    )


def commit_range(folder, plan, seg, files):
    names = filenames(plan, seg)
    if set(names) != set(files):
        raise ValueError("Missing or unexpected output files.")
    hashes = {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}
    for pose in seg["poses"]:
        if "file" in pose and pose["sha256"] != hashes[pose["file"]]:
            raise ValueError("Frame failed the worker checksum.")
    for name in names:
        dest = artifact(folder, name)
        temp = dest.with_suffix(".partial")
        temp.write_bytes(files[name])
        temp.replace(dest)
    # Write a receipt only after all of its files are complete. A failed
    # transfer leaves the prior receipts usable, even if the driver stops.
    receipt = folder / "segments" / f"range-{seg['first']:05d}.json"
    temp = receipt.with_suffix(".partial")
    temp.write_text(json.dumps({"segment": seg, "hashes": hashes}))
    temp.replace(receipt)


def recover(folder, plan, ranges, gpu):
    if json.loads((folder / "plan.json").read_text()) != plan or (
        folder / "build.sha256"
    ).read_text() != build_key(gpu):
        raise ValueError(
            "Resume requires the same build, shot, range, settings and GPU."
        )
    done = []
    todo = []
    for task in ranges:
        receipt = folder / "segments" / f"range-{task['first']:05d}.json"
        try:
            row = json.loads(receipt.read_text())
            seg = row["segment"]
            if seg["count"] != task["count"] or seg["first"] != task["first"]:
                raise ValueError("Invalid range")
            for name in filenames(plan, seg):
                if (
                    hashlib.sha256(artifact(folder, name).read_bytes()).hexdigest()
                    != row["hashes"][name]
                ):
                    raise ValueError("Bad packet")
        except (OSError, ValueError, TypeError, KeyError):
            todo.append(task)
        else:
            done.append(seg)
    return done, todo


def execute(plan, folder, *, gpu, workers, timeout, budget, submit, resume=False):
    if timeout is not None and not 20 <= timeout <= 1800:
        raise ValueError("Use a timeout from 20 to 1800 seconds.")
    ranges, limit = split_ranges(plan, workers)
    all_ranges = ranges
    completed = []
    if resume:
        if (folder / "manifest.json").exists():
            raise ValueError(
                "That take already completed. Choose a new output directory."
            )
        completed, ranges = recover(folder, plan, ranges, gpu)
        print(f"Checked {len(completed)} previously completed ranges.", flush=True)
    batches = None
    if "workerOrder" in plan:
        batches = replay_batches(plan["workerOrder"], all_ranges, limit, ranges)
        limit = len(batches)
        draws = sum(len(batch) for batch in batches.values())
        print(f"Recorded draw order. {draws - len(ranges)} warm-up ranges.", flush=True)
        suggested = max(
            (planned_timeout(plan, batch, 1, gpu) for batch in batches.values()),
            default=60,
        )
    else:
        limit = min(len(ranges), limit)
        suggested = planned_timeout(plan, ranges, limit, gpu)
    if timeout is None:
        timeout = suggested
    elif plan.get("scene") == "fight" and ranges and timeout < suggested:
        print(
            f"Using the requested {timeout}s. Allow about {suggested}s per worker for this range.",
            flush=True,
        )
    cores = 4
    memory = 16 if plan["format"] == "png" else MEMORY_GIB
    rate = GPU_RATES[gpu] + cores * CPU_RATE + memory * MEMORY_RATE
    projected = limit * rate * (timeout + 5)
    print(
        f"{plan['width']}×{plan['height']} {plan['quality']} {plan['format']} · {len(ranges)} ranges · up to {limit} {gpu} workers · {timeout}s timeout · compute ceiling estimate ${projected:.4f}",
        flush=True,
    )
    if not submit:
        print("Dry run. No remote app was started.")
        return
    if projected and (not budget or not math.isfinite(budget) or budget < projected):
        raise ValueError("Specify --budget-usd covering the estimate.")
    if plan["format"] in ("webm", "mp4") and not (
        shutil.which("ffprobe") and shutil.which("ffmpeg")
    ):
        raise RuntimeError("Install FFmpeg and ffprobe before rendering video.")
    from contextlib import nullcontext

    import modal

    if not resume:
        folder.mkdir(parents=True, exist_ok=False)
        (folder / "segments").mkdir()
        (folder / "shot.json").write_text(json.dumps(plan["project"], indent=2))
        (folder / "plan.json").write_text(json.dumps(plan, indent=2))
        (folder / "build.sha256").write_text(build_key(gpu))
    elif plan["format"] in ("webm", "mp4"):
        # A previous verification may have been interrupted between mux and
        # decode. Only derived files in this validated take are regenerated.
        suffix = "ivf" if plan["format"] == "webm" else "h264"
        (folder / "segments" / ("assembled." + suffix)).unlink(missing_ok=True)
        (folder / ("take." + plan["format"])).unlink(missing_ok=True)
    print("Saving to", folder, flush=True)
    start = time.monotonic()
    t0 = time.time()
    pending = {task["first"]: task["count"] for task in ranges}
    results = {}
    errors = []

    def finish():
        validation_start = time.monotonic()
        segments = sorted(
            completed + [seg for w in results.values() for seg in w["segments"]],
            key=lambda s: s["first"],
        )
        output = assemble(folder, plan, segments)
        return output, len(segments), time.monotonic() - validation_start

    def accept(record):
        files = record.pop("files")
        seg = record.pop("segment")
        if pending.get(seg["first"]) != seg["count"]:
            raise ValueError("Wrong or duplicate range returned.")
        commit_range(folder, plan, seg, files)
        pending.pop(seg["first"])
        worker = results.setdefault(
            record["index"], dict(**record, segments=[], bytes=0)
        )
        worker["received"] = time.time()
        worker["exited"] = record["exited"]
        worker["bytes"] += sum(map(len, files.values()))
        worker["segments"].append(seg)
        print(
            f"Worker {worker['index'] + 1} · {seg['count']} frames from {seg['first']} · {len(pending)} ranges remaining",
            flush=True,
        )

    if ranges:
        app = modal.App("the-last-fight-sequence")
        render = app.function(
            name="sequence",
            gpu=gpu,
            cpu=(cores, cores),
            memory=(memory * 1024, memory * 1024),
            image=build_image(modal),
            max_containers=limit,
            scaledown_window=2,
            timeout=timeout,
            startup_timeout=120,
            serialized=True,
            include_source=False,
        )(consume)

        shared = limit > 1 and batches is None
        tasks = modal.Queue.ephemeral() if shared else nullcontext(ranges)
        with (
            ThreadPoolExecutor(max_workers=1) as checker,
            modal.enable_output(),
            app.run(),
            tasks as queue,
        ):
            if shared:
                queue.put_many(ranges)
            dispatch = time.monotonic()

            async def stream(index):
                work = batches[index] if batches is not None else queue
                try:
                    async with asyncio.timeout(timeout + 180):
                        async for record in render.remote_gen.aio(plan, work, index):
                            # All commits run on this event loop. No shared
                            # locks, writes to the same file or stale checks.
                            accept(record)
                            del record
                            if not pending:
                                return
                except Exception as exc:  # noqa: BLE001 - record remote errors while other workers finish
                    errors.append(str(exc)[:800])
                    print("Worker failure", errors[-1], flush=True)

            async def collect():
                indices = batches.keys() if batches is not None else range(limit)
                running = [asyncio.create_task(stream(i)) for i in indices]
                try:
                    for done in asyncio.as_completed(running):
                        await done
                        if not pending:
                            return
                finally:
                    for task in running:
                        if not task.done():
                            task.cancel()
                    await asyncio.gather(*running, return_exceptions=True)

            asyncio.run(collect())
            if pending:
                raise RuntimeError(
                    f"Missing ranges {list(pending)}. Retry the same output with --resume. {errors[:1]}"
                )
            returned = time.monotonic()
            validation = checker.submit(finish)
        output, segment_count, check_seconds = validation.result()
    else:
        dispatch = returned = start
        output, segment_count, check_seconds = finish()
    closed = time.monotonic()
    active = list(results.values())
    busy = sum(r["exited"] - r["entered"] for r in active)
    timing = {
        "setupSeconds": dispatch - start,
        "dispatchToFilesSeconds": returned - dispatch,
        "cleanupAndCheckSeconds": closed - returned,
        "muxAndCheckSeconds": check_seconds,
        "totalSeconds": closed - start,
        "workerSeconds": busy,
        "workerUSD": busy * rate,
        "rateUSDperSecond": rate,
        "peakContributors": max(
            (
                sum(x["entered"] <= r["entered"] < x["exited"] for x in active)
                for r in active
            ),
            default=0,
        ),
        "workerLimit": limit,
        "timeoutSeconds": timeout,
        "contributingWorkers": len(active),
        "reusedFrames": sum(seg["count"] for seg in completed),
        "gpu": gpu,
        "output": output,
        "started": t0,
        "workers": active,
        "errors": errors,
    }
    (folder / "manifest.json").write_text(json.dumps(timing, indent=2))
    print(
        f"PASS · {segment_count} segments · {len(active)} contributing workers · {timing['totalSeconds']:.2f}s including verification · measured worker compute ~${busy * rate:.5f}"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    parser.add_argument("--gpu", choices=GPU_RATES, default="RTX-PRO-6000")
    parser.add_argument("--workers", default="auto")
    parser.add_argument(
        "--timeout",
        type=int,
        help="Override the per-worker time allowance, in seconds.",
    )
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument(
        "--order", type=Path, help="Recorded range starts per worker (JSON)"
    )
    parser.add_argument("--submit", action="store_true")
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--budget-usd", type=float)
    a = parser.parse_args()
    plan = json.loads(a.plan.read_text())
    if a.order is not None:
        plan["workerOrder"] = json.loads(a.order.read_text())
    execute(
        plan,
        a.out,
        gpu=a.gpu,
        workers=a.workers,
        timeout=a.timeout,
        budget=a.budget_usd,
        submit=a.submit,
        resume=a.resume,
    )
