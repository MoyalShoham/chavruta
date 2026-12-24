"""A retrieval benchmark built from Sefaria's own links, not from questions we wrote.

    python -m chavruta.eval_links gold --csv links-berakhot.csv     # eval/links-gold.jsonl
    python -m chavruta.eval_links run --split dev                    # record rankings (needs the models)
    python -m chavruta.eval_links run --split dev --only bm25        # BM25 alone: no models
    python -m chavruta.eval_links score --split dev --out eval       # metrics from the recordings (CI)

Sefaria links every line of Berakhot to the places that codify it (ein mishpat / ner mitsvah: the
Rambam, the Shulchan Arukh), to its parallels elsewhere in the Talmud (mesorat hashas), and to the
mishnah it quotes. When both ends are in the library, the link is a question with a known answer:
given this line of the Gemara, does retrieval find the halakha that rules on it, or the parallel
passage? Each line of Berakhot, with its Hebrew text as the query, is one question per link type;
its gold is every place it is linked to.

The links come from the public Sefaria export (CSV files of every link, served from
storage.googleapis.com/sefaria-export/links/links0.csv ... links12.csv). `gold` reads those files
(or rows of them filtered to Berakhot) and keeps only links whose other end the library holds. It
is run by hand; the gold file is committed, so nothing here fetches.

A ranking never counts the query line itself, or Rashi and Tosafot on it: they are found by the
query's own words and say nothing about finding a parallel.

Split: a line on an odd daf (2, 3, 5...) is dev, on an even daf holdout. Dev is for choices.
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import re
import sys
import time
from collections import defaultdict
from collections.abc import Iterable, Sequence
from pathlib import Path
from typing import Any

from chavruta.corpus import Chunk
from chavruta.evaluation import (
    BACKEND,
    EVAL,
    RECORDINGS,
    MemoReranker,
    Question,
    _load_rankings,
    _slug,
    configs,
    score_rankings,
)
from chavruta.retrieval import matches
from chavruta.text import strip_marks

GOLD = EVAL / "links-gold.jsonl"
CORPUS = BACKEND / "corpus" / "chunks.jsonl.gz"
OUT = RECORDINGS / "links"
WORK = "Berakhot"
# Sefaria's link types -> ours; other types (commentary, quotation, untyped) are not used.
TYPES = {
    "ein mishpat / ner mitsvah": "ein_mishpat",
    "ein mishpat": "ein_mishpat",
    "mesorat hashas": "mesorat_hashas",
    "mishnah in talmud": "mishnah",
}
LINE = re.compile(rf"^{WORK} (\d+)([ab]):(\d+)(?:-(\d+))?$")


def load_corpus(path: Path = CORPUS) -> list[Chunk]:
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as f:
        return [Chunk(**json.loads(line)) for line in f if line.strip()]


def lines_of(ref: str) -> list[str]:
    """The lines of Berakhot a link's end names: "Berakhot 10b:37-41" is five lines. [] if it is
    not a line or a range of lines of one amud ("Berakhot 11" is a whole daf, too coarse)."""
    m = LINE.match(ref)
    if not m:
        return []
    daf, amud, first, last = m.group(1), m.group(2), int(m.group(3)), int(m.group(4) or m.group(3))
    return [f"{WORK} {daf}{amud}:{n}" for n in range(first, last + 1)] if last - first < 12 else []


def split_of(line: str) -> str:
    m = LINE.match(line)
    return "dev" if m and int(m.group(1)) % 2 == 1 else "holdout"


def build_gold(rows: Iterable[Sequence[str]], library: set[str]) -> list[dict[str, Any]]:
    """Questions from export rows (Citation 1, Citation 2, Connection Type, Text 1, Text 2, ...):
    one per (line of Berakhot, link type), its gold every other end the library holds."""
    gold: dict[tuple[str, str], set[str]] = defaultdict(set)
    held_sorted = sorted(library)
    for row in rows:
        if len(row) < 5 or row[2] not in TYPES:
            continue
        kind = TYPES[row[2]]
        for here, there in ((row[0], row[1]), (row[1], row[0])):
            for line in lines_of(here):
                if line not in library:
                    continue
                targets = lines_of(there) or [there]
                for t in targets:
                    if _held(t, held_sorted) and not (t == line or matches(t, line) or matches(line, t)):
                        gold[(line, kind)].add(t)
    out = [
        {"id": f"{kind}:{line}", "split": split_of(line), "type": kind, "ref": line, "gold": sorted(g)}
        for (line, kind), g in gold.items()
        if g
    ]
    return sorted(out, key=lambda q: (q["type"], _order(q["ref"])))


def _held(ref: str, sorted_refs: list[str]) -> bool:
    import bisect

    i = bisect.bisect_left(sorted_refs, ref)
    return i < len(sorted_refs) and (sorted_refs[i] == ref or sorted_refs[i].startswith(ref + ":"))


def _order(line: str) -> tuple[int, str, int]:
    m = LINE.match(line)
    return (int(m.group(1)), m.group(2), int(m.group(3))) if m else (0, "", 0)


def load_gold(path: Path = GOLD, split: str | None = None) -> list[dict[str, Any]]:
    rows = [json.loads(x) for x in path.read_text(encoding="utf-8").splitlines() if x.strip()]
    return [r for r in rows if split is None or r["split"] == split]


def questions(gold: Sequence[dict[str, Any]], chunks: Sequence[Chunk]) -> list[Question]:
    """The gold as questions: the query is the line's Hebrew text, without vowel points."""
    hebrew = {c.ref: c.text for c in chunks if c.language == "he"}
    return [
        Question(g["id"], g["split"], "he", g["type"], strip_marks(hebrew[g["ref"]]), tuple(g["gold"]))
        for g in gold
        if g["ref"] in hebrew
    ]


