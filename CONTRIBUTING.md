# Contributing to chavruta

Thank you for helping. Bug reports, corrections to how a text is shown or read, new hand-written
anatomies, translations of the interface, and code are all welcome. You can write in Hebrew or in
English.

## Before you start

- **Found a bug or have an idea?** Open an issue with the
  [bug report or feature request template](https://github.com/MoyalShoham/chavruta/issues/new/choose).
  For anything larger than a small fix, please open an issue first, so we can agree on the
  approach before you spend time on it.
- **Found a security problem?** Do not open a public issue. See [SECURITY.md](SECURITY.md).
- **A mistake in a text, a citation or a reading of a sugya?** Open a bug report and quote the
  reference (for example `Berakhot 2a:3`), what the app shows, and what it should show, with a
  source if you can.

Read [`docs/decisions.md`](docs/decisions.md) before changing how answers, retrieval or the
guardrails work. Most of what looks like an odd choice there was made on purpose, and the reason
is written down.

## Setting up

You need Python 3.12 with [uv](https://docs.astral.sh/uv/), Node.js 22, and Docker (the backend
tests start PostgreSQL with pgvector in a container). You do **not** need an Anthropic API key:
tests and the evaluation replay recorded model responses.

```bash
git clone https://github.com/MoyalShoham/chavruta.git
cd chavruta

cd backend && uv sync          # add --extra ml to run the real embedder and reranker
cd ../frontend && npm ci
```

To run the whole app, see [docs/self-hosting.md](docs/self-hosting.md). For frontend work,
`npm run dev` in `frontend/` proxies `/api` to a backend on `localhost:8000`.

## Checks

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs all of these on every pull
request. Run them before you push:

```bash
# backend
cd backend
uv run ruff check src tests alembic
uv run ruff format --check src tests alembic
uv run mypy                    # strict
uv run pytest                  # tests marked `db` need Docker

# frontend
cd ../frontend
npm run format:check && npm run lint && npm run typecheck && npm test && npm run build

# the whole stack through nginx, with the demo library
cd .. && scripts/smoke.sh
```

`uv run ruff format src tests alembic` and `npm run format` fix formatting.

## Rules the code keeps

These are enforced by tests or by CI. A change that breaks one needs a good reason, written in the
pull request and in `docs/decisions.md`.

- **Only openly licensed texts.** Only Public Domain, CC0, CC-BY and CC-BY-SA versions are stored,
  sent to the model, or committed (recordings and fixtures included). A version under another
  license may appear by name only, never with its text.
- **Every citation is a passage that was actually sent.** Citations come from the API's citation
  blocks, not from the model's prose. Do not add a path that shows a source the model was not
  given.
- **Guardrails are code, not prompts.** Emergency numbers, "ask your rabbi" and the not-a-posek
  disclaimer are added by code in a fixed order. Keep it that way.
- **The network allowlist.** The backend may reach only Sefaria, Hebcal and the Anthropic API
  ([`net.py`](backend/src/chavruta/net.py)). Adding a host is a design decision; open an issue
  first.
- **Closed on Shabbat and Yom Tov,** by the API. There is no setting to keep it open, on purpose.
- **Secrets fail closed.** No default passwords, no committed `.env` or `secrets/`.

## Changes that affect the recorded evaluation

Model responses are recorded under `backend/eval/recordings/llm`, keyed by a hash of the **whole
request**: model, system prompt, messages and every source sent
([decisions §10](docs/decisions.md)). So:

- **Changing a prompt, a model name, the sources sent, or their order** changes the key. The old
  recordings stop matching, and CI's evaluation step fails. Such a change needs new recordings,
  made with an API key (`CHAVRUTA_LLM_MODE=record`), and re-scored reports in the same pull
  request. If you do not have a key, say so in the pull request, and a maintainer can record them.
- **Changing the mention detector** means re-running `eval_answers recheck` and
  `eval_lookup recheck` and committing the result; CI fails if the committed flags differ.
- **Holdout is used once.** Make choices on the dev split. Do not tune anything on holdout.

If your change does not touch answering, retrieval or the lookup, none of this applies.

## A good first contribution: the anatomy of a new amud

The anatomy of a sugya is the app's map of an amud: the amud in parts, and the give-and-take of its
central sugya step by step, each step pointing at its exact words in the daf. Three amudim have one
written by hand (Berakhot 37b, Bava Batra 6a and 6b); every other amud can only get one written by
the model. A hand-written one for a new amud is the best first contribution: it needs knowledge of
the sugya more than knowledge of the code, it is one file, and a test tells you whether every quote
is right. Issues labelled
[`good first issue`](https://github.com/MoyalShoham/chavruta/labels/good%20first%20issue) suggest
amudim, but any amud you know well is welcome.

**Start without the machine.** The machine (`figure`) is optional, and the app shows the map and
the steps without it. Write the steps and parts first; a machine can come in a later pull request.

1. **Get the text the test checks against.** From `backend/`:
   ```bash
   uv run python ../scripts/anatomy-fixture.py "Shabbat 21b"
   ```
   It adds the amud's Hebrew lines, numbered as the app numbers them, and the refs of Rashi and
   Tosafot on each line to `frontend/src/test/anatomy-daf.json`. It needs to reach Sefaria. If you
   cannot run it, say so in the pull request and a maintainer will.
2. **Copy the model.** Use [`frontend/src/anatomy/berakhot37b.ts`](frontend/src/anatomy/berakhot37b.ts)
   as the model, and [`types.ts`](frontend/src/anatomy/types.ts) for what each field means. Create
   `frontend/src/anatomy/shabbat21b.ts` exporting an `Anatomy` with:
   - `ref` exactly as the app names the amud (`"Shabbat 21b"`), a `title` and a `lede` of a line or
     two in plain Hebrew;
   - `steps`: one per move of the sugya (a statement, a proof, a challenge, an answer, the
     conclusion). Each has its `line`, a `lane` (`a` the claim and what defends it, `b` the
     challenges, `c` the conclusion), and `mark`, **the exact words of that line**, character for
     character as in the fixture, which the daf highlights. `rashi` and `tosafot` list the
     commentaries on the step by the end of their refs (`"6:7"` for `Rashi on Shabbat 21b:6:7`);
   - `parts`: the whole amud, first line to last, in order, and `focus`, the index of the part
     the steps are in.
3. **Register it** in [`frontend/src/anatomy/index.ts`](frontend/src/anatomy/index.ts), in `ALL`.
4. **Run the tests** in `frontend/`: `npm test -- anatomy`. They check every `mark` against its
   line, every commentary ref, and that the parts cover the amud. Then
   `npm run lint && npm run typecheck && npm run format:check`.
5. **Look at it** with `npm run dev` (see [Setting up](#setting-up)), on the amud's page.
6. **In the pull request,** say what you followed for the reading (Rashi, Tosafot, a shiur, a
   commentary), and anything you were unsure of. Points you are unsure of can go in `caveats`,
   which the page shows above the anatomy.

Write the glosses in plain Hebrew, as you would explain the step to a chavruta. Do not copy text
from a copyrighted translation or commentary.

## Pull requests

- Branch from `main`, and keep each pull request to one change.
- Write commit messages that say what changed and why; the history uses prefixes such as `docs:`,
  `fix:` and `feat:`.
- Add or update tests for what you changed.
- Fill in the pull request template, including how you tested it.
- By contributing, you agree that your code is released under the [MIT License](LICENSE).
  Texts you add must be under one of the open licenses above.

## Code of conduct

Be kind and assume good faith. This is a project about learning together; disagree the way a good
chavruta does, about the text and not about the person. Maintainers may remove comments or block
people who do not.
