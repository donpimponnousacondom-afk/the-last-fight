"""Read the pinned CC0 VSCO 2 samples. Partial checkouts can refill a local cache."""

import json
import time
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha1
from pathlib import Path
from urllib.parse import quote
from urllib.request import urlopen

PACK = json.loads(Path(__file__).with_name("samples.json").read_text())
SAMPLES = PACK["instruments"]
BASE = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/" + PACK["commit"] + "/"
BUNDLED = Path(__file__).resolve().parents[2] / "film" / "audio" / "vsco2"
CACHE = Path.home() / ".cache" / "the-last-fight" / "vsco2"


def digest(data):
    return sha1(f"blob {len(data)}\0".encode() + data).hexdigest()


def acquire(sample):
    name, _, sha = sample
    bundled = BUNDLED / (sha + ".wav")
    if bundled.is_file():
        if digest(bundled.read_bytes()) != sha:
            raise ValueError(f"Instrument sample failed its checksum: {bundled.name}")
        return bundled
    local = CACHE / (sha + ".wav")
    if local.is_file() and digest(local.read_bytes()) == sha:
        return local
    for attempt in range(4):
        try:
            with urlopen(BASE + quote(name), timeout=45) as src:
                data = src.read()
            if digest(data) != sha or data[:4] != b"RIFF":
                raise ValueError(f"Unexpected WAV from {name}")
            CACHE.mkdir(parents=True, exist_ok=True)
            local.write_bytes(data)
            return local
        except (OSError, ValueError):
            if attempt == 3:
                raise
            time.sleep(1 + attempt)


def download():
    samples = [s for section in SAMPLES.values() for s in section]
    with ThreadPoolExecutor(max_workers=6) as pool:
        paths = list(pool.map(acquire, samples))
    print(
        f"{len(paths)} verified VSCO 2 CE samples, {sum(p.stat().st_size for p in paths) / 1e6:.1f} MB"
    )


if __name__ == "__main__":
    download()