def own(ref: str, line: str) -> bool:
    """A hit that is the query line itself, or a comment on it."""
    return ref == line or ref.startswith((f"Rashi on {line}:", f"Tosafot on {line}:"))


def rank(hits_refs: Sequence[str], line: str, k: int = 10) -> list[int]:
    """Positions of the first k hits that are not the line itself or its commentary."""
    return [i for i, r in enumerate(hits_refs) if not own(r, line)][:k]


# ---- commands -------------------------------------------------------------------------------------


def cmd_gold(args: argparse.Namespace) -> int:
    library = {c.ref for c in load_corpus()}
    rows: list[list[str]] = []
    for path in args.csv:
        with open(path, encoding="utf-8", newline="") as f:
            rows += [r for r in csv.reader(f) if len(r) >= 5 and WORK in (r[3], r[4])]
    gold = build_gold(rows, library)
    GOLD.write_text("".join(json.dumps(g, ensure_ascii=False) + "\n" for g in gold), encoding="utf-8")
    counts: dict[str, int] = defaultdict(int)
    for g in gold:
        counts[f"{g['split']}/{g['type']}"] += 1
    print(json.dumps(counts, indent=1, sort_keys=True))
    print(f"{len(gold)} questions -> {GOLD}")
    return 0


def cmd_run(args: argparse.Namespace) -> int:
    from chavruta.retrieval import Retriever

    chunks = load_corpus()
    gold = load_gold(split=args.split)
    qs = questions(gold, chunks)
    line_of = {g["id"]: g["ref"] for g in gold}
    wanted = [c for c in configs(args.models, args.rerank_models) if not args.only or c.name in args.only]
    out_dir = OUT / args.split
    out_dir.mkdir(parents=True, exist_ok=True)
    reranker = None
    if any(c.rerank for c in wanted):
        from chavruta.embeddings import CrossEncoderReranker

        reranker = MemoReranker(CrossEncoderReranker())
    for model in dict.fromkeys(c.model for c in wanted):
        embedder: Any = None
        vectors: Any = None
        if model is not None:
            embedder, vectors = _semantic(model, chunks)
        retriever = Retriever(chunks, embedder, vectors, reranker)
        for c in (c for c in wanted if c.model == model):
            retriever.rerank_top = c.rerank_top
            rankings = []
            for q in qs:
                start = time.perf_counter()
                hits = retriever.search(q.question, k=30, mode=c.mode, rerank=c.rerank)
                keep = rank([h.chunk.ref for h in hits], line_of[q.id])
                rankings.append(
                    {
                        "id": q.id,
                        "refs": [hits[i].chunk.ref for i in keep],
                        "scores": [round(hits[i].score, 6) for i in keep],
                        "seconds": time.perf_counter() - start,
                    }
                )
            path = out_dir / f"{_slug(c.name)}.json"
            path.write_text(
                json.dumps({"config": c.__dict__, "rankings": rankings}, ensure_ascii=False, indent=1),
                encoding="utf-8",
                newline="\n",
            )
            print(f"recorded {c.name} ({len(rankings)} questions)", flush=True)
    return 0


def _semantic(model: str, chunks: Sequence[Chunk]) -> tuple[Any, Any]:
    """The embedder and the passage vectors: the shipped snapshot's for the chosen model."""
    import numpy as np

    from chavruta.embeddings import CHOSEN_MODEL, MODELS, SentenceEmbedder

    if model != CHOSEN_MODEL:
        raise SystemExit(f"only {CHOSEN_MODEL} ships with the corpus; embed the others first")
    data = np.load(BACKEND / "corpus" / f"vectors-{model}.npz")
    by_id = dict(zip(data["ids"].tolist(), data["vectors"].astype(np.float32), strict=True))
    ids = [f"{c.ref}|{c.language}|{c.version}" for c in chunks]
    missing = [i for i in ids if i not in by_id]
    if missing:
        raise SystemExit(f"{len(missing)} passages have no vector in the snapshot, e.g. {missing[0]}")
    return SentenceEmbedder(MODELS[model]), np.stack([by_id[i] for i in ids])


