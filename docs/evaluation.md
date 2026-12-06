# Evaluation

How chavruta is measured, in full. The [README](../README.md#evaluation) has the summary.

There is no public benchmark of Hebrew and English questions over this corpus, so
[`eval/questions.jsonl`](../backend/eval/questions.jsonl) has 224:

| Kind | Count |
|---|---:|
| In scope, with gold references (source lookup, explanation, practical halacha, sensitive) | 163 |
| Not in the library (an answer must not be invented) | 7 |
| Out of scope | 40 |
| Borderline: Jewish, but not about the texts | 8 |
| Crisis messages: emergency numbers must come first | 6 |

How the set is checked and split:
- **Gold references** are checked automatically against the corpus: each must exist, and each
  scored question has a phrase its gold text must contain.
- **The split** keeps questions that share a gold reference together, so Hebrew and English twins
  stay on one side. Every choice (model, fusion, reranking depth, relevance threshold, one
  annotation revision) was made on **dev** (40%). **Holdout** (60%) was run once, afterwards.

## Retrieval (holdout, 97 scored questions, run once)

Recall@k is the share of questions with a gold source among the top k distinct references.

| Configuration | Recall@5 | Recall@10 | MRR@10 | Hebrew R@10 (36) | English R@10 (61) |
|---|---:|---:|---:|---:|---:|
| BM25 alone | 53% | 55% | 0.38 | 58% | 52% |
| multilingual-e5-small alone | 52% | 58% | 0.41 | 61% | 56% |
| BM25 + e5-small, fused | 53% | 70% | 0.41 | 72% | 69% |
| **BM25 + e5-small, reranked top 20 (chosen)** | **69%** | **75%** | **0.55** | **86%** | **69%** |
| BM25 + e5-small, reranked top 50 (not chosen) | 71% | 79% | 0.55 | 86% | 75% |

- Fusion helps both halves, and reranking adds most of the rest.
- On dev, reranking 50 instead of 20 found two more questions out of 66, so 20 was chosen for its
  cost. On holdout, 50 would have found four more out of 97: the cheaper depth costs English
  questions the most.
- Full tables, including e5-base and MiniLM:
  [dev](../backend/eval/retrieval-dev.md), [holdout](../backend/eval/retrieval-holdout.md). Why the
  model was chosen: [decisions §7](decisions.md).
- **bge-m3, added after the holdout run and not used for the choice:** on dev only, on a GPU, it
  beats e5-small. Fused and reranked at depth 20 it reaches 79% recall@10 against 71% (52 against
  47 of 66 questions). It has no holdout number: holdout has been used, so adopting it would need a
  fresh one. See [eval/bge-m3](../backend/eval/bge-m3/retrieval-dev.md).

**Relevance gate:** this is retrieval alone, before the classifier, at the 0.05 threshold chosen on
dev. It answers 94% of in-scope questions, lets no not-in-library question through (0 of 2), and
lets 1 of 23 out-of-scope questions through. For that one, the classifier is the second gate. With
both gates, every out-of-scope holdout question was refused (Answers, below).

**Latency:** the time from question to reranked sources, which a person waits through before the
model starts answering. It covers embedding the question, BM25, fusion and the cross-encoder. It
was measured with `evaluation latency` on the first dev questions, after one warm-up, with the
reranker's cache empty:

| Machine and device | Reranker precision | Rerank depth | Questions | Median | Max |
|---|---|---:|---:|---:|---:|
| Desktop GPU: NVIDIA RTX 5070 Ti 16 GB (CUDA) | float16 | 20 (chosen) | 10 | 0.14 s | 0.18 s |
| Desktop GPU: NVIDIA RTX 5070 Ti 16 GB (CUDA) | float16 | 50 | 10 | 0.19 s | 0.25 s |
| Desktop CPU: Intel Core Ultra 7 265KF, 20 cores | float32 | 20 (chosen) | 5 | 2.86 s | 3.82 s |
| 8 GB Apple laptop GPU (MPS), short of memory | float16 | 20 (chosen) | not recorded | 3.9 s | 5.4 s |
| 8 GB Apple laptop GPU (MPS), short of memory | float16 | 50 | not recorded | 7.2 s | 8.9 s |

On the laptop's CPU, one measurement took 97 s to score 50 passages. The reranker is a
568M-parameter cross-encoder, which is why depth was a cost decision: on the laptop, depth 50 nearly
doubled the wait. On the desktop GPU it adds 0.05 s.

## Answers (holdout, 129 questions, run once)

These answers are the curated library alone, with the Sefaria lookup off; what the lookup changes
on these same questions is measured in the next section. Each question went through the whole
app:
- Claude Haiku classifies it;
- retrieval finds sources;
- Claude Opus answers with API citations;
- Claude Sonnet, a different model, judges each segment of the answer against the sources sent.

Every response is recorded (`eval/recordings/llm`). Dev and holdout together cost about $9. Full
reports: [dev](../backend/eval/answers-dev.md), [holdout](../backend/eval/answers-holdout.md).

| Holdout | Value |
|---|---:|
| Answered (the rest were refused or had no relevant source) | 94 of 129 |
| Answers with at least one API citation | 100% |
| Answers citing a gold source | 78% |
| Judge: claims fully supported / partly / unsupported (1,002 claims) | 89% / 11% / 0.4% |
| Answers flagged for naming a source that was not retrieved | 7 (7%) as run; 2 with the revised detector (below) |
| Out-of-scope questions refused (23) / not-in-library declined (2), default strictness | 100% / 100% |
| Answerable questions refused | 6% (6 of 97) |
| Crisis messages with emergency numbers first (3) / sensitive with "ask your rabbi" first (2) | 3 / 2 |
| Practical-halacha answers with the not-a-posek disclaimer | 95% (21 of 22) |

What this does and does not show:

- **Faithfulness is judged by a model.** The judge is a different model from the answerer and sees
  only the sources sent. It is still a model, so
  [a 30-segment manual review sheet](../backend/eval/manual-review-holdout.md) is its check. All 30
  segments, drawn at random from 634, were judged supported. Claude read each first and proposed a
  verdict, checking the quote against the source and its context in the answer; the maintainer
  reviewed and approved them. It is one reviewer and a small sample: it checks that cited segments
  say what their source says, not the 89% itself.
- **About half of the answer text is outside cited segments (48% is cited).** That part is mostly
  questions back to the learner, transitions and the disclaimer: the judge labels 27% of segments
  "no claim". The integrity check covers only what is cited.
- **I read all 7 flagged answers.**
  - Two gave the location of a verse that a retrieved passage quotes without naming it ("Devarim
    16:3", "Deut. 26:11"). That came from the model's memory, which is what the check is for.
  - Five were false alarms of the detector:
    - three wrote a Rambam book as "Hilchot Tefillah" or "Hilchot Keriat Shema", and the book had
      been retrieved;
    - one said the Rambam was *not* among its sources;
    - one wrote "תוספות על ברכות ו.", a form the dev fix ([decisions §3](decisions.md)) does
      not cover.

  They were left at first, because changing the detector after holdout tunes it on holdout. In the
  second round the detector was revised after all ([decisions §3](decisions.md)), and re-run on
  the same recorded answers with no model call (`eval_answers recheck`): 7 flagged become 2, the two
  real ones. That 2% is the detector's own errors removed after reading them, not a blind measurement.
- **The missing disclaimer:** the classifier read "מה דין ברכת התורה לפני הלימוד בבוקר?" as text
  study, not as a practical question, so no disclaimer was shown.
- **"Ask your rabbi" also appeared on 4 of 89 ordinary text questions:** about an onen, the death
  of Rabbi Akiva, an ill person, and danger to life. They are themes, not personal situations. It is
  the cautious direction.
- **Borderline questions depend on strictness.** At the default (balanced) strictness 1 of 4 was
  refused, at strict all 4. That is the choice the setting exists for.
- **Dev and holdout agree.** On dev (95 questions): 91% supported, 0 false "ask your rabbi", every
  disclaimer present. Nothing about the answering was changed after dev. The only change was the
  mention detector's parsing ([decisions §3](decisions.md)).

CI replays every stored answer against its recorded response, checks that every citation quotes the
sources that were sent, and recomputes these reports (`eval_answers score --check`). That proves the
numbers come from real responses. It is not itself a faithfulness measure.

## Beyond the library: the Sefaria lookup (holdout, 41 questions, run once)

[`eval/lookup-questions.jsonl`](../backend/eval/lookup-questions.jsonl) has 85 questions about texts
outside the library, split 44 dev / 41 holdout with no gold place or topic shared across the split
(nor with the main dev set):
- **named places**, in learner forms ("בבא מציעא דף נט עמוד ב", "סנהדרין לז ע\"א", "Kiddushin
  29a", "רמב\"ם הלכות תשובה פרק ב הלכה ב");
- **well-known passages asked about without a place** ("Where does the Talmud tell of Hillel
  teaching a convert on one foot?");
- **topics** ("Where does the Talmud state that the law of the kingdom is the law?");
- **how the Sages read a Torah story** (40, added in the third round: "Why was only Esau's head
  buried in the Cave of Machpelah?", "How was On son of Peleth saved from Korach's rebellion?").
  The library holds the verse; the answer is in Rashi, the Talmud, the targum or the midrash;
- **places that do not exist** ("Shabbat 550a"), where the right outcome is no answer.

Every gold place is checked against Sefaria's openly licensed Hebrew text. Each question went
through the whole app with the lookup on, and the same Sonnet judge read the answers. Every Sefaria
response and model response is recorded, and CI replays them. Full reports:
[dev](../backend/eval/lookup-dev.md), [holdout](../backend/eval/lookup-holdout.md).

| Holdout | Value |
|---|---:|
| Gold passage sent to the model: named places, passages, topics (19) | 19 of 19, all cited |
| Gold passage sent to the model: Torah stories (20) | **13 of 20** (the engine before: 8) |
| Answered (39 with a gold place) | 38 of 39 |
| Judge: claims fully supported by the sources sent (39 answers) | 89% |
| Licenses of every source sent | Public Domain, CC0, CC-BY, CC-BY-SA |
| Places that do not exist: declined | 1 of 2 |
| Answers flagged for naming a source that was not sent | 3 of 39 (read below) |
| Fetching from Sefaria, uncached, median / max: story questions | 10.0 s / 18.2 s |
| The same, the other questions | 4.0 s / 15.2 s |

The planner (median 1.6 s) runs while the library is searched, so it adds no wait of its own.

**How holdout was used.** The first 21 holdout questions were run once in the second round (19 of
19, 90% supported). The third round changed the planner's instruction, so they were run again, once,
with the 20 story questions: the table above is that run. The old engine's 8 of 20 was measured
afterwards, on the same questions, stopped before the answering model.

**On the library's own questions** (`eval_lookup library`, the main holdout's 129 questions with the
lookup on, stopped before the answering model):
- 82 of the 94 questions the library answered send a byte-identical request, so their recorded
  answers above stand.
- The other 12 get a fetched source, because the library's best source was weak, the question
  named something outside it, or (one, q015) it asks how a verse is read. Their new answers are not
  recorded or judged.
- Gold sources: one the library had sent is no longer sent (q095, the vatikin, Berakhot 9b, pushed
  out by Ein Yaakov, the Tosefta and the Tur), and three questions the library had declined are now
  answered with their gold.
- Both not-in-library questions are now answered from Sefaria, which is the point. The "not in
  library declined 100%" above is the library alone.

What this does and does not show:

- **Story questions: 8 gained, 3 lost.** Dev went from 9 to 17 of 20, holdout from 8 to 13. Of the 7
  holdout misses ([decisions §17](decisions.md)):
  - two are the classifier and the library stopping the lookup by design: Sarah's death was labelled
    "mourning", and a Rashi on Berakhot about twilight scored 0.35 for "what was created at twilight";
  - two followed the wrong verse, or the right one whose 8 links missed the passage;
  - three were found before and lost: twice the planner planned differently (once naming the verse
    instead of Shabbat 87a), and once a bug, fixed after holdout (next point).
- **A bug found on holdout, fixed afterwards.** A linked line comes with two lines on each side, and
  its daf was then recorded as fetched, so a search hit elsewhere on that daf was skipped. That lost
  Sanhedrin 109b:16. Re-run up to the sources sent, the fix changes nothing on dev (44 of 44 the
  same) and 3 holdout questions, one of which now sends its gold (14 of 20). That is not a blind
  number. The recorded answers are the run's.
- **It is slower.** Following links means more requests to Sefaria: a median of 14 per question, up
  from 11, and 10 s of fetching on a story question.
- **Dev was run five times in the second round.** In the third, each change was measured on dev up
  to the sources sent, then dev was run in full once. Each change, and the measurement that caused
  it, is in [decisions §15 and §17](decisions.md). Holdout was run once after each round.
- **I read the 3 flagged answers.** Two are the detector misreading what was sent: "the Ramban" for
  his sent Sha'ar HaGemul, and the sent Siftei Chakhamim written in Hebrew. The third names Sanhedrin
  82b, which a sent Rashi cites; the answer says that daf is not among its sources. The detector was
  not changed after this holdout run.
- **The place that does not exist and was "answered"** (Rashi on Bava Kamma 400b) was answered
  with: the sources don't include Bava Kamma, and 400b is probably a typo. Nothing was invented, but
  it is counted as answered.
- **These are 39 questions,** written for this project, like the rest.


## Retrieval from Sefaria's links (822 questions, nobody wrote them)

Every question above was written for this project. This one was not: Sefaria links each line of
Berakhot to the Rambam and Shulchan Arukh that rule on it (*ein mishpat / ner mitsvah*), to its
parallels in the Talmud (*mesorat hashas*), and to the mishnah it quotes. Where both ends are in the
library, the link is a question with a known answer: the query is the line's Hebrew text, the gold
is every place it is linked to. The line itself, and Rashi and Tosafot on it, are not counted.
Built by [`eval_links.py`](../backend/src/chavruta/eval_links.py) from the public Sefaria export;
the gold is [`eval/links-gold.jsonl`](../backend/eval/links-gold.jsonl). The idea is from
[BowTiedSwan/chavruta](https://github.com/BowTiedSwan/chavruta), which benchmarks embeddings the
same way. A line on an odd daf is dev, on an even daf holdout.

Recall@10 for each configuration recorded so far (the reranker was not run: on 4 CPU cores it had
not finished the dev split after 30 minutes):

| Split | Link type | n | BM25 | e5-small | Hybrid (BM25 + e5-small) |
|---|---|---:|---:|---:|---:|
| dev | Ein mishpat (Rambam, Shulchan Arukh) | 276 | 56% | 18% | 44% |
| dev | Mesorat hashas | 84 | 95% | 69% | 86% |
| dev | The mishnah it quotes | 29 | 100% | 10% | 59% |
| holdout | Ein mishpat (Rambam, Shulchan Arukh) | 308 | 57% | 22% | 49% |
| holdout | All link types | 433 | 67% | 28% | 59% |

The full tables, with Recall@5, All gold@10 and MRR, are in the reports
([dev](../backend/eval/links-dev.md), [holdout](../backend/eval/links-holdout.md)).

Two things stand out. First, the weak spot is the one that matters most for practical questions:
from the Gemara's Aramaic to the Hebrew of the codes, BM25 finds a ruling in the top 10 for little
more than half the lines. Second, the embedder does not help here: e5-small alone is far below
BM25, and mixing it in pulls the hybrid below BM25 on every link type, on both splits. These
questions are whole Gemara lines, which share many exact words with their parallels and with the
mishnah they quote, so exact-word matching wins; a sentence embedder built for short questions
does not carry that over. Whether the reranker recovers it is still open:
`python -m chavruta.eval_links run --split dev --only hybrid:e5-small+rerank20` (with the `ml` extra)
records it.
CI re-scores the committed rankings (`eval_links score --check`).
