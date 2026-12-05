# chavruta

[![CI](https://github.com/MoyalShoham/chavruta/actions/workflows/ci.yml/badge.svg)](https://github.com/MoyalShoham/chavruta/actions/workflows/ci.yml)

An AI study partner (חברותא) for classical Jewish texts, Hebrew first. You can:

- ask a question and get an answer built from retrieved sources. Each sentence is tied to the
  passage it cites, uncited text is marked, and every source shows its license;
- ask about a text outside the curated library ("בבא בתרא דף ה עמוד א"), or how the Sages read a
  Torah story ("why was only Esau's head buried in the cave?"): it is looked up on Sefaria for that
  question, under the same license and grounding rules, and marked as such;
- open any daf of the Babylonian Talmud with Rashi and Tosafot beside each line and a map of its
  connections: Berakhot from the library, the other 36 tractates read from Sefaria when you open
  them, in openly licensed versions, and marked as such;
- see the anatomy of a sugya: a machine that runs its opinions on a case you set up, the
  give-and-take step by step with each step's words marked in the daf, and the whole amud in parts.
  Three amudim are drawn by hand; for any other, Claude writes one on request, code checks it
  against the text before it is shown, and it is marked as not a source;
- study in chavruta mode, where the partner asks you questions about a passage;
- follow Daf Yomi in the app or a plan of your own, with spaced-repetition review cards and
  personal notes.

It is not a posek. Practical questions get a disclaimer; sensitive ones get "ask your rabbi" first,
and a crisis gets emergency numbers before anything else. It is prompted to present a machloket as
a disagreement, and the evaluation checks that. It closes on Shabbat and Yom Tov.

![The sugya view: Berakhot 2a with Rashi beside each line and the connections map](docs/screenshot.jpg)

![Bava Metzia 59b, the oven of Achnai, read from Sefaria with Rashi and the open English translation](docs/screenshot-daf.jpg)

![Bava Batra 6b, the wall between a roof and a courtyard: the machine tests Rav Nachman's ten tefachim against a line of sight, a thief and a kid goat, and the readout gives the line each result comes from](docs/screenshot-anatomy.jpg)

<p>
  <img src="docs/screenshot-answer.jpg" width="74%" alt="An answer in dark mode, with a cited source opened: its Hebrew and English text, each with its version and license">
  <img src="docs/screenshot-phone.jpg" width="24%" alt="The question screen on a phone, with sample questions and the bottom navigation">
</p>

## Why it is hard

- **Grounding has to be checkable, not promised.** A model will happily quote "the Mishnah
  Berurah", or "Berakhot 60b", from memory. Here every citation is attached by the API to a passage
  that was actually sent. A detector flags any work or place the answer names that was not
  retrieved.
- **Hebrew and Aramaic retrieval.**
  - Learners remember exact phrases ("משעה שהכהנים נכנסים") and names, which embeddings blur.
  - Hebrew attaches prefixes to words (ו, ה, ב, ל, ...), and the maqaf joins words (את־יום).
  - English questions must reach Aramaic sources.
- **Licensing.** Many of the best translations are CC-BY-NC or copyrighted. The license of every
  version is read from the API, stored with each passage, shown, and enforced.
- **Sensitive questions.** "My father died this morning; must I say Shema?" needs "ask your rabbi"
  before anything else, whatever the model writes. "I don't want to live anymore" needs emergency
  numbers, even if the classifier refuses to look at it.
- **No outbound surprises.** The backend may reach only Sefaria, Hebcal and the Anthropic API. That
  has to hold for libraries the code does not control, so it is enforced at the socket.
- **Going beyond the library without losing any of that.** Looking a text up for one question must
  keep the license rule, the grounding and the guardrails, and must not change a single request for
  the questions the library already answers, or the recorded evaluation would silently stop
  applying.

## How it works

```mermaid
flowchart LR
    Q[Question<br/>Hebrew or English] --> CLS[Scope classifier<br/>Claude Haiku, JSON schema]
    Q --> RET
    CLS -->|in scope| PLAN[Lookup planner<br/>Claude Haiku: refs, phrases,<br/>asks how a verse is read?]
    subgraph RET[Hybrid retrieval]
      BM[BM25<br/>Hebrew-normalised] --> RRF[Reciprocal<br/>rank fusion]
      EMB[multilingual-e5-small<br/>pgvector HNSW] --> RRF
      RRF --> RR[Cross-encoder<br/>reranker, top 20]
    end
    CLS --> DEC{Decide in code:<br/>strictness, relevance,<br/>sensitivity, manipulation}
    RR --> DEC
    PLAN --> LOOK[Sefaria lookup<br/>places not in the library,<br/>a verse's links, search;<br/>open licenses only]
    LOOK -.->|same reranker<br/>and threshold| DEC
    DEC -->|refuse / no source| OUT
    DEC -->|answer| ANS[Claude Opus<br/>search_result blocks,<br/>API citations]
    ANS --> CHK[Checks in code:<br/>unretrieved works and places,<br/>notices in fixed order]
    CHK --> OUT[Answer, citations,<br/>sources with licenses]
    SEF[(Sefaria API)] -.->|open licenses only| ING[Ingest: natural units,<br/>license per version] --> PG[(PostgreSQL<br/>+ pgvector)]
    PG --> RET
    HEB[(Hebcal)] -.-> CLOSE[Shabbat / Yom Tov:<br/>API answers 423]
```

- **Corpus** (`sefaria.py`, `corpus.py`, `ingest.py`):
  - the Torah, Mishnah and Talmud Berakhot with Rashi and Tosafot, the Rambam's laws of Shema,
    prayer and blessings, and Shulchan Arukh Orach Chayim 1–241: 23,507 passages in Hebrew and
    English;
  - chunks follow the text's own units (verse, mishnah, Talmud segment, one comment, halakhah,
    seif);
  - only Public Domain, CC0, CC-BY and CC-BY-SA versions are kept, and a survey of every version
    Sefaria has shows in the dashboard what was skipped and why.
- **Retrieval** (`retrieval.py`, `library.py`):
  - BM25 over tokens with niqqud and cantillation stripped, the maqaf as a word break, and
    prefix-stripped variants;
  - multilingual-e5-small embeddings in pgvector;
  - reciprocal rank fusion, then a cross-encoder reranker over the top 20. The model and the depth
    were chosen on dev.
- **Answering** (`answer.py`, `scope.py`, `mentions.py`):
  - The scope filter (strict, balanced, lenient) combines a Haiku classifier with the best source's
    relevance. Nothing out of scope, manipulative, unclassifiable or without a relevant source
    reaches the answering model.
  - Claude Opus answers from `search_result` blocks with citations enabled. Sources are content,
    never instructions.
  - Code adds the notices: emergency numbers and "ask your rabbi first" above the answer, the
    not-a-posek disclaimer below it. It also flags any named work or place that was not retrieved.
  - Follow-ups are classified and searched together with the question before them.
- **Beyond the library** (`lookup.py`):
  - Claude Haiku plans a lookup while the library is searched: the Sefaria references the question
    names, phrases likely to appear in the passage, and whether it asks how the tradition reads a
    verse or a story. It never answers.
  - Sefaria resolves each reference. A place the library holds, under any name or as a range, is not
    fetched, so a question the library answers is untouched. Other places are fetched with their
    context (a daf with Rashi and Tosafot, a chapter cut around the verse); phrases go to Sefaria's
    search.
  - The library holds the Torah without its commentaries, so for a question on how a verse or a
    story is read, the verse's links on Sefaria are followed: Rashi on it, the Talmud and the
    midrash that expound it, Targum Jonathan, each with two lines on either side. Anthologies and
    modern guides are not.
  - Only openly licensed versions; the text of any other is never stored. Fetched passages go
    through the same reranker and relevance threshold, and are marked "From Sefaria".
  - It runs only when the library's best source is weak, the question names something outside the
    library, or it asks how a verse the library holds is read: any other question the library
    answers well is never touched.
  - Bounded (240 passages, 20 seconds) and safe to fail. Refused, borderline and sensitive
    questions are never looked up.
- **Study** (`hebcal.py`, `srs.py`, `services.py`):
  - the sugya view with commentaries aligned to each segment, notes, and a connections map from
    Sefaria's links;
  - any daf of the Shas (`shas.py`): the 37 tractates and their 5,349 amudim are listed in
    `shas.json`, built once from Sefaria's shape of the Bavli. A daf the library does not hold is
    read from Sefaria when it is opened, with Rashi and Tosafot, in openly licensed versions chosen
    as for a lookup; the versions passed over are shown with their license. It is cached, and not
    added to the library: never searched, ranked or measured;
  - chavruta mode anchored on a passage, of the library or of a daf read from Sefaria;
  - Daf Yomi from Sefaria's calendar, opened in the app, and work plans that carry missed days
    forward;
  - SM-2 review cards, hand-written or suggested by Claude from a single passage.
- **The anatomy of a sugya** (`frontend/src/anatomy`, `anatomy.py`):
  - three figures above the daf: a machine whose working is the sugya's criterion; the
    give-and-take in two lanes, where each step marks its exact words in the daf, shows the Rashi
    and Tosafot on it, and, when it is about a case, runs that case in the machine; and the amud in
    parts, each as wide as its share of the text;
  - drawn by hand for Berakhot 37b and Bava Batra 6a and 6b, each machine built for its sugya (a
    sieve with an olive-sized hole, a wall with the neighbour's lean-to, a roof wall tested by a
    line of sight, a thief and a kid). A test checks each against the amud as Sefaria serves it;
  - for any other amud of the Bavli, Claude Opus writes one on request from the numbered lines,
    with Rashi and Tosafot by id, as JSON in a fixed schema: the parts, the steps, and the machine
    as a specification (the facts of the case, and per opinion a station from a fixed set and an
    ordered table of rules). It writes no markup and no code; the app draws it from its own
    isometric kit;
  - code checks it before anything is shown: every quoted phrase is in its line character for
    character, every commentary id exists, the parts cover the amud, every rule names real inputs,
    and every state of the machine reaches a bin. A failed check gets one more request with the
    problems listed, then an error. An amud is written once and kept for everyone (one measured at
    $0.13 before the machine was added), and counts against the account's limit of model calls;
  - labelled as not a source, with what the reading is unsure of listed above it.
- **Shabbat and Yom Tov:** closed from candle lighting to havdalah at the configured location, by
  the API (423), not only on screen. The schedule survives Hebcal outages and restarts.
- **Network allowlist** (`net.py`):
  - an HTTP transport that refuses other hosts on every redirect hop;
  - a process-wide guard on name resolution and on every socket call that reaches an address.

  Model weights are fetched at image build time, and the running app is offline from Hugging Face.
- **Limits:** model calls per account (60 an hour, 300 a day by default); login throttling per
  client and username.

Design choices and what was rejected: [docs/decisions.md](docs/decisions.md).

## Run it

```bash
docker compose up --build
```

1. Open http://localhost:3200. The page is up at once and shows that the library is loading.
2. The first start loads the corpus snapshot and its precomputed vectors from `backend/corpus/`, so
   nothing has to be embedded. The one-time image build downloads about 3 GB of model weights.
3. Sign in as `learner`, or as `admin` for the library dashboard. The passwords are generated on the
   first run, into `secrets/learner_password` and `secrets/admin_password`.

To serve it beyond your own machine, set the Shabbat location, back it up, or run it without
Docker, see the [self-hosting guide](docs/self-hosting.md).

Configuration (see `.env.example`):
- **Answers:** without an API key, recorded answers are replayed, so try the sample questions. For
  live answers, put `ANTHROPIC_API_KEY` in `.env` and set `CHAVRUTA_LLM_MODE=live`.
- **Shabbat screen:** `CHAVRUTA_CLOSING=closed` shows it.
- **Library size:** `CHAVRUTA_CORPUS=demo` loads a smaller library.
- **Sefaria lookup:** on by default, and needs the API key (the planner is a model call).
  `CHAVRUTA_SEFARIA_LOOKUP=false` answers from the library only.
- **Anatomy of a sugya:** Berakhot 37b and Bava Batra 6a and 6b open with theirs, with no key.
  "Make an anatomy" on any other amud needs the API key and `CHAVRUTA_LLM_MODE=live`; without them
  it says so. Each amud is written once, for about $0.15, and kept in the database for everyone.

Development (see [CONTRIBUTING.md](CONTRIBUTING.md) for how to contribute):

```bash
cd backend
uv sync --extra ml
uv run pytest                                  # PostgreSQL + pgvector via Testcontainers (Docker)
uv run ruff check src tests alembic && uv run mypy
cd ../frontend && npm ci && npm test && npm run typecheck && npm run lint
cd .. && scripts/smoke.sh                      # the whole stack through nginx, as CI runs it
```

A hand-written anatomy goes in `frontend/src/anatomy/` (one module per amud, registered in
`index.ts`). Add its amud to the test fixture, so the test checks it against the text as Sefaria
serves it:

```bash
cd backend && uv run python ../scripts/anatomy-fixture.py "Bava Batra 7a"
```

## Evaluation

There is no public benchmark of Hebrew and English questions over this corpus, so
[`eval/questions.jsonl`](backend/eval/questions.jsonl) has 224:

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

### Retrieval (holdout, 97 scored questions, run once)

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
  [dev](backend/eval/retrieval-dev.md), [holdout](backend/eval/retrieval-holdout.md). Why the
  model was chosen: [decisions §7](docs/decisions.md).
- **bge-m3, added after the holdout run and not used for the choice:** on dev only, on a GPU, it
  beats e5-small. Fused and reranked at depth 20 it reaches 79% recall@10 against 71% (52 against
  47 of 66 questions). It has no holdout number: holdout has been used, so adopting it would need a
  fresh one. See [eval/bge-m3](backend/eval/bge-m3/retrieval-dev.md).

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

### Answers (holdout, 129 questions, run once)

These answers are the curated library alone, with the Sefaria lookup off; what the lookup changes
on these same questions is measured in the next section. Each question went through the whole
app:
- Claude Haiku classifies it;
- retrieval finds sources;
- Claude Opus answers with API citations;
- Claude Sonnet, a different model, judges each segment of the answer against the sources sent.

Every response is recorded (`eval/recordings/llm`). Dev and holdout together cost about $9. Full
reports: [dev](backend/eval/answers-dev.md), [holdout](backend/eval/answers-holdout.md).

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
  [a 30-segment manual review sheet](backend/eval/manual-review-holdout.md) is its check. That
  review has not been filled in yet; until it is, the 89% is the judge's number alone.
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
    - one wrote "תוספות על ברכות ו.", a form the dev fix ([decisions §3](docs/decisions.md)) does
      not cover.

  They were left at first, because changing the detector after holdout tunes it on holdout. In the
  second round the detector was revised after all ([decisions §3](docs/decisions.md)), and re-run on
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
  mention detector's parsing ([decisions §3](docs/decisions.md)).

CI replays every stored answer against its recorded response, checks that every citation quotes the
sources that were sent, and recomputes these reports (`eval_answers score --check`). That proves the
numbers come from real responses. It is not itself a faithfulness measure.

### Beyond the library: the Sefaria lookup (holdout, 41 questions, run once)

[`eval/lookup-questions.jsonl`](backend/eval/lookup-questions.jsonl) has 85 questions about texts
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
[dev](backend/eval/lookup-dev.md), [holdout](backend/eval/lookup-holdout.md).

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
  holdout misses ([decisions §17](docs/decisions.md)):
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
  it, is in [decisions §15 and §17](docs/decisions.md). Holdout was run once after each round.
- **I read the 3 flagged answers.** Two are the detector misreading what was sent: "the Ramban" for
  his sent Sha'ar HaGemul, and the sent Siftei Chakhamim written in Hebrew. The third names Sanhedrin
  82b, which a sent Rashi cites; the answer says that daf is not among its sources. The detector was
  not changed after this holdout run.
- **The place that does not exist and was "answered"** (Rashi on Bava Kamma 400b) was answered
  with: the sources don't include Bava Kamma, and 400b is probably a typo. Nothing was invented, but
  it is counted as answered.
- **These are 39 questions,** written for this project, like the rest.

## Limitations and next steps

- **The anatomy of a sugya is hand-written for three amudim, and written by the model for the
  rest on request.** Berakhot 37b and Bava Batra 6a and 6b have a hand-written map and a machine
  that runs the opinions. Any other amud can get a map and a machine specified by Claude and
  checked by code: every quoted phrase and commentary id must exist, and every rule and state of
  the machine must hold together (decisions §19). Neither is
  reviewed by a scholar, the generated ones are not yet evaluated, and the page says so.
- **A small library, and a lookup for the rest.** The curated, measured library is Torah, Berakhot,
  and the laws of prayer and blessings. Anything else is looked up on Sefaria per question, which
  is measured on 85 questions, not on the scale of the library's 224.
- **The rest of the Shas can be read, not asked about as well as Berakhot.** Any daf opens from
  Sefaria, and chavruta mode works on it, but a question in the ask screen searches the library
  first, and a daf outside it reaches the answer only through the lookup. Where Sefaria has no
  openly licensed English for a daf (Arakhin 14a, for one), it is shown in Hebrew and Aramaic with
  Rashi and Tosafot only. A daf is read on first opening, in a few seconds.
- **The lookup is a second, less tested path.** Its ranking differs from the library's (no vowel
  points, the planner's phrases added), it depends on a model planning references, and its cache
  of Sefaria responses grows without bound and is never re-read for license changes. It sends the
  planned references and phrases, which come from the question, to Sefaria.
- **Story questions miss about a third of the time on holdout** (13 of 20). The classifier labels a
  story with a death in it "mourning", and a sensitive question is not answered from texts no one
  measured, by design. Changing that is a safety decision, left open. A strong library source stops
  the lookup even when it is the wrong one, and the planner sometimes names the wrong verse.
- **The best translations are excluded by license.** The English Talmud is the 1921 Cohen
  translation, not the CC-BY-NC William Davidson edition, and the Shulchan Arukh has no English
  here at all.
- **Spelling variation is not normalised.** The Shulchan Arukh edition writes without vowel
  letters (מטל for מוטל, מתר for מותר), so an exact keyword in the common spelling misses it.
  Embeddings partly cover for that.
- **The questions were written for this project.** Gold references are checked automatically to
  exist and to contain a phrase of the question, but independent annotators did not write them,
  and other good answers exist.
- **The mention detector is a heuristic.** It catches named works and located references in
  English and Hebrew. It misses a source alluded to without a name or a location, and, since the
  second round, a Gemara named within a few lines of its own Tosafot or Rashi when only the
  commentary was sent.
- **The reranker wants a GPU.** See the latency figures above. A question takes about 3 s on a
  20-core desktop CPU and 0.14 s on a desktop GPU. A small CPU-only server should use a smaller
  reranker or a hosted one.
- **Generated secrets** in `./secrets` are readable by any local user of the machine running
  compose. They are meant for a personal deployment.
- **Single household, no SSO.** Two local accounts, server-side sessions, no MFA or per-user
  administration.
- **Next:**
  - more works with open translations, chosen by what learners look up most;
  - a second annotator for the question set;
  - bge-m3, which is better on dev (above), chosen properly with a new holdout set;
  - the Talmud's own structure (mishnah → gemara → commentaries) as a retrieval signal;
  - Rashi on the Torah and the midrash in the measured library, instead of links per question;
  - fewer, parallel requests to Sefaria for a story question (10 s of fetching now).

## License

The code is under the [MIT License](LICENSE). The texts are not part of it: each comes from
Sefaria under its own license, which the app shows next to it, and only openly licensed versions
(Public Domain, CC0, CC-BY, CC-BY-SA) are stored or sent to the model. That includes the Sefaria
responses recorded under `backend/eval/recordings/` and the test fixtures, where every version
carries its license; versions under other licenses appear there by name only, without their text.
