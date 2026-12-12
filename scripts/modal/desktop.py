"""Run desktop smoke tests or render transparent asset previews on one Modal NVIDIA worker."""

import argparse
import hashlib
import json
import subprocess
import tempfile
import time
from pathlib import Path

from run import GPU_RATES, ROOT, run


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--catalog", action="store_true")
    parser.add_argument("--set", choices=["vehicles", "all"], default="all")
    parser.add_argument("--gpu", choices=GPU_RATES, default="A10")
    parser.add_argument(
        "--out",
        type=Path,
        default=ROOT / "renders/desktop" / time.strftime("%Y%m%d-%H%M%S"),
    )
    parser.add_argument("--timeout", type=int, default=150)
    parser.add_argument("--submit", action="store_true")
    parser.add_argument("--budget-usd", type=float)
    a = parser.parse_args()
    if not 30 <= a.timeout <= 480:
        parser.error("Choose a timeout between 30 and 480 seconds.")
    mode = "catalog" if a.catalog else "desktop"
    jobs = [
        {"id": mode, "mode": mode, "gpu": a.gpu, "timeout": a.timeout, "scope": a.set}
    ]
    with tempfile.TemporaryDirectory(prefix="last-fight-bundles-") as folder:
        if a.catalog:
            subprocess.run(["node", "scripts/gear.mjs", folder], cwd=ROOT, check=True)
        run(
            jobs,
            a.out,
            submit=a.submit,
            budget=a.budget_usd,
            bundles=Path(folder) if a.catalog else None,
        )
    if a.submit:
        result = json.loads((a.out / mode / "report.json").read_text())["result"]
        print("Verified", result["info"]["renderer"])
        files = []
        for item in result["images"]:
            file = a.out / mode / item["file"]
            data = file.read_bytes()
            if hashlib.sha256(data).hexdigest() != item["sha256"]:
                raise ValueError(f"Corrupt download {file}")
            if a.catalog:
                dest = ROOT / "public" / item["collection"] / (item["id"] + ".png")
                files.append((dest, data))
        for dest, data in files:
            dest.parent.mkdir(exist_ok=True)
            dest.write_bytes(data)
        print("Verified", len(result["images"]), "images in", a.out / mode)


if __name__ == "__main__":
    main()
