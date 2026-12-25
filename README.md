# chavruta

[![CI](https://github.com/MoyalShoham/chavruta/actions/workflows/ci.yml/badge.svg)](https://github.com/MoyalShoham/chavruta/actions/workflows/ci.yml)

**English** · [עברית](README.he.md)

An AI study partner (חברותא) for classical Jewish texts, Hebrew first. You can:

- ask a question and get an answer built from retrieved sources. Each sentence is tied to the
  passage it cites, uncited text is marked, and every source shows its license;
- ask about a text outside the curated library ("בבא בתרא דף ה עמוד א"), or how the Sages read a
  Torah story ("why was only Esau's head buried in the cave?"): it is looked up on Sefaria for that
  question, under the same license and grounding rules, and marked as such;
- open any daf of the Babylonian Talmud with Rashi and Tosafot beside each line and a map of its
  connections: Berakhot from the library, the other 36 tractates read from Sefaria when you open
  them, in openly licensed versions, and marked as such. Tap a word of the Gemara, Rashi or
  Tosafot to see it in Jastrow's dictionary, or have one line explained in place, from the line
  itself and Rashi and Tosafot on it;
- see the anatomy of a sugya: a machine that runs its opinions on a case you set up, the
  give-and-take step by step with each step's words marked in the daf, and the whole amud in parts.
  Four amudim are drawn by hand; for any other, Claude writes one on request, code checks it
  against the text before it is shown, and it is marked as not a source and as a draft until the
  admin has checked it against the daf. A learner who finds a mistake can report it from the step;
- study in chavruta mode, where the partner asks you questions about a passage;
- go to any daf by typing it as you would write it ("ב״מ כא", "Berakhot 37b"), at a text size that
  suits you;
- follow Daf Yomi in the app or a plan of your own, with spaced-repetition review cards, also from a
  step of an anatomy, and personal notes you can search by word or place.

It is not a posek. Practical questions get a disclaimer; sensitive ones get "ask your rabbi" first,
and a crisis gets emergency numbers before anything else. It is prompted to present a machloket as
a disagreement, and the evaluation checks that. It closes on Shabbat and Yom Tov.

> **Before you install:** it runs on your own machine with Docker, the first build downloads about
> 3 GB of model weights, and a GPU is recommended. See [What you need](#what-you-need).

![The anatomy of Berakhot 37b: the machine sorts bread crumbs by the size of an olive, the opinions of Rav Yosef, Rav Sheshet and Rava change its working, and the give-and-take marks each step in the daf](docs/anatomy.gif)

![The sugya view: Berakhot 2a with Rashi beside each line and the connections map](docs/screenshot.jpg)

![Bava Metzia 59b, the oven of Achnai, read from Sefaria with Rashi and the open English translation](docs/screenshot-daf.jpg)

![Bava Batra 6b, the wall between a roof and a courtyard: the machine tests Rav Nachman's ten tefachim against a line of sight, a thief and a kid goat, and the readout gives the line each result comes from](docs/screenshot-anatomy.jpg)

<p>
  <img src="docs/screenshot-answer.jpg" width="74%" alt="An answer in dark mode, with a cited source opened: its Hebrew and English text, each with its version and license">
  <img src="docs/screenshot-phone.jpg" width="24%" alt="The question screen on a phone, with sample questions and the bottom navigation">
</p>

## What you need

- **Docker** with Docker Compose, about **10 GB of disk**, and about **4 GB of free memory** for the
  API container.
- **About 3 GB of model weights** (an embedder and a 568M-parameter reranker) are downloaded once,
  when the image is built.
- **A GPU is recommended, not required.** On a desktop CPU a question waits about 3 s for its
  sources before the model starts answering; on a desktop GPU, 0.14 s. The Docker image runs on
  the CPU; to use a GPU, run the backend without Docker
  ([self-hosting guide](docs/self-hosting.md#performance)).
- **No API key to try it.** Recorded answers are replayed. An Anthropic API key is needed for live
  answers and for writing a new anatomy.

## Run it

```bash
docker compose up --build
```

1. Open http://localhost:3200. The page is up at once and shows that the library is loading.
2. The first start loads the corpus snapshot and its precomputed vectors from `backend/corpus/`, so
   nothing has to be embedded. The one-time image build downloads about 3 GB of model weights.
3. Read any daf at once, with no account. To ask questions and keep notes, sign in as `learner`, or as
   `admin` for the library dashboard. The passwords are generated on the first run, into
   `secrets/learner_password` and `secrets/admin_password`.

To serve it beyond your own machine, set the Shabbat location, back it up, or run it without
Docker, see the [self-hosting guide](docs/self-hosting.md).

Configuration (see `.env.example`):
- **Answers:** without an API key, recorded answers are replayed, so try the sample questions. For
  live answers, put `ANTHROPIC_API_KEY` in `.env` and set `CHAVRUTA_LLM_MODE=live`.
- **Shabbat screen:** `CHAVRUTA_CLOSING=closed` shows it.
- **Library size:** `CHAVRUTA_CORPUS=demo` loads a smaller library.
- **Sefaria lookup:** on by default, and needs the API key (the planner is a model call).
  `CHAVRUTA_SEFARIA_LOOKUP=false` answers from the library only.
- **Anatomy of a sugya:** Berakhot 37b, Bava Batra 6a and 6b and Bava Metzia 94a open with theirs,
  with no key. "Map this sugya" on any other amud needs the API key and `CHAVRUTA_LLM_MODE=live`; without them
  it says so. Each amud is written once, for about $0.15, and kept in the database for everyone.
- **Reading without an account:** on by default, so a link to a daf opens for whoever gets it, with the
  dictionary. It never reaches the model. `CHAVRUTA_GUEST_READING=false` asks for a sign-in on every screen.
- **Subscriptions, for a public server:** `CHAVRUTA_SIGNUP=true` lets anyone open an account, and
  `CHAVRUTA_BILLING=true` limits accounts without a subscription to reading and a few questions a
  day, with payments through Paddle. See
  [Subscriptions](docs/self-hosting.md#subscriptions).

### On a Mac

**The easy way, with Docker.** Install [Docker Desktop](https://www.docker.com/products/docker-desktop/)
and give it at least 6 GB of memory (Settings → Resources). Then:

```bash
git clone https://github.com/MoyalShoham/chavruta.git
cd chavruta
cp .env.example .env
open -e .env          # put your key in ANTHROPIC_API_KEY, and set CHAVRUTA_LLM_MODE=live
docker compose up --build
```

Open http://localhost:3200 and sign in as `learner` with the password in
`secrets/learner_password`. Docker runs PyTorch on the CPU, so a question waits a few seconds for
its sources.

**Without Docker, on the Mac's own GPU.** On Apple silicon the reranker runs on the GPU (MPS),
which is much faster. With [Homebrew](https://brew.sh):

```bash
brew install uv node@22 postgresql@17 pgvector
brew services start postgresql@17
export PATH="$(brew --prefix postgresql@17)/bin:$(brew --prefix node@22)/bin:$PATH"

createuser chavruta --pwprompt          # choose a database password
createdb chavruta --owner chavruta
psql -d chavruta -c 'CREATE EXTENSION IF NOT EXISTS vector'

git clone https://github.com/MoyalShoham/chavruta.git
cd chavruta
cp .env.example .env
open -e .env
```

In `.env`, set your key and `CHAVRUTA_LLM_MODE=live`, and uncomment the "Without Docker" lines:
`CHAVRUTA_DATABASE_URL` with the database password you chose, and the two sign-in passwords.
The backend reads `.env` itself, so nothing has to be exported. Then, in one terminal:

```bash
cd backend
uv sync --extra ml
uv run python -m chavruta.fetch_models --chosen --reranker   # once: about 3 GB of weights
uv run alembic upgrade head
uv run python -m chavruta.ingest --preset demo --from-file corpus/chunks.jsonl.gz
uv run uvicorn --factory chavruta.app:make --port 8000
```

and in another:

```bash
cd frontend
npm ci
npm run dev           # http://localhost:5173
```

Sign in as `learner` with the `CHAVRUTA_LEARNER_PASSWORD` from `.env`. Use `--preset full` in the
ingest step for the whole library. After the first time, only the two last commands are needed
(`uv run uvicorn ...` and `npm run dev`). `.env` is in `.gitignore`: your key never goes into git.

### Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for how to contribute.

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

There is no public benchmark of Hebrew and English questions over this corpus, so the project has
its own: 224 questions on the library and 85 on texts outside it, each split into **dev** (where
every choice was made) and **holdout** (run once, afterwards). The numbers below are holdout.

| What | Holdout |
|---|---:|
| Retrieval: a gold source in the top 10 (97 questions) | 75% (Hebrew 86%, English 69%) |
| Answers citing a gold source | 78% |
| Claims fully supported by the cited sources, judged by a different model (1,002 claims) | 89% |
| Out-of-scope questions refused (23) | 100% |
| Crisis messages with emergency numbers first (3) | 3 of 3 |
| Sefaria lookup: gold passage sent, named places and topics (19) | 19 of 19 |
| Sefaria lookup: gold passage sent, how the Sages read a Torah story (20) | 13 of 20 |

The judge is a model; a [manual review of 30 cited segments](backend/eval/manual-review-holdout.md),
drawn at random, is its check: all 30 supported. Methods, every table, what each number does and does not show, and
the latency on CPU and GPU: [docs/evaluation.md](docs/evaluation.md).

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
  - SM-2 review cards, hand-written, made from a step of an anatomy in its own words, or suggested
    by Claude from a single passage.
- **The anatomy of a sugya** (`frontend/src/anatomy`, `anatomy.py`):
  - three figures above the daf: a machine whose working is the sugya's criterion; the
    give-and-take in two lanes, where each step marks its exact words in the daf, shows the Rashi
    and Tosafot on it, and, when it is about a case, runs that case in the machine; and the amud in
    parts, each as wide as its share of the text;
  - drawn by hand for Berakhot 37b, Bava Batra 6a and 6b and Bava Metzia 94a, each machine built for its sugya (a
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
  - labelled as not a source, with what the reading is unsure of listed above it, and as a draft
    until the admin checks it against the daf. Learners report mistakes from the step they are in;
    the admin sees all the reports on the library page and corrects the words of a step, and a newer
    prompt never replaces what a person checked or corrected.
- **Shabbat and Yom Tov:** closed from candle lighting to havdalah at the configured location, by
  the API (423), not only on screen. The schedule survives Hebcal outages and restarts.
- **Network allowlist** (`net.py`):
  - an HTTP transport that refuses other hosts on every redirect hop;
  - a process-wide guard on name resolution and on every socket call that reaches an address.

  Model weights are fetched at image build time, and the running app is offline from Hugging Face.
- **Limits:** model calls per account (60 an hour, 300 a day by default); login throttling per
  client and username; reading without an account, per address.
- **Accounts:** every API route needs one unless it is on a short list of reading routes. A forgotten
  password is reset with a one-time link that the admin makes and passes on.

Design choices and what was rejected: [docs/decisions.md](docs/decisions.md).

## Limitations and next steps

- **The anatomy of a sugya is hand-written for four amudim, and written by the model for the
  rest on request.** Berakhot 37b, Bava Batra 6a and 6b and Bava Metzia 94a have a hand-written map and a machine
  that runs the opinions. Any other amud can get a map and a machine specified by Claude and
  checked by code: every quoted phrase and commentary id must exist, and every rule and state of
  the machine must hold together (decisions §19). Neither is
  reviewed by a scholar, and the generated ones are not yet evaluated: each is a draft, and says so,
  until the admin has checked it.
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
- **The reranker wants a GPU.** See the [latency figures](docs/evaluation.md#retrieval-holdout-97-scored-questions-run-once). A question takes about 3 s on a
  20-core desktop CPU and 0.14 s on a desktop GPU. A small CPU-only server should use a smaller
  reranker or a hosted one.
- **Generated secrets** in `./secrets` are readable by any local user of the machine running
  compose. They are meant for a personal deployment.
- **Small groups, no SSO.** Local accounts with server-side sessions. No MFA, and the app sends no
  mail: a forgotten password needs the admin (decisions §28).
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
