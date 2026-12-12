"""Offline checks for the render queue, packet order, checksums and cost gate."""

import csv
import hashlib
import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "modal"))
from run import run
from sequence import (
    assemble,
    execute,
    join_ivf,
    planned_timeout,
    replay_batches,
    split_ranges,
)


def plan(frames, kind="webm", start=0, step=1):
    return {
        "from": start,
        "to": start + (frames - 1) * step,
        "step": step,
        "format": kind,
        "width": 1920,
        "height": 1080,
        "quality": "cinema",
        "project": {"fps": 24},
    }


def packets(timestamps, width=1920):
    header = struct.pack(
        "<4sHH4sHHIIII", b"DKIF", 0, 32, b"VP90", width, 1080, 24, 1, len(timestamps), 0
    )
    return header + b"".join(struct.pack("<IQ", 1, n) + b"x" for n in timestamps)


class RenderChecks(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def test_recorded_order_matches_original_worker_for_every_frame(self):
        film = Path(__file__).resolve().parents[1] / "film" / "motion"
        take = json.loads((film / "plan.json").read_text())
        order = json.loads((film / "worker-order.json").read_text())
        ranges, count = split_ranges(take, "10")
        batches = replay_batches(order, ranges, count, ranges)
        with (film / "frames.csv").open(newline="", encoding="utf-8") as file:
            published = [int(row["worker"]) for row in csv.DictReader(file)]
        owners = [None] * 7080
        for index, batch in batches.items():
            self.assertEqual([r["first"] for r in batch], order[index])
            for r in batch:
                self.assertNotIn("warm", r)
                for n in range(r["first"], r["first"] + r["count"]):
                    self.assertIsNone(owners[n])
                    owners[n] = index + 1
        self.assertEqual(owners, published)

    def test_partial_replay_keeps_prefix_and_skips_finished_workers(self):
        ranges, count = split_ranges(dict(plan(9, "png"), chunk=2), 2)
        order = [[0, 4], [2, 6, 8]]
        batches = replay_batches(order, ranges, count, [ranges[3]])
        self.assertEqual(batches, {1: [dict(ranges[1], warm=True), ranges[3]]})
        self.assertNotIn("warm", ranges[1])
        self.assertEqual(replay_batches(order, ranges, count, []), {})

    def test_bad_draw_order_fails_before_booking(self):
        ranges, count = split_ranges(dict(plan(6, "png"), chunk=2), 2)
        for order in (
            [[0, 2, 4]],
            [[0], [2, 2]],
            [[0], [4]],
            [[], [0, 2, 4]],
            [[0, 1], [4]],
        ):
            with self.assertRaises(ValueError):
                replay_batches(order, ranges, count, ranges)

    def test_limit_and_worker_count_independent_keyframes(self):
        self.assertEqual(split_ranges(plan(120), "auto")[1], 1)
        self.assertEqual(split_ranges(plan(240), "auto")[1], 2)
        self.assertEqual(split_ranges(plan(1200), "auto")[1], 10)
        self.assertEqual(split_ranges(plan(2500), "auto")[1], 10)
        self.assertEqual(split_ranges(plan(1), "10")[1], 1)
        self.assertEqual(split_ranges(plan(120, "png"), "auto")[1], 8)
        self.assertEqual(split_ranges(plan(120, "jpg"), "auto")[1], 3)
        clip = plan(125, start=47)
        for limit in [1, 3, 7, 10]:
            ranges, workers = split_ranges(clip, limit)
            self.assertEqual(workers, limit)
            self.assertEqual(ranges, split_ranges(clip, 1)[0])
            self.assertEqual(ranges[-1], {"first": 167, "count": 5})
        for limit in [0, -1, 11, 100, "unknown"]:
            with self.assertRaises(ValueError):
                split_ranges(clip, limit)

    def test_fight_timeout_tracks_shutter_and_remaining_work(self):
        take = plan(7080)
        take.update(scene="fight", cuts=list(range(0, 7080, 200)))
        chunks, n = split_ranges(take, "auto")
        self.assertEqual(n, 10)
        ordinary = planned_timeout(take, chunks, n, "RTX-PRO-6000")
        self.assertGreater(ordinary, 60)
        take["shutter"] = 180
        longer = planned_timeout(take, chunks, n, "RTX-PRO-6000")
        self.assertGreater(longer, ordinary)
        self.assertGreater(planned_timeout(take, chunks, 5, "RTX-PRO-6000"), longer)
        self.assertGreater(planned_timeout(take, chunks, n, "A10"), longer)
        self.assertEqual(planned_timeout(take, chunks[:1], 1, "A10"), 60)
        self.assertEqual(planned_timeout(take, [], 0, "A10"), 60)
        self.assertEqual(planned_timeout(plan(120), chunks, n, "A10"), 60)
        self.assertLessEqual(planned_timeout(take, chunks, 1, "A10"), 1800)

    def test_sparse_debug_frames(self):
        shot = plan(17, "jpg", start=59, step=5)
        ranges, workers = split_ranges(shot, 10)
        self.assertEqual(workers, 6)
        indices = [
            r["first"] + i * shot["step"] for r in ranges for i in range(r["count"])
        ]
        self.assertEqual(indices, list(range(59, 140, 5)))

    def test_reassembles_monotonic_timestamps_and_rejects_bad_packets(self):
        first, second, output = [self.root / name for name in ("one", "two", "output")]
        first.write_bytes(packets([0, 1]))
        second.write_bytes(packets([0, 1, 2]))
        join_ivf([first, second], output, 5)
        self.assertEqual(output.read_bytes(), packets(list(range(5))))
        for bad in [
            packets([1, 0, 2]),
            packets([0, 1, 2], 1280),
            packets([0, 1, 2])[:-1],
            packets([0, 1, 2]) + b"x",
            packets([0, 1]),
        ]:
            output.unlink()
            second.write_bytes(bad)
            with self.assertRaises(ValueError):
                join_ivf([first, second], output, 5)

    def test_image_order_and_checksum(self):
        shot = plan(2, "jpg", start=9)
        poses = []
        for n in (9, 10):
            data = bytes([n]) * 64
            file = self.root / f"{n}.jpg"
            file.write_bytes(data)
            poses.append(
                {
                    "frame": n,
                    "file": file.name,
                    "sha256": hashlib.sha256(data).hexdigest(),
                }
            )
        self.assertTrue(assemble(self.root, shot, [{"poses": poses}])["hashesVerified"])
        for bad in [poses[:1], list(reversed(poses)), poses + poses]:
            with self.assertRaises(ValueError):
                assemble(self.root, shot, [{"poses": bad}])
        (self.root / "10.jpg").write_bytes(b"corrupt")
        with self.assertRaises(ValueError):
            assemble(self.root, shot, [{"poses": poses}])

    def test_no_submission_or_files_without_a_sufficient_finite_budget(self):
        path = self.root / "not-created"
        job = {"gpu": "A10", "timeout": 60}
        for budget in (float("nan"), float("inf"), 0.00001, None):
            with self.assertRaises(ValueError):
                execute(
                    plan(1),
                    path,
                    gpu="A10",
                    workers=1,
                    timeout=60,
                    budget=budget,
                    submit=True,
                )
            with self.assertRaises(ValueError):
                run([job], path, budget=budget, submit=True)
        with self.assertRaises(ValueError):
            run([job] * 11, path, budget=1, submit=True)
        execute(
            plan(120),
            path,
            gpu="RTX-PRO-6000",
            workers=10,
            timeout=60,
            budget=None,
            submit=False,
        )
        self.assertFalse(path.exists())


if __name__ == "__main__":
    unittest.main()