def cmd_score(args: argparse.Namespace) -> int:
    gold = load_gold(split=args.split)
    qs = [Question(g["id"], g["split"], "he", g["type"], "", tuple(g["gold"])) for g in gold]
    out_dir = OUT / args.split
    results: dict[str, Any] = {}
    for path in sorted(out_dir.glob("*.json")):
        config = json.loads(path.read_text(encoding="utf-8"))["config"]["name"]
        rankings = _load_rankings(path)
        results[config] = score_rankings([q for q in qs if q.id in rankings], rankings)
    order = [c.name for c in configs(["e5-small"], ["e5-small"])]
    results = dict(sorted(results.items(), key=lambda kv: order.index(kv[0]) if kv[0] in order else 99))
    text = report(args.split, results, gold)
    print(text)
    if args.check:
        committed = json.loads((args.check / f"links-{args.split}.json").read_text(encoding="utf-8"))
        fresh = json.loads(json.dumps(_without_timing(results)))
        if _without_timing(committed) != fresh:
            print(f"links-{args.split}.json does not match the recorded rankings")
            return 1
        print(f"links-{args.split}.json matches the recorded rankings")
    if args.out is not None:
        args.out.mkdir(parents=True, exist_ok=True)
        (args.out / f"links-{args.split}.md").write_text(text, encoding="utf-8", newline="\n")
        (args.out / f"links-{args.split}.json").write_text(
            json.dumps(_without_timing(results), indent=1), encoding="utf-8", newline="\n"
        )
    return 0


def _without_timing(x: Any) -> Any:
    if isinstance(x, dict):
        return {k: _without_timing(v) for k, v in x.items() if k != "seconds"}
    return x


NAMES = {
    "ein_mishpat": "Ein mishpat (Rambam, Shulchan Arukh)",
    "mesorat_hashas": "Mesorat hashas (parallels)",
    "mishnah": "The mishnah it quotes",
}


def report(split: str, results: dict[str, Any], gold: Sequence[dict[str, Any]]) -> str:
    counts: dict[str, int] = defaultdict(int)
    for g in gold:
        counts[g["type"]] += 1
    lines = [
        f"# Retrieval from Sefaria's links, {split} split",
        "",
        "The query is a line of Berakhot in Hebrew; the gold is every place in the library Sefaria links",
        "it to. The line itself and Rashi and Tosafot on it are not counted. Recall@k: share of lines",
        "with at least one linked place in the top k. All gold@10: mean share of linked places found.",
        "",
        "Questions: " + ", ".join(f"{NAMES.get(t, t)} {n}" for t, n in sorted(counts.items())) + ".",
        "",
        "| Configuration | Link type | n | Recall@5 | Recall@10 | All gold@10 | MRR@10 |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for name, r in results.items():
        for key in ["all", *sorted(k for k in r if k.startswith("type:"))]:
            m = r[key]
            label = "all" if key == "all" else NAMES.get(key[5:], key[5:])
            lines.append(
                f"| {name} | {label} | {m['n']} | {m['recall@5']:.0%} | {m['recall@10']:.0%} "
                f"| {m['all_gold@10']:.0%} | {m['mrr@10']:.2f} |"
            )
    if not any(c.startswith("hybrid") for c in results):
        lines += [
            "",
            "Only BM25 is recorded so far: the embedder and the reranker need the `ml` extra and their",
            "weights. Run `python -m chavruta.eval_links run --split "
            + split
            + "` where they are installed,",
            "then `score` again.",
        ]
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m chavruta.eval_links")
    sub = parser.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("gold")
    g.add_argument("--csv", nargs="+", required=True, type=Path)
    g.set_defaults(fn=cmd_gold)
    r = sub.add_parser("run")
    r.add_argument("--split", choices=("dev", "holdout"), required=True)
    r.add_argument("--models", nargs="*", default=["e5-small"])
    r.add_argument("--rerank-models", nargs="*", default=["e5-small"])
    r.add_argument("--only", nargs="*", default=[])
    r.set_defaults(fn=cmd_run)
    s = sub.add_parser("score")
    s.add_argument("--split", choices=("dev", "holdout"), required=True)
    s.add_argument("--out", type=Path)
    s.add_argument("--check", type=Path)
    s.set_defaults(fn=cmd_score)
    args = parser.parse_args(argv)
    return int(args.fn(args))


if __name__ == "__main__":
    sys.exit(main())
