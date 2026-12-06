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
| e5-small | all | 433 | 24% | 28% | 18% | 0.20 |
| e5-small | Ein mishpat (Rambam, Shulchan Arukh) | 308 | 17% | 22% | 11% | 0.14 |
| e5-small | Mesorat hashas (parallels) | 85 | 54% | 55% | 46% | 0.50 |
| e5-small | The mishnah it quotes | 40 | 10% | 12% | 12% | 0.03 |
| hybrid:e5-small | all | 433 | 44% | 59% | 46% | 0.32 |
| hybrid:e5-small | Ein mishpat (Rambam, Shulchan Arukh) | 308 | 35% | 49% | 33% | 0.26 |
| hybrid:e5-small | Mesorat hashas (parallels) | 85 | 71% | 82% | 72% | 0.58 |
| hybrid:e5-small | The mishnah it quotes | 40 | 55% | 82% | 82% | 0.30 |
