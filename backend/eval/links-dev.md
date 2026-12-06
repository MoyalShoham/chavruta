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
| e5-small | all | 389 | 24% | 29% | 20% | 0.18 |
| e5-small | Ein mishpat (Rambam, Shulchan Arukh) | 276 | 15% | 18% | 10% | 0.10 |
| e5-small | Mesorat hashas (parallels) | 84 | 62% | 69% | 57% | 0.50 |
| e5-small | The mishnah it quotes | 29 | 3% | 10% | 10% | 0.02 |
| hybrid:e5-small | all | 389 | 41% | 54% | 42% | 0.29 |
| hybrid:e5-small | Ein mishpat (Rambam, Shulchan Arukh) | 276 | 29% | 44% | 30% | 0.20 |
| hybrid:e5-small | Mesorat hashas (parallels) | 84 | 81% | 86% | 76% | 0.65 |
| hybrid:e5-small | The mishnah it quotes | 29 | 34% | 59% | 59% | 0.17 |
