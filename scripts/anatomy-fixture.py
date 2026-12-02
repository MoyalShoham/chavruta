"""Writes the text the anatomy tests check against: each amud that has an anatomy, as the app reads
it (Hebrew lines, and the refs of Rashi and Tosafot on them), in openly licensed versions only.

Run from backend/:  .venv/bin/python ../scripts/anatomy-fixture.py "Berakhot 37b" "Bava Batra 6a"
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from chavruta.sefaria import SefariaClient
from chavruta.shas import DafReader, Shas

OUT = Path(__file__).resolve().parents[1] / "frontend" / "src" / "test" / "anatomy-daf.json"


def main(refs: list[str]) -> int:
    reader = DafReader(SefariaClient(), Shas.load())
    data = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    for ref in refs:
        daf = reader.read(ref)
        lines = {c.ref.rsplit(":", 1)[1]: c.text for c in daf.chunks if c.language == "he"}
        versions = sorted({f"{c.version} ({c.license})" for c in daf.chunks if c.language == "he"})
        commentary = sorted({c.ref for c in daf.commentary if c.language == "he"})
        data[ref] = {"versions": versions, "lines": lines, "commentary": commentary}
        print(f"{ref}: {len(lines)} lines, {len(commentary)} comments")
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
