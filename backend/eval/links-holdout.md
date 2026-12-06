# Retrieval from Sefaria's links, holdout split

The query is a line of Berakhot in Hebrew; the gold is every place in the library Sefaria links
it to. The line itself and Rashi and Tosafot on it are not counted. Recall@k: share of lines
with at least one linked place in the top k. All gold@10: mean share of linked places found.

Questions: Ein mishpat (Rambam, Shulchan Arukh) 308, Mesorat hashas (parallels) 85, The mishnah it quotes 40.

| Configuration | Link type | n | Recall@5 | Recall@10 | All gold@10 | MRR@10 |
|---|---|---:|---:|---:|---:|---:|
| bm25 | all | 433 | 58% | 67% | 54% | 0.44 |
| bm25 | Ein mishpat (Rambam, Shulchan Arukh) | 308 | 46% | 57% | 41% | 0.32 |
| bm25 | Mesorat hashas (parallels) | 85 | 84% | 87% | 79% | 0.64 |
| bm25 | The mishnah it quotes | 40 | 98% | 100% | 100% | 0.87 |

Only BM25 is recorded so far: the embedder and the reranker need the `ml` extra and their
weights. Run `python -m chavruta.eval_links run --split holdout` where they are installed,
then `score` again.
