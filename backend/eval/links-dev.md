# Retrieval from Sefaria's links, dev split

The query is a line of Berakhot in Hebrew; the gold is every place in the library Sefaria links
it to. The line itself and Rashi and Tosafot on it are not counted. Recall@k: share of lines
with at least one linked place in the top k. All gold@10: mean share of linked places found.

Questions: Ein mishpat (Rambam, Shulchan Arukh) 276, Mesorat hashas (parallels) 84, The mishnah it quotes 29.

| Configuration | Link type | n | Recall@5 | Recall@10 | All gold@10 | MRR@10 |
|---|---|---:|---:|---:|---:|---:|
| bm25 | all | 389 | 55% | 68% | 55% | 0.41 |
| bm25 | Ein mishpat (Rambam, Shulchan Arukh) | 276 | 42% | 56% | 41% | 0.29 |
| bm25 | Mesorat hashas (parallels) | 84 | 85% | 95% | 86% | 0.68 |
| bm25 | The mishnah it quotes | 29 | 93% | 100% | 100% | 0.81 |

Only BM25 is recorded so far: the embedder and the reranker need the `ml` extra and their
weights. Run `python -m chavruta.eval_links run --split dev` where they are installed,
then `score` again.
