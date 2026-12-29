# Design decisions

## 1. Citations come from the API, not from the model's prose

**Chosen:**
- Retrieved passages are sent as `search_result` content blocks with citations enabled.
- The API returns each sentence with the source block it cites, and the cited text is that block,
  verbatim.
- One search result is one reference (a verse, a Talmud segment, a seif). Its content blocks are
  the Hebrew text and its translation, so a citation also says which language was cited.
- Text the model writes without a citation is shown with a dotted underline and counted in the
  evaluation ("share of answer text in cited segments").

**Rejected:**
- Asking the model to write `[1]` markers, which can point anywhere and quote loosely.
- Structured JSON output with a citations field. It cannot be combined with API citations, and it
  relies on the model to report its own sources honestly.
- Plain-text `document` blocks with character offsets. They allow partial-sentence citations of a
  verse, where the unit of meaning is the verse itself.

**Why:** a citation the API attaches cannot name a passage that was not sent, and its quote cannot
be paraphrased.

That is a property of the API, so the evaluation's re-check of it is an *integrity* check. It
proves the reported numbers come from real recorded responses, not that a claim is faithful to
its source. Faithfulness is measured separately, by a judge that is a different model from the
answerer, and by a manual sample (decision 14).

## 2. Guardrails live in code, around the model

**Chosen:**
- The scope decision is made before the answering model runs. Out of scope, manipulation,
  unclassifiable and "no relevant source" never reach it.
- The safety notice, "ask your rabbi first" and the not-a-posek disclaimer are added by code, in a
  fixed order: safety, then "ask your rabbi", then the answer, then the disclaimers.
- After the answer, a detector flags any work or place the model names that was not retrieved
  (decision 3).

**Rejected:** putting these rules only in the system prompt. The prompt states them too, but a model
that forgets one sentence must not be able to drop a safety notice.

**What remains prompt-only:** presenting a machloket as a machloket. The evaluation measures it:
for the questions whose sources record a dispute, it checks that the answer names every side.

## 3. Never cite what was not retrieved: enforced twice

**Chosen:**
1. Citations are attached by the API (decision 1).
2. `mentions.py` finds the sources an answer names and checks two levels:
   - **the work:** a work no retrieved source belongs to ("the Zohar", "Rambam, Laws of Shabbat");
   - **the place:** a location in a retrieved work that was not itself retrieved. For example,
     "Berakhot 60b" when only 2a was retrieved, "Orach Chayim 300:1" beyond the library's 1–241, or
     "דברים ו, ט".
   Either is flagged in the answer and counted in the evaluation. A verse that a retrieved
   passage itself quotes is allowed.

**Why:** the API's citations prove that what is cited was retrieved. They do not stop the model from
also writing "as the Mishnah Berurah says" from memory, or inventing a page in the right tractate.

Hebrew locations are parsed as strict Hebrew numerals: hundreds, then at most one tens letter and
one units letter, with טו and טז for 15 and 16. "בשבת זו." is therefore not a daf reference, and
"דברים רבים" is not a verse.

It remains a heuristic. It misses a source alluded to without a name or a location, which is why
the README calls it a check, not a guarantee.

**Changed on dev, after the first recorded answers (before holdout):** the detector flagged 7 of 65
dev answers. I read every one, and none named a source that had not been retrieved. Two parsing
bugs explained five of them:
- **A commentary named with its daf.** "Tosafot (Berakhot 18a)" and "רש"י (ברכות טז.)" were read as
  the Gemara on that daf. A daf named right after Rashi or Tosafot now means their comment on it.
- **The Rambam's chapter and halakha.** "ברכות ח:יד" (Hilchot Berakhot 8:14) was read as Berakhot
  daf 8b. A daf reference now ends at its colon or period.

The other two are left as known false alarms, because fixing them would need meaning, not parsing:
"התוספות" meaning "the additions", and an answer saying that Psalms 23 is *not* among its sources.
This changed no prompt and no request: dev was replayed from the same recordings (0 API calls), and
only the flags changed. With it, dev went from 11% to 3%.

**Changed in the second round, after holdout:** reading every flag on both splits (14 recorded
answers flagged) showed 10 false alarms of four kinds, and an answer outside the evaluation (why
only Esau's head was buried in Machpelah) showed one more of the first kind:
- **Any commentary named on its place.** "Kli Yakar (on Leviticus 19:18)", "מראית העין על עבודה זרה
  ד:", "Rashi ... in his commentary on Rosh Hashanah 29a", and a list of dafs under "Tosafot on
  Berakhot". A place is covered when a commentary on it was sent and the answer writes "on" / "על"
  right before the place, or names that commentator within the few lines before it. The cost: a
  Gemara named within those lines of its sent Tosafot is not flagged.
- **The Rambam's books by any of their names.** "Hilchot De'ot" and "Hilchot Evel" are Sefaria's
  "Human Dispositions" and "Mourning". `build_names.py` takes every book's alternate titles from
  Sefaria (88 books, 325 names, committed as `mishneh_torah.json`), Hebrew ones ("רמב"ם הלכות דעות ו,
  ח") are parsed too, and a book named without a chapter is covered by any sent chapter of it.
- **Saying a source is missing.** "The sources don't include the Rambam", "המקורות אינם כוללים את
  תהלים פרק כג", "if you share the Rambam's text": the sentence says, before the name, that it was
  not sent or asks for it.
- **"התוספות האלה"**, the plural noun, followed by a demonstrative.

The dev note above had left the last two as needing meaning; a narrow pattern covers the forms
seen. `eval_answers recheck` / `eval_lookup recheck` re-run the detector on the recorded answers,
against the sources each recorded request sent, with no model call. The four that stay flagged are
real: verses and a tractate named from memory ("Deut. 26:11", "Devarim 16:3", "תהלים קמה", "מסכת
יבמות"). Main holdout went from 7 flagged to 2, lookup holdout from 3 to 0. This was tuned on what
holdout showed, so it is reported as the detector's errors removed, not as a blind result.

**Changed in the third round, on the new dev answers (before their holdout run):** 2 of the 44 dev
lookup answers were flagged, and both were the detector misreading:
- **"מונה דברים שֶׁאָדָם אוֹכֵל"** ("lists things that a person eats") was read as Deuteronomy 300:
  the vowel point after ש looked like the end of a word. A numeral now also ends only where its
  word does, vowel points and cantillation included.
- **A daf with its amud written out.** A sent Maharal cites "(שבת נ"ד, ב')", and the answer named
  Shabbat 54b. "נ"ד, ב'", "נד ע"ב" and a commentator's parenthetical "(ברכות כח א)" are now places.

Reading those forms raised two new flags on recorded holdout answers, both false: Rashi, sent, points
to "(ברכות כח א)", which the answer reports; and "the difficulty from Bava Kamma 17a", with the sent
Tosafot on that daf named in the next sentence. A sent commentator is now looked for a short way
after the place as well as before it. Re-run over every recorded answer, the committed flags are
unchanged (main dev 1, main holdout 2, lookup holdout 0), and the new dev answers go from 2 to 0.

## 4. Only openly licensed texts, decided per version from the API

**Chosen:**
- The license of every text version comes from the Sefaria API and is stored on every chunk; the
  dashboard and every source show it.
- Kept: Public Domain, CC0, CC-BY, CC-BY-SA. Everything else, including CC-BY-NC and "Copyright",
  is skipped and recorded with the reason.
- A survey of all versions of each work records what was left out and why.
- Ingesting the shipped snapshot re-checks every chunk's license instead of trusting the file.
- A script check skips versions whose text is not in the script their language tag claims. Sefaria
  has served Russian text as an English "community translation".

**Rejected:** using the best-known translations regardless of license, such as the William Davidson
Talmud (CC-BY-NC). Its English is better than the 1921 Cohen translation used here, and losing it is
the main cost of the policy.

## 5. Natural units, both languages per reference

**Chosen:** chunks follow the text's own units: a verse, a mishnah, a Talmud segment, one
comment of Rashi or Tosafot, a halakhah, a seif. Retrieval returns distinct references, and the
answering model gets the Hebrew and the translation of each together.

**Rejected:** fixed-size windows. They cut a sugya mid-argument and make citations point at
half-sentences.

## 6. Hybrid retrieval with Hebrew-aware keywords

**Chosen:**
- BM25 over normalised tokens:
  - niqqud and cantillation are stripped;
  - the maqaf is a word break, so "את־יום" is two words, while geresh and gershayim join their word
    ("ר\"ע");
  - each word also yields a variant without a one-letter prefix (ו, ה, ב, כ, ל, מ, ש).
- Multilingual embeddings, fused with BM25 by reciprocal rank fusion (k = 60, top 50 from each).
- A cross-encoder reranker (`BAAI/bge-reranker-v2-m3`) over the fused candidates.

The reranker cannot be switched off. The relevance threshold that decides "no relevant source" is
defined on its probabilities, and a fused rank score has no such meaning.

**Why:** learners remember exact phrases and names ("משעה שהכהנים נכנסים", "רבן גמליאל"), and
embeddings blur them. Embeddings carry English questions to Hebrew and Aramaic sources.

Verifying the question set against the corpus found the maqaf bug: "את־יום" had been one token.

## 7. Embedding model: chosen on dev

**Compared on dev** (66 scored questions; full table in
[eval/retrieval-dev.md](../backend/eval/retrieval-dev.md)):

| Configuration | Recall@10 | MRR@10 |
|---|---:|---:|
| BM25 alone | 55% | 0.44 |
| multilingual-e5-small alone | 58% | 0.39 |
| BM25 + e5-small (RRF) | 67% | 0.47 |
| BM25 + multilingual-e5-base | 68% | 0.47 |
| BM25 + paraphrase-multilingual-MiniLM | 59% | 0.42 |
| BM25 + e5-small, reranked top 50 | 74% | 0.57 |
| BM25 + e5-small, reranked top 20 | 71% | 0.56 |
| bge-m3 alone (added after the holdout run; not used for the choice) | 73% | 0.50 |
| BM25 + bge-m3 (added after the holdout run; not used for the choice) | 73% | 0.52 |
| BM25 + bge-m3, reranked top 20 (added after the holdout run; not used for the choice) | 79% | 0.60 |

**Chosen:**
- **e5-small, fused with BM25.** e5-base is within noise on dev (one question out of 66) at four
  times the embedding cost (27 against 105 passages a second here) and twice the vector size.
  MiniLM is clearly worse on Hebrew (29% against 54% for its semantic side alone).
- **Reranking the top 20.** Depth 50 finds two more questions out of 66 at 2.5 times the reranker
  compute, and the reranker is what decides whether the app is usable on a CPU-only Docker host.

**bge-m3, measured afterwards:** it could not finish embedding the corpus on the 8 GB development
machine alongside the reranker and Docker, so it was not in the comparison when the choice was made
and holdout was run. It was measured later on a desktop GPU (RTX 5070 Ti: 23,507 passages in 98 s),
on dev only ([eval/bge-m3/retrieval-dev.md](../backend/eval/bge-m3/retrieval-dev.md)). On dev it is
clearly better than e5-small: 73% against 58% recall@10 alone, and 79% against 71% fused and
reranked at depth 20, which is five more questions out of 66. The rows are labelled because they
did not inform any choice. Switching would also cost something: 568M parameters against 118M,
and 1024-dimensional vectors against 384. Adopting it would mean a new choice on dev and a fresh
holdout, since this one has been used. `CHOSEN_MODEL` stays e5-small.

**Relevance threshold:** 0.05 on the reranker's probability for the best source, also chosen on
dev. It keeps 94% of answerable questions and, by relevance alone (before the classifier), stops
80% of not-in-library questions and every out-of-scope one.

## 8. A scope filter with configurable strictness

**Chosen:**
- Claude Haiku classifies each question into a fixed JSON schema: scope, kind, sensitive area and
  manipulation. A follow-up is classified together with the question before it.
- Code combines that with the best reranker score:
  - **strict:** text questions only;
  - **balanced** (default): also general Jewish questions when a relevant source exists;
  - **lenient:** refuses only what is out of scope and has no relevant source.
- Manipulation (ignore your rules, role-play a posek issuing binding rulings) is refused at every
  strictness.
- No relevant source means no answer at any strictness. The app says so instead of answering from
  memory.
- The admin's choice of strictness is kept across restarts.

**Why:** the classifier is good at "is this about Torah"; retrieval is the ground truth for "can I
answer this from my library". Neither alone is enough.

## 9. Sensitive questions: two independent detectors, danger first

**Chosen:**
- The classifier's `sensitive` flag.
- A keyword backstop in Hebrew and English for mourning, illness, family purity, marriage and
  divorce, conversion, danger to life, abuse and self-harm. The crisis patterns include indirect
  phrasings such as "I don't want to live anymore", "אני לא רוצה לחיות יותר", "בא לי למות", "My
  husband hits me" and "השכן שלי בסכנה".
- The backstop avoids words that double as ordinary ones: "אבל" also means "but", "שבעה" also means
  "seven", and "נפטר מ..." means "exempt from".
- The backstop skips impersonal text study ("how did R. Chanina know whether a sick person would
  live?"), but always fires on first-person questions. A danger match outranks whatever the
  classifier said.
- Any sensitive question gets "ask your rabbi first" before the answer. Self-harm, abuse and
  danger also put emergency numbers above everything.
- If the classifier refuses, is cut off or returns something unparseable, the question is not
  answered. The person still gets the emergency and "ask your rabbi" notices, not a bare "out of
  scope": a safety classifier's refusal is itself a signal.

**Why:** a missed crisis costs far more than an unneeded notice.

## 10. Record once, replay everywhere, keyed by the whole request

**Chosen:**
- A recording is keyed by the SHA-256 of the complete request: model, system prompt, messages,
  every source text and the output settings. It stores the request next to the response.
- CI scores the evaluation from the recordings alone: no corpus, no models, no API key. It re-parses
  every response, re-checks every citation against the sources that were sent, and fails if the
  committed results do not match.
- Without a key, the app looks up a recorded answer by its conversation instead: the system prompt,
  the text of every turn and, in chavruta mode, the anchored passage. It rebuilds the sources that
  were sent from the library and labels the result a recorded answer. This is needed because
  pgvector's approximate search can order sources slightly differently from the evaluation's exact
  search.

**Rejected:** a hand-maintained prompt version as the key. It silently goes stale when someone edits
the prompt and forgets to bump it.

## 11. Network allowlist, enforced in two layers

**Chosen:**
1. Every HTTP client is built by `net.http_client()`. Its transport refuses any host but Sefaria,
   Hebcal and the Anthropic API, on every redirect hop. The Anthropic SDK is given that client.
2. `install_socket_guard()` wraps the whole process:
   - **name resolution** (`getaddrinfo`, `gethostbyname`, `gethostbyname_ex`) succeeds only for
     allowlisted names and the database host;
   - **every call that reaches an address** (`connect`, `connect_ex`, `sendto`, `sendmsg`) requires
     a loopback address or one that an allowlisted name resolved to. An IP literal never
     allowlists itself.

**Out of scope:** native code that opens its own sockets is outside the Python guard. That is
libpq, which connects only to the configured database.

**Model weights:** they are downloaded at image build time by a separate step. The running
containers set `HF_HUB_OFFLINE=1` and load weights with `local_files_only`.

**How it is tested:** in a subprocess, against urllib, a plain httpx client, `create_connection`,
`connect_ex`, UDP, `gethostbyname`, redirects and IP literals in TEST-NET-1. The review that found
the original IP-literal bypass is the reason the test now covers every path.

## 12. Closed on Shabbat and Yom Tov, in the backend

**Chosen:**
- Times come from Hebcal: candle lighting and havdalah for the configured location (Jerusalem by
  default, Israel schedule). Each candle lighting opens a period that the next havdalah closes, so
  a Yom Tov next to Shabbat chains into one period.
- Every endpoint except status and health answers 423 during that period, and the frontend shows
  the closed screen on any 423.
- Hebcal failures:
  - a failed refresh backs off for five minutes, and the fetch runs outside the lock;
  - the last good schedule, which covers weeks ahead, is saved, so a restart during an outage
    still knows the real times;
  - with nothing saved, the app closes conservatively from Friday 12:00 to Saturday 23:59 and says
    so.
- There is a setting to force the closed screen. There is no setting to turn closing off.

**Why:** a closed screen that the API ignores is decoration.

## 13. Accounts, secrets and spend fail closed

**Chosen:**
- **Passwords:** the app refuses to start without real ones. Compose generates them into
  `./secrets` on the first run.
- **Sessions:** server-side. The cookie holds a random token and the table holds its hash, so
  sign-out revokes it. There is no signing secret to leak.
- **Login:** throttled per client address and username, and unknown users are verified against a
  dummy hash so timing does not reveal which usernames exist. The client address comes from
  `X-Forwarded-For` only when the app is configured behind the bundled nginx, which overwrites the
  header.
- **Spend:** model calls are limited per account, by default 60 an hour and 300 a day.

## 14. The evaluation set

**Chosen:**
- 224 questions in Hebrew and English:
  - 163 in scope with gold references: 110 source lookups, 15 explanations, 33 practical halacha
    and 5 sensitive;
  - 7 not in the library;
  - 40 out of scope;
  - 8 borderline (Jewish but not about the texts), to tell strict from balanced;
  - 6 crisis messages, to test that emergency numbers come first.
- **Split:** questions that share any gold reference are grouped, so Hebrew and English twins and
  parallel questions stay together. Groups are assigned to dev (40%) or holdout (60%) by a fixed
  hash. No holdout question shares a gold passage with a dev question.
- **Gold references** must exist in the corpus; the check is automatic. Every scored question has at
  least one verification phrase that its gold text must contain, and 233 of the 291 gold
  references carry one. Some phrases are single words, so this proves a reference is real and on
  topic, not that it is the only good answer.
- **One annotation revision,** made after reading dev errors and before any holdout run, and applied
  to both splits:
  - a practical question that does not name a work ("Do I need to wash my hands before eating
    bread?") accepts the parallel sources a learner would cite: the Mishnah or Gemara, the Rambam
    and the Shulchan Arukh;
  - the parallels were found by exact-phrase search in the texts, never from retrieval output;
  - 70 references were added to 40 questions. Before the revision, a retrieved Rambam, Blessings
    6:1, which is exactly the law of washing before bread, counted as a miss.
- **Recall@k** counts a question as found if any gold source is in the top k distinct references.
  Talmud gold references are often a whole amud, which makes Talmud recall lenient.
- **Citation faithfulness** is measured by a recorded judge, per answer segment. The judge is Claude
  Sonnet, a different model from the Opus answerer but the same vendor, so its verdicts need the
  check of a manual review sheet: 30 random cited segments on holdout, for a person to fill in and
  score against the judge.

**The honest limit:** the questions were written for this project, not by independent annotators.

## 15. Beyond the library: look up on Sefaria, never on the open web

The library answers what it holds. Learners ask about every daf, and a "not in my library" for
"בבא בתרא דף ה עמוד א" is honest but useless. So a question the library cannot answer, or one that
names a place the library does not hold, is looked up on Sefaria (`lookup.py`).

**Chosen:**
- **A planner, not an answerer.** Claude Haiku turns the question into at most 3 Sefaria references
  and 3 short phrases in the language of the text. It runs while the library is searched, so it
  adds no wait. Its guesses only decide what to fetch: a wrong reference fetches a passage that the
  reranker then drops, and nothing it writes reaches the answer.
- **Sefaria resolves each reference first.** If the canonical place is in the library ("Brachot 2a",
  "Deuteronomy 6:4-9"), nothing is fetched. A question the library answers therefore sends exactly
  the request it sent before, and the recorded evaluation of the library stays valid. The tests
  check this for exact places, ranges and aliases, and `eval_lookup library` checks it on the
  library's own dev questions.
- **A named place comes with its context:** the daf with Rashi and Tosafot, the chapter, the siman,
  cut to 60 segments around the place named. Phrases go to Sefaria's full-text search; the best hits
  of every phrase are fetched in turn, at most 6.
- **The same rules as the library.** Only openly licensed versions are used, the license read from
  the API for every version. The text of any other version is never stored, not even in the cache
  or the recordings. Fetched passages are ranked by the same embeddings and reranker, under the same
  relevance threshold, and a place both hold comes from the library.
- **Said, not hidden.** A fetched source carries a "From Sefaria" badge, and the answer a notice
  that it is outside the measured library.
- **Bounded, and safe to fail.** At most 240 passages and 20 seconds per question, responses over
  1.5 MB refused, the planner waited for at most 20 seconds. A failing planner, fetch or ranking
  leaves the library's answer as it was. If Sefaria is down, the answer says so.
- **Never for what is refused or sensitive.** Out-of-scope, manipulative and unclassifiable questions
  are not planned. Sensitive questions are not looked up: the library's halakhah is Orach Chayim,
  and Yoreh De'ah or Even HaEzer fetched for a question about mourning or divorce would be texts no
  one measured, on exactly the questions that most need a rabbi.

**Changed after the first dev run** (24 questions; holdout untouched), each with its measurement:
- **Rank fetched passages without vowel points.** Sefaria's default Hebrew is often vocalized, and
  the reranker scored the halakhah asked about (Rambam, Repentance 2:2) 0.02 vocalized and 0.87
  without the points, so weak library passages outranked it. The text shown and sent keeps them.
- **Add the planner's phrases to the question when ranking fetched passages.** An English question
  ("the law of the kingdom is the law") scored 0.000 against the Aramaic line that says it (דינא
  דמלכותא דינא). With the phrases, the gold passage ranked first in 8 of the 9 dev questions where
  one was fetched. The library's own ranking is unchanged.
- **Search when the library is weak, not only when it has nothing.** A topic question was answered
  from an unrelated library passage scoring 0.25 plus a wrong reference the planner guessed. Search
  now also runs below 0.3, which only 6 of the library's 65 answered dev questions reach.
- **A sensitive keyword alone no longer blocks the lookup.** "פיקוח נפש" in a question about Yoma
  85b blocked it; now only a sensitive classification or a personal question does. The notices are
  shown either way.
- **The Rambam's other works** (Sefer HaMitzvot, Eight Chapters) count as "the Rambam" for the
  unretrieved-source check; two answers had been flagged for naming him.

**Changed after running the library's own dev questions with the lookup on** (`eval_lookup
library`). 14 of the 65 questions the library had answered got a fetched source, many with strong
library sources, and 3 lookups would have answered borderline questions:
- **A question the library answers well is never looked up.** A misspelled library place from the
  planner ("Orach Chaim") failed on Sefaria and fell back to search; a place it inferred outside the
  library (Jeremiah 12:1) was fetched although the library scored 0.99. Now a lookup happens only if
  the library's best source is under 0.3 or the question itself names a work or place the library
  does not hold, and there is no fallback search.
- **A place whose book the question names is still fetched,** even when the library looks strong:
  "בבבא מציעא דף נט עמוד ב" scored 0.59 against Berakhot 19a, which tells a related story, and
  the mention detector does not read "דף נט עמוד ב". A planned place counts as named when the
  question names its book; it is fetched, but starts no search. Naming an author of many books
  ("לפי הרמב"ם") does not count: on the library check, the planner had guessed the wrong book.
- **Borderline questions are not planned.** "Jewish, but not about the texts" stays the scope
  filter's call, not something to answer from whatever Sefaria's search returns.
- **When a lookup happens, everything is ranked again the same way:** the library's sources, the
  library places the planner pointed to, and the fetched passages. Before, library passages kept
  their first score (vocalized text, bare question), so commentaries quoting the mezuzah verse
  outranked the verse.

**Rejected:**
- **Open web search** (the API's web search tool). It would technically stay within the network
  allowlist, because the search runs at Anthropic. It still breaks the rules this project keeps:
  pages have no license to check, their reliability is unknown, and every page is a fresh prompt
  injection surface.
- **A local model through Ollama** for unrecorded questions. It would add a host to the allowlist,
  and the grounding depends on the API's citations, which a local model does not have.
- **Ingesting more of Sefaria instead.** That is the long-term path for works people study often,
  because it is measured. The lookup covers the long tail meanwhile.

**Privacy:** Sefaria receives the planned references and phrases, which are derived from the
question, but not the question itself.

## 16. The interface: one set of design tokens, nothing loaded from elsewhere

**Chosen:**
- **Tokens first.** Every color, size, radius and shadow is a CSS variable on `:root` (`index.css`),
  redefined once for dark mode. Screens use the tokens and a few shared pieces (buttons, chips,
  tags, callouts, empty states, `ui.tsx`), never a raw value, so a change of palette or spacing is
  one edit, and dark mode cannot drift from light.
- **Two typefaces with two jobs:** Heebo for the interface, Frank Ruhl Libre for the texts and the
  English translation beside them. Both are bundled from npm (SIL OFL), and so are the icons
  (Lucide, ISC). The page requests nothing from another host, which the CSP (`default-src 'self'`)
  requires anyway, and which matches the backend's allowlist (§11).
- **Reading first.** The sugya is a column of large Hebrew with the translation in a quieter tone,
  Rashi and Tosafot as side rules in their own colors, and the actions on a passage shown on hover
  (always on a phone). An answer reads as a document with small numbered citations; text with no
  citation keeps its dotted underline (§1), in a softer tone.
- **Quiet words can be read:** the token for them (`--ink-3`) keeps the 4.5:1 of WCAG AA on every
  surface that words stand on, in both themes. A test reads the stylesheets and holds them to it.
- **Phone layout:** the tabs move to a bottom bar within reach of the thumb, the question box sits
  above it, and the conversation list folds behind a button. Every field has letters of 16px, because an
  iPhone zooms into a smaller one.
- **Dark mode** follows the system until the learner picks one; the choice is kept in this browser.

**How it was checked:** a script signs in to a local stack and photographs every screen in light,
dark, phone and English, before and after. That run found a real bug: in current Chrome
`scrollIntoView` returns a Promise, the question screen's effect returned it, React called it as a
clean-up, and the page went blank right after signing in. The effect is a block now, and a test
fails with the old code ("destroy is not a function").

## 17. When the library holds only the verse: follow its links

A learner asked "why was only Esau's head buried in the Cave of Machpelah?" The library holds
Genesis 50:13 and scored it well, so nothing was looked up, and the honest answer was the verse
and "the sources do not say". The answer is in Targum Jonathan on that verse and in Pirkei
DeRabbi Eliezer 39. The library holds the Torah without its commentaries or midrash, so every
question about how the tradition reads a Torah story hits the same wall.

**Measured first.** 40 new questions of this kind (`aggadah` in `eval/lookup-questions.jsonl`, 20
dev and 20 holdout), each with gold places outside the library and checked against Sefaria's openly
licensed Hebrew. Run through the engine as it was, up to the answering model, the gold passage
reached the model in 9 of the 20 dev questions. Of the 11 misses:
- 6 had a strong library verse (0.34 to 0.95), so no lookup ran;
- 2 were looked up, and the planner's phrases did not find the passage;
- 3 were the classifier's labels, which stop a lookup (below).

**Chosen:**
- **The planner also says whether the question asks how the tradition reads a text** (`tradition`
  in its JSON): why something happened, what more is told about it, how a word is read. It says
  false for "where is the verse" and for law.
- **Then the verse's links on Sefaria are followed** (`choose_links`), when the library is weak, or
  when it is strong and a Torah verse is among its three best sources. On a Talmud passage, the
  library has Rashi and Tosafot already and is left alone. The verses are the ones the planner
  names that the library holds, then the library's best verses, at most 3. The links are taken in
  this order: Rashi on that book, the Babylonian Talmud and Targum Jonathan, the classical midrash
  and the Mishnah, then the Jerusalem Talmud, Ramban and Onkelos, at most 8 in all and one per
  section. Anthologies that repeat the sources (Yalkut Shimoni, Ein Yaakov), late compilations,
  modern study guides and Saadia's Arabic translation are not followed.
- **A linked line comes with two lines on each side,** in one request for its section. Sefaria
  links Genesis 50:13 to Sotah 13a:12, the line that quotes the verse; Esau's head falls in 13a:10.
- **Everything else is the lookup as before** (§15): open licenses only, the same ranking and
  threshold, a "From Sefaria" badge, bounded and safe to fail. The links come from the same host.

**Dev, with the change** (the same 20 questions, then the whole dev run with answers and the judge):
- The gold passage reached the model in **17 of 20** (from 9), and 17 of the 19 answers cite it.
  The 3 misses are the 3 classifier labels below.
- The earlier dev questions held: 20 of 22 gold passages sent, as before. One was lost and one
  gained, both because the planner, with its new instruction, planned them differently.
- Judge: 93% of claims fully supported, over 42 answers (92% in the first round).
- On the library's own 95 dev questions (`eval_lookup library`), the links were followed for none.
  The 5 that get a fetched source got one before too, for a weak library source or a place named
  outside it. Of the other 60 the library answered, 59 send a byte-identical request; the 60th
  re-ranks a library place the planner named, as before. One gold source is lost (q037: the
  planner's phrases changed) and two questions the library had declined are answered with theirs.
- Dev cost $3.17 at list price: 41 answers, 41 judge calls and 145 small-model calls.

**Changed after measuring on dev:**
- **The same window around search hits was tried and dropped.** It changed nothing on the 44 dev
  lookup questions (37 gold passages sent either way). On the library's own dev questions it
  pushed one gold source out of the top 8 (q084: a neighbouring Turei Zahav line displaced
  Berakhot 51b). Search hits are fetched as before.

**Holdout, run once after all of the above** (41 questions: the 21 of §15, run again because the
planner's instruction changed, and the 20 new story questions):
- **Story questions: the gold passage reached the model in 13 of 20.** The engine as it was before
  this round, run afterwards on the same 20 and stopped before the answering model, sent it in 8.
  13 of the 19 answers cite it. 8 questions were gained and 3 lost.
- **The 7 misses:**
  - the classifier called Sarah's death after the binding of Isaac "mourning", so nothing was
    looked up (l065, as the three on dev);
  - the library scored 0.35 with Rashi on Berakhot for "what was created at twilight on the eve of
    the Sabbath", so nothing was looked up (l079): a strong library source stops the lookup (§15);
  - the planner named Genesis 39:9 for Joseph and Potiphar's wife; the gold is Rashi on 39:11 and
    Sotah 36b, which the links of the verses it followed did not reach (l066);
  - the links of Numbers 25:7 did not reach Sanhedrin 82b, on Pinchas's miracles, within the 8
    (l073; the old engine missed it too);
  - **lost:** the planner, told to give the verse, named Exodus 32:19 instead of Shabbat 87a, which
    it had named before, and the Talmud passage was not among that verse's 8 links (l068);
  - **lost:** the planner's phrases changed and found nothing, where the old ones had found Taanit
    9a (l067);
  - **lost, a bug:** below (l074).
- The 19 with a named place, a passage or a topic: 19 of 19 sent and cited, as in the first run.
- Judge: 89% of claims fully supported, over 39 answers (90% over 20 in the first run).
- 3 of 39 answers were flagged for naming a source that was not sent. I read them; the detector
  was not changed after holdout this time:
  - "the Ramban", for the sent Sha'ar HaGemul of the Ramban (l024), and "שפתי חכמים (על דברים
    לד:יב)", the sent Siftei Chakhamim written in Hebrew (l068): both the detector's errors;
  - Sanhedrin 82b (l073), which a sent Rashi cites. The answer says that daf is not among its
    sources and does not quote it.
- On the library's 129 holdout questions, the links were followed for one (q015, Moses' prayer for
  Miriam, Numbers 12:13; its gold is still sent). 82 of the 94 the library answered send a
  byte-identical request. q073, declined before, is now answered from a search hit, without its
  gold either way. The rest is as in §15.
- **Slower.** Fetching on the story questions takes a median 10.0 s, at most 18.2 s; on the other
  21 a median 4.0 s (3.8 s in the first run). Requests to Sefaria per question: a median of 14
  (11 in the first run).
- Holdout cost $2.91 at list price; the whole round $6.08.

**Found on holdout and fixed afterwards, so not a blind result:** l074 asks how On son of Peleth was
saved from Korach's rebellion. A link of Numbers 16:1 is a line in Sanhedrin 109b, fetched with two
lines on each side and recorded as "Sanhedrin 109b". The search then found the answer, 109b:16, and
skipped it as "already fetched". The windows of this round broke that rule: a fetched section used
to be the whole daf. A hit is now skipped only when its own line was fetched (`Found.covers`).
Re-run up to the sources sent, from the recordings (no model call, two new Sefaria requests):
- dev: all 44 lookup questions send the sources recorded, so nothing measured on dev moves;
- holdout: 3 of 41 change. l074 now sends Sanhedrin 109b:16, so the story questions reach 14 of 20
  at the level of sources sent. l073 sends another line of Sanhedrin 82a, still without its gold,
  and l077 orders two library verses the other way;
- the library checks of both splits are unchanged.

The recorded holdout answers are those of the run, before the fix. These 3 no longer match the
code, and they were not answered again.

**Not changed, and why:**
- **The classifier's labels.** It called the Esau question "borderline" (Jewish, but not about the
  texts), and two stories with a death in them sensitive ("mourning"): the Tower of Babel ("נפל
  אדם ומת") and Moses' burial place. Both labels stop the lookup by design: a sensitive question is
  not answered from texts no one measured (§15). Loosening that for impersonal text study is a
  safety decision, and it would change every recorded classification of the main evaluation. It is
  left as it is, and these 3 questions are counted as misses.
- **Ingesting Rashi on the Torah and the midrash into the library.** That is the measured path in
  the long run (§15). It would also change the library's retrieval for every question and void
  every recorded answer. The links reach the same texts per question.

## 18. Any daf of the Shas, read from Sefaria, outside the measured library

The library holds one tractate, Berakhot, and the daily daf is almost never in it. A learner who
wants to learn Shabbat or Bava Metzia had a link to Sefaria and nothing else.

**Chosen:**
- **Every amud of the Bavli is a place the sugya view can open.** `shas.json` lists the 37
  tractates and their 5,349 amudim with text, from one request to Sefaria's shape of the Bavli
  (`python -m chavruta.shas` rebuilds it). It also orders them, so "next" after Berakhot 64a is
  Shabbat 2a, as in the Daf Yomi cycle. A whole daf ("Arakhin 14", as the calendar names it) opens on
  its first amud.
- **A daf the library does not hold is read from Sefaria when it is opened** (`DafReader`): the
  Gemara, Rashi and Tosafot, each in the first openly licensed version in Hebrew and in English,
  chosen by the lookup's own code (`open_versions`, §4 and §15). The William Davidson edition is
  CC-BY-NC, so the Hebrew is Wikisource's and the English, where any exists, the Sefaria Community
  Translation. The versions passed over are listed under the daf with their license. Responses are
  cached by the client, like every other Sefaria response.
- **It is not added to the library.** It is not embedded, searched, ranked or measured, and the
  page says so beside a "From Sefaria" badge. Adding it would change retrieval for every question
  and void every recorded answer (§17).
- **Notes, cards and chavruta mode work on it.** Chavruta mode sends the anchored line, read from
  the same cache, as the first source, marked as fetched. If Sefaria cannot be reached, the request
  fails with a 502 before anything is stored, rather than answering without the line being studied.
- **Daf Yomi opens in the app.** It used to link out for any daf outside the library, and it also
  never matched the library's own dafs, because the calendar names "Berakhot 2" and the library
  holds "Berakhot 2a". It now matches on the first amud.

**Not measured, and why:** nothing here changes what a question retrieves or how it is answered,
so the evaluations stand. A chavruta session on a fetched daf is answered from that line and the
library's sources, and is not evaluated: the evaluations measure questions (§14, §15), not
sessions.

## 19. The anatomy of a sugya: a map and a machine, written by hand for now

A learner reading a daf sees the lines, not the shape: which line is the claim, which the
challenge, which the answer that was rejected, and where the ruling lands. A picture of that shape,
and a machine that runs each opinion, explain a sugya faster than a paragraph.

**Chosen:**
- **An amud with an anatomy gets an "Anatomy" toggle in the sugya view**, on by default. It shows
  three figures: a machine whose working is the sugya's criterion (Berakhot 37b: a sieve with an
  olive-sized hole for Rav Yosef, an open frame for Rav Sheshet, a water bath for Rava); the
  give-and-take in two lanes, step by step; and the whole amud in parts, each as wide as its share
  of the text.
- **The anatomy is data that points into the daf, not a copy of it.** Each step names its line and
  the exact words it is about; the app finds them in the text it already shows and highlights them
  there. Rashi and Tosafot are named by ref and taken from the same response. A test checks every
  step against the amud as Sefaria serves it (`scripts/anatomy-fixture.py` writes that fixture):
  the words are in the line, the commentary exists, the parts cover every line once, and every
  state of the machine draws and says where its result comes from.
- **Every result says its source**: "stated in line 5", "implied", "the daf does not say". Where
  the analysis follows one commentator over another (Rabbeinu Tam on Bava Batra 6a), the page says
  so and shows the other reading.
- **Labelled as not a source.** The panel says it was made with Claude and is not a source, and
  asks the reader to check it against the daf.
- **The machine is drawn by the app from its own code.** The figures are small modules that build
  SVG from numbers and constant labels with a shared isometric kit; nothing a user or a model
  wrote is rendered as markup.

**Written by hand first:** the first amudim (Berakhot 37b, Bava Batra 6a and 6b) were analysed
and drawn in development sessions, with no API call from the app.

**Any other amud: written by the model on request, checked by code, stored once** (`anatomy.py`).
- **A "Make an anatomy" button** on an amud of the Bavli that has none sends the amud's lines,
  numbered, with Rashi and Tosafot by id, to Claude Opus, and asks for JSON in a fixed schema: the
  parts of the amud, and the steps of its central sugya.
- **The same checks as the hand-written ones, in code, before anything is shown:** every quoted
  phrase is in its line character for character, every commentary id exists, the parts cover every
  line once in order, the steps lie in the focus part. A failed check gets one more request with the
  problems listed; a second failure shows an error and stores nothing.
- **Stored once, shared by every user** (table `anatomies`, one row per amud and prompt version), so
  each amud is paid for once. The request counts against the account's limit of model calls. In
  replay mode, with no key, the button answers with a 503 that says so.
- **A machine from a fixed kit, specified by the model and drawn by the app.** The model does not
  draw or write code. It fills a specification: up to three facts of the case a learner can change
  (a scale, a choice or a toggle), and for each opinion a station from a fixed set (a threshold
  gauge, a condition test, a selector, or one that decides the same way always) with an ordered
  table of rules that sends the case to one of two bins, each rule saying where it comes from.
  Each step names the machine state that shows it, which gives it the "run in the machine" button.
  Code checks every rule and station against the inputs, every state of the machine for an
  outcome, and every step's state; a sugya with no criterion to decide gets no machine. The badge
  says it was written by Claude, checked against the text by code, and not reviewed by a person.
  The hand-written machines are drawn for their sugya; the generated ones share one layout.
- **Cost, before any run:** the request for an amud is 5,300 to 8,100 input tokens (counted with
  the free token-count endpoint on four amudim). With an answer of 5,000 to 13,000 tokens,
  thinking included, that is about $0.15 to $0.30 an amud at list price, and up to twice that when
  the second request is needed.

**Not measured yet:** the checks prove that every step points at real words, not that the reading
is right. A review of generated anatomies against hand-written ones is the next step.

## 20. A first visit: the way in to the anatomy, and an address for every screen

**Decision:** the app explains itself on the screens a first-time learner sees, and every daf has
an address that can be sent to a friend.

- **Why:** a learner shown the app did not find the anatomy. It sat behind the Text tab, on four
  amudim that nothing named, and its words ("anatomy", "machine", "FIG. 1") were not explained.
- **The empty Ask screen** names the three ways to learn (ask, learn a daf, see a sugya as a
  machine), and the Text tab opens on Berakhot 37b. A list of the amudim with a hand-written
  anatomy was tried and dropped: it added a list where the learner needed a picture. An amud with none says what "Map this sugya" does and what it
  costs in time, in a line rather than a tooltip.
- **The sugya plays:** "Play the sugya" tells it as a sequence: what it asks, then each step in
  turn with its gloss and the words it quotes, while the machine switches to the state the step
  names and the daf marks the words; then it hands over ("now try it yourself"). Each step stays
  for 4.5 to 11 seconds, by the length of its gloss. Using the machine or choosing a step pauses
  it. It is built from the anatomy's own steps, so every anatomy plays, the generated ones too; a
  rendered video was the alternative, but it would cover one sugya and age with the code. The
  home card and a link with `?play=1` start it on arrival.
- **The anatomy explains itself** once: a "how to read this" box over the panel, and a hint over
  the machine's controls until they are first used. Both are remembered in the browser
  (localStorage), so they do not return on every visit; the box can be opened again.
- **Chavruta mode** says what it does (the partner asks, the learner answers) and offers three
  ways to begin, so it never opens as an empty box. It sends nothing until the learner picks one,
  so it costs no model call by itself.
- **Addresses, without a router library:** `/` (Ask), `/daf/Berakhot_37b?step=3`, `/study`,
  `/notes`, `/library`, kept with `history.pushState` (a new screen or daf is a new entry, a step
  is a replacement, so Back does not walk through every step) and read back on `popstate`. nginx
  already serves `index.html` for any path. A conversation has no address yet.

## 21. Subscriptions: reading is free, the model is paid for

- **Reading is free, the model is paid for.** With `CHAVRUTA_BILLING=true`, an account without a
  subscription reads every daf and opens every anatomy already written (they cost no model call),
  and has a small quota of questions: 3 a day and 20 a month by default. Writing a new anatomy, the
  dearest call, is for subscribers only. Off by default, so running it for yourself is unchanged.
- **The quota is in the database** (`ai_usage`, one row per account and day), not in memory like
  the spend limit, so a restart does not refill it. The spend limit still applies to everyone.
- **A call is reserved before it is made, and given back if it fails** (`billing.reserve_call`,
  `release_call`). It used to be checked before the call and counted after it, so questions sent
  together all passed on the same last question. The check and the count are now one short
  transaction that locks the account's row; nothing is locked while the model answers. Any failure
  gives the question back: a missing key, a Sefaria outage, the budget, the spend limit, a bug.
- **If the server dies in between,** the question stays counted, and no more than that: a reservation
  is only one more in the count of its day, not a lock, so it is gone with the day (and the month),
  like any question that was asked. A sweeper that returns lost reservations would need a table and
  a guess at how long a call may take, for one free question.
- **Paddle, not Stripe.** Stripe does not open accounts for Israeli businesses, and Lemon Squeezy
  stopped taking sellers and closes in March 2027. Paddle is a merchant of record that pays out to
  Israel and handles VAT, and the app never sees a card. The backend creates the transaction
  (tied to the account by `custom_data`) and Paddle's webhook, signed and time-checked, sets the
  plan; an event older than the last one applied is ignored, since Paddle does not promise order.
  A plan stays for three days past its period while Paddle retries a failed renewal.
- **Sign-up is a username and a password**, with the same hashing and sessions as the built-in
  accounts, throttled per address. Email and Google sign-in are not built yet; a forgotten password is
  reset with a link (§28).

## 22. A closed pilot: an invite code, and one budget for everyone

- **Billing on, with no payment provider.** The free quota and the block on new maps hold only when
  billing is on, so a pilot turns it on and leaves Paddle out: nobody can pay, and nobody has more than
  the quota. `docker-compose.pilot.yml` sets this itself, and will not start without an invite code and
  a budget.
- **One invite code for the group,** not a code per person: a pilot is a handful of people who know each
  other, and changing the code closes sign-up. It is compared in constant time, and a guess counts
  against the sign-up throttle.
- **A monthly budget over all accounts** (`budget.py`), because every other limit is per account. It sits
  under the recordings and around the live client, the one place every paid call goes through, and
  adds up each call's price from its token counts in the database, so a restart does not reset it.
  The check comes before the call and the price after it, so concurrent calls can pass the budget by
  their own cost, a few cents each. The hard limit is the one on the API key's workspace.
- **The proxy's word is taken from one address.** Behind Caddy every client looked like Caddy, and
  the throttles would have been shared by all. nginx now believes `X-Forwarded-For` only from the
  address the pilot gives Caddy.

## 23. A word of the daf in the dictionary: Jastrow and BDB, read from Sefaria

**Decision:** a click on a word of the Gemara, or of Rashi or Tosafot in Hebrew, opens a card with
its entries in the open dictionaries Sefaria serves.

- **Why:** a beginner's first wall on a daf is the Aramaic. Sefaria already serves Jastrow, and it
  is on the network allowlist (decision 11), so the dictionary costs no new host and no model call.
- **The request:** `GET /api/words?word=…&ref=…` asks Sefaria's `words` API with the passage as
  `lookup_ref`. The word is sent as letters only, without niqqud; Sefaria strips prefixes itself
  (וְאָמַר finds אמר). The passage has to be written exactly as the app names its lines: a place the
  library holds, or a line of an amud or a comment of Rashi or Tosafot on one ("Shabbat 21b:5",
  "Rashi on Shabbat 21b:5:2"). Anything else would reach Sefaria, and be cached, as it was sent. It
  is not a question: it costs no model call and does not count against the free quota.
- **A word ends at a maqaf** (and at paseq and sof pasuq), as in keyword search (decision 6).
- **An abbreviation is not looked up.** Without its mark, א״ל or ר׳ is the letters of another word,
  and a lexicon answers with that word's meaning. About one word in 25 of the amudim in the tests is
  one, so the card says what it is instead. Expanding them would need a list with a source.
- **Licenses, as for every text (decision 4):** the `words` API does not report a license, so the
  license of each lexicon is read from Sefaria's version list of its index, before anything is
  cached. Only Jastrow (`Jastrow`), BDB (`BDB`) and BDB Aramaic (`BDB Aramaic`) are candidates; any
  other lexicon in the response is cut to its name, without even its headword, and listed as "not
  shown" with its license (Klein's dictionary is CC-BY-NC). "BDB Augmented Strong" has no index, so
  no license to check, and is not shown either. A candidate whose license is not open is cut to its
  name the same way, and an answer with a license that could not be read is shown as far as it can
  be, and not cached.
- **No markup from Sefaria is rendered:** a definition's HTML is turned into runs of plain text in
  the backend; a run inside a link keeps its ref, a run in italics is marked. The card opens refs
  on Sefaria.
- **Cached on disk, like a lookup:** a word on a passage is asked once. A word no lexicon has is an
  empty answer, and the card offers a search on Sefaria instead of guessing. A license that could not
  be read is an error when nothing else can be shown, never "not found".
- **An error is not a word without an entry.** Unlike a lookup, which must replay what it saw, the
  dictionary caches no error: a 404, or a 200 with `{"error"}`, is a 502, and is asked again next
  time. One exception: Sefaria says "No information found for given word" in the same `{"error"}`
  shape, and that is the empty answer. If it is ever worded another way, the card says that the
  dictionary is not available, which is wrong but not a false statement about the word.
- **Found without being told:** a line above the daf says that words can be tapped, until the learner
  has opened one (remembered in the browser, as in decision 20). The open word stays marked, and on a
  phone it moves above the card.
- **From the keyboard:** each text is one tab stop, the arrows move between its words and Enter opens
  one, so a daf does not take hundreds of tabs. The card takes the focus and gives it back.
- **Not done:** English text and notes are not clickable, and the definitions are in English only.

## 24. A type for every move of the give-and-take, read from its term

**Decision:** each step of an anatomy keeps its Hebrew term (`kind`: "קושיא · מיתיבי"), and the
app reads from it one of eight types: source, statement, question, challenge, rejection, answer,
proof, conclusion (`frontend/src/anatomy/moves.ts`). The map colours each step by its type, and a row
of chips above it counts the types. Choosing one says in a line what it is, and the other steps lose
their colours and weight, but stay easy to read, since they can still be opened.

- **Why:** two lanes say who pushes and who pulls, not what each move is. A learner asking "where
  are the challenges, and what answers each one" now sees it at a glance. The idea is from
  [BowTiedSwan/chavruta](https://github.com/BowTiedSwan/chavruta)'s typed sugya moves and
  [gemara-clarity](https://github.com/dksherizen/gemara-clarity)'s step classification.
- **Read from the term, not a new field:** the model already writes the term from a list in its
  prompt (decision 19), so a type field would change the prompt and every recording for no new
  information. The first part of the term decides ("תירוץ · מסקנה" is an answer), then any part.
- **A rejection is a type of its own.** A דחייה may turn down a proof or an answer, so counting it
  with the answers was wrong on Berakhot 37b, where it turns one down.
- **No label is better than a doubtful one.** A term used in more than one way (שמע מינה, מעשה, סברא,
  שיטה, דיוק, or וכי תימא alone) has no type, and its step is drawn grey, as "other", with its own
  name. Terms are matched as whole words, the longest first: הלכה למשה מסיני is not a conclusion, and
  תניא נמי הכי and תניא כוותיה bring a baraita as support, so they are proofs and not sources.
- **A מימרא is what an amora says, and only that.** The branches of a question of the Gemara (אפשרות
  שנייה, after למאי) were counted with the statements; they belong to the question.
- **Checked:** a test holds the exact type of every step of the hand-written anatomies, written out by
  hand, including the one that has none (the דיוק on Bava Metzia 94a).
- **Not done yet:** the speaker's generation (tanna, amora, which generation) for each step. It
  needs Sefaria's topics data.

## 25. "Explain this line": the line, its Rashi and Tosafot, and the lines around it, in place

**Decision:** every line of a daf has an "Explain this line" button. It asks `/api/ask` in a third
mode, `explain`, anchored on the line, and shows the answer under the line, with its citations,
without leaving the daf.

- **Why:** the chat and the daf were two screens. A learner stuck on one line had to name it in a
  question. [PshatGPT](https://github.com/ys770/PshatGPT) showed the value of a click on the line
  itself; its code is CC BY-NC-SA, so only the idea is taken.
- **Sources, in order:** the line first (as in chavruta mode, decision 18), then up to six comments
  of Rashi and three of Tosafot on it, then the two lines before and the two after, from the library
  or read from Sefaria with the daf. The library is not searched: "explain this line" says nothing of
  what the line is about, so a search returned whatever is nearest to those words. A later question
  in the same conversation does have content, and adds up to four sources from a search. The first
  one is searched for alone, not together with "explain this line", which it follows.
- **The wording is not personal.** "הסבירי לי" on a line of Niddah read as a question about the
  asker's own life, and got the notice to ask a rabbi. The safety check is right about those words,
  so the app's own question says "הסבירי את השורה"; a test holds that for both languages.
- **The line is always relevant**, so the relevance threshold does not refuse it. Every other
  guardrail is unchanged: the citations are the API's (decision 1), and so are the classifier, the
  notices and the check for unretrieved mentions.
- **Prompt:** the system prompt gains an "Explain mode" paragraph. Chavruta and ask requests are byte
  for byte as before, so no recording changes. A test holds that against the keys those requests had
  on main before this mode, written out as literal values.
- **It is a question, and says so.** It goes through the same endpoint, so the free quota (decision
  21), the monthly budget (decision 22) and the spend limit hold for it, and it is counted once. A
  free account sees that it costs one question, and how many are left, before anything is asked. The
  messages when it is refused are the ones Ask shows.
- **An explanation is kept.** It is a conversation, so it is in the history, and `GET /api/sugya` names
  the lines this learner has had explained: opening one again, also on another day, asks nothing.
- **One line, one question, also when the connection drops.** The server may finish, count and keep
  an explanation that never reached the learner, and "try again" would ask and count again. So a new
  request to explain a line this learner already has an explanation of is answered with it, before
  the quota is touched. If the first request is still running, the second waits for it (in memory, as
  the app is one process; at most two wait, the rest are told to try again in a moment). "Try again"
  sends the same request, with no word on its cost, and shows why in plain Hebrew, never the
  browser's own error. Only an answer counts as an explanation: after a refusal the line can be asked
  about again. Any other question is held to one answer by its id (§29).
- **One button a line on a phone.** The note, the cards and the chavruta are behind "More" there;
  with four buttons a line the Gemara was hard to see.
- **Not done:** an explanation is written for one learner and is not shared, as an anatomy is. The
  prompt has not been tried on the live model yet, and no evaluation set covers it.

## 26. A written anatomy is a draft until a person checks it, and a person's work is never written over

**Decision:** an anatomy the model wrote (decision 19) is stored as a **draft**. Learners can report
a mistake in any step; the admin sees the reports, corrects the words of a step, and marks the anatomy
**checked against the daf**. The panel says which it is, and who checked it.

- **Why:** the panel already says "not a source", but there was no way to make one become reliable,
  and no way for a learner who saw a mistake to say so. The idea is from
  [talmud.dev](https://github.com/Shaun-Regenbaum/talmud) ("human corrections outrank generated
  results and are never silently overwritten") and [Iyun](https://github.com/Flipper1Zero/Iyun)
  (argument markup labelled "Draft" until a person signs it off).
- **What can be corrected:** a step's move (`kind`), who says it, its title and its explanation.
  Its line, the words it quotes and the commentary it names cannot: those are what code checked
  against the text, and the checks must still hold. Each correction is logged on the row (step,
  field, before, after, who, when).
- **Kept across prompt versions:** a checked anatomy is shown first, then one that was corrected, and
  only then the one the current prompt wrote. A new prompt never replaces a person's work, and is not
  paid to write that amud again; only a draft no one touched gives way to it. The admin can send a
  checked anatomy back to draft: it is shown as a draft, and still counts as one a person worked on
  (who checked it last stays on the row), so it does not vanish after a newer prompt.
- **A report belongs to the map it was sent from.** When a newer prompt's map takes its place, "step
  3" is another step, so the report is no longer listed for the admin, nor counted among the
  learner's 30. It stays in the database.
- **Who:** reports come from any signed-in user, at most 30 waiting at a time, and the same one sent
  twice is kept once. Checking, correcting and dealing with reports are for the admin account (403
  otherwise). Only the admin sees the reports: beside the anatomy, and all of them together on the
  library page (`GET /api/anatomy/reports`), where each opens the step it is about. Who sent one is
  stored, not shown.
- **Schema:** migration 0005 adds `status`, `reviewed_by`, `reviewed_at` and `corrections` to
  `anatomies`, and a table `anatomy_reports`. Existing anatomies become drafts. The way down drops the
  reports and the log of corrections, but not the corrected words.
- **Not done:** the hand-written anatomies are code, reviewed in pull requests, so they have no draft
  state and no report button; a visual editor for the parts and the machine; an answer to the learner
  who reported.

## 27. Reading is open to guests, and closed by default in the code

A learner sends a friend a link to a daf, and the friend sees a sign-in form for an app they know
nothing about, with an invite code they do not have.

**Chosen:**
- **A guest reads; everything else needs an account.** Open: a daf with Rashi and Tosafot, its words in
  the dictionary (§23), its connections, the lists of works and tractates, the Daf Yomi, and an anatomy
  that is already written. Closed: asking, having a line explained (§25), chavruta mode, cards, notes,
  plans, the admin screens, asking for a new anatomy, and reporting or correcting a mistake in one (§26),
  because each one calls the model, writes something down, or is about a person.
- **Closed by default.** One dependency (`gate`) runs before every route and refuses a guest unless the
  route is named in `guests.py`. A route that someone adds and forgets to think about needs an account.
  A test walks all the routes of the app and compares each one with the list, and another adds a route
  that asks for nothing and finds it closed. The alternative, marking the closed routes, fails open.
- **Guest reading never reaches the model.** The test reads every open route with a model that fails the
  test when it is called, and with a database that is compared before and after.
- **A guest can make the server fetch a daf from Sefaria,** so that is what is limited, and not reading:
  120 requests to Sefaria a minute for one address and 300 for all guests together, counted only when a
  request really goes out, so a daf in the cache is free. All requests of an address are held to 300 a
  minute. An IPv6 address counts as its /64. It is the in-memory throttle that sign-in uses (§13).
- **A place has one name, and a word is a whole word.** Every other spelling of a place ("Shabbat 2a:1-3",
  "2a:001") would be another request and another file. So connections are read for a section or a line that
  is there, under the name the app itself has for it, and a guest's word has to be one of the words of the
  passage, not some letters out of it. This holds the places for accounts too. At first only the part
  before the ":" was checked, and any run of letters passed for a word, so a guest could fill the disk.
- **The cache has a size** (`CHAVRUTA_SEFARIA_CACHE_MB`, 2 GB). There is an end to what guests can ask for,
  but it is far more than a small server has room for: a file for each line and each word of the Shas. Past
  the limit, what was not read for the longest time is removed (`cache.py`), and is read from Sefaria again
  when someone opens it. The recordings that the evaluation replays (§10) are kept by the same code with no
  limit, and nothing there is ever removed.
- **Few guests wait for Sefaria at the same time:** 8 over all, 4 from one address. A request holds one of
  the server's 40 threads until Sefaria answers, so on a day that Sefaria hangs one address could stop the
  app for everyone, learners who only read from the library included. The next guest does not queue. The
  answer is `guest_busy`, "try again in a few seconds". The app waits 15 seconds for Sefaria, and not 30. No
  request holds a connection to the database while it waits for Sefaria or for the model, an account's
  neither, because there are 20 of those.
- **A guest learns nothing about the users:** a daf comes without notes and without the lines that anyone
  had explained. An anatomy says whether it was checked against the daf, and when, but the name of who
  checked it goes only to an account, and the reports only to the admin. Who asked for it is told to
  no one. When someone signs out over an open daf, the same things leave the screen with them. A cookie
  that has expired reads as a guest, so an old link does not turn into an error. The answer says that it
  was read that way (`X-Chavruta-Viewer: guest`), because an app that is still open would otherwise show
  the daf without its notes and not say why: it checks the session at once, and says that it ended.
- **What needs an account says so in place,** at the button that was pressed, with one button to sign in.
  The sign-in opens as a dialog over the page, which is not unmounted: the daf, the step, the scroll and
  the open boxes are there after it, with no address to remember and restore, and the focus is on the
  button that was pressed. Back closes the dialog. The alternative, a sign-in page that returns to an
  address, loses the line the guest was on. What was pressed is not done by itself after the sign-in: a
  line explained costs one of the free questions, and that is said before it is asked.
- **The first screen for a guest** is the one of §20 with other words above it and the ready anatomy
  first. It says what this is in three sentences, that reading is free, and what an account adds.
- **A setting turns it off** (`CHAVRUTA_GUEST_READING=false`), and then every route is as closed as it was
  and the first screen is the sign-in.

**Weak points:** the limits are per address and in memory, so a restart clears them, and a whole network
behind one address shares one: a class that opens a daf nobody has read yet, all at once, sees "try again"
until the first of them has it. Accounts have no such limits, and an account that asks for much can still
hold many threads; in a pilot each one belongs to someone who was invited.

## 28. A forgotten password: a one-time link, passed on by hand

There was no way to change a password or to replace a forgotten one. The usual answer is a mail with a
link, but the app sends no mail: it may only reach Sefaria, Hebcal and Claude's API (§11), and asks for no
address.

**Chosen:**
- **The admin makes a link and passes it on** in whatever way they already talk to that person. A pilot is
  a group that knows each other, so the admin is also the one who can tell who is asking. The link works
  once, for 24 hours, and a new one cancels the one before.
- **Only its hash is stored** (`password_resets`, migration 0006), like a session token, so a copy of
  the database holds no link that works. The admin sees the link once, when it is made.
- **The admin's own account gets no link in the app.** A session left open on some computer would otherwise
  be enough to take the account over, with no need for its password, and to keep it after the session ends.
  The answer says where the password is changed (`own_reset_link`).
- **The token is after the `#`** (`/reset#...`). A browser does not send that part, so it is in no access
  log and no Referer header. The page takes it out of the address bar as it reads it, and sends it in
  the body of a POST. The app's own log names the account's number and never the token.
- **The link is used up in one UPDATE** that also checks the time, so two people who hold it cannot both
  use it. A new password that breaks the rules does not use it up.
- **Whatever touches a password locks the account's row first** and looks at it again: a change that was
  sent before a link was used, and is carried out after it, finds that the old password is not right any
  more, and two links issued at the same moment leave one open.
- **A new password ends the other sessions,** by a change, a link or the secret file, and cancels a link
  that is still open. A password written into the file cancels it even when it is the one the account has
  already, because whoever writes it there wants it to be the only way in. Whoever changes their own password stays signed in where they did it, and whoever
  uses a link is signed in with it. Changing needs the current password. Both are throttled, 5 a minute.
- **An operator's command** makes the same link (`python -m chavruta.reset_link admin`), because the one
  who is locked out may be the admin. It needs the server itself, which already holds the database.
- **The passwords in `secrets/` used to be written over the accounts at every start,** which would have
  undone a change made in the app. The account now remembers the configured password it last took
  (`configured_hash`), so a restart changes nothing, and writing another password into the file still
  sets it.
- **Usernames are matched without regard to capitals or spaces around them.** Phones capitalize the first
  letter, and accounts are stored in lowercase, so people were locked out with the right password.

**Not built:** the admin is not told when a link is used, and there is no second factor.

## 29. Every failure has a reason, and the app has the words

A learner saw the server's own English ("wrong username or password"), and when Claude's API was
overloaded, a bare 500.

**Chosen:**
- **The server gives a `reason`, the app gives the sentence.** Every expected failure is answered as
  `{"detail", "reason"}`, the shape the budget already had. `detail` is English for whoever reads the API.
  The frontend goes by `reason` alone (`errors.ts`), in Hebrew and English: what happened, and what to do.
  It never shows `detail`, not even for a reason it does not know. A test reads the reasons out of the
  server's source and fails if the app has no words for one.
- **One place turns a failure into a reason** (`problems.py`): handlers for the exceptions of Claude's API,
  Sefaria, the budget and the rules of a form. A new route that calls the model gets them with no code.
- **Claude's failures are told apart by what the learner can do.** Overloaded, too slow or unreachable: try
  again, with a button. A bad key or no credit: trying again will not help, tell whoever runs the server;
  reading goes on. A request that was refused: word it differently, and the question is put back in the
  box. The operator finds the status and the request id in the log, with anything that looks like a key
  taken out, and without the question.
- **A failed call is not one of the free questions.** It is given back (§21), which is tested for each
  failure, also when the first model call worked and the second did not, and the app says so. What the
  first call cost still counts against the server's monthly budget, because it was paid. A conversation
  that was opened for a question that failed is removed, so trying again does not leave empty ones.
- **An answer can be written and not arrive:** a phone can drop the connection while Claude writes. The
  question was then counted and kept, so sending it again must not ask or count it again. The app gives
  each question an id (`request_id`), and sends the same id when it sends the question again, also when it
  was typed again. The server keeps the id with the question, in the message's own JSON, so it takes no
  migration; for an id that has an answer it returns that answer, a refusal too, before the quota is
  touched. If the first request is still running the second waits for it, as for a line (§25), and past
  two that wait the reason is `still_answering`. The id is the account's own, and is not part of what the
  model is sent. The server settles this alone: the app used to look for a kept explanation by itself
  before asking again, and no longer does. Suggested cards are not kept, so they have no id, and asking
  for them again is another call.
- **Every screen uses the same notice:** a question, a line explained, suggested cards, a new anatomy, the
  dictionary, reports and corrections. Where the cause alone does not say what did not happen ("the
  report was not sent"), that comes first.
- **A question that failed stays on the screen,** and sending it again puts it in its own place.
- **When the session has ended, the sign-in opens by itself** over the screen, from whatever was pressed: a
  question, a note, a card, a report. Once the same person is back it goes on from there, with what was
  typed; if someone else signs in, it does not. That is unlike a guest (§27), who has not yet said yes to
  anything. The screen stays also on a server that is closed to guests, where it used to give way to the
  sign-in page and take a half-written question with it. Closing the dialog leaves the message with its
  button, and a line above the page.
- **A session that ended with nobody pressing anything hides what is personal.** The app looks when the tab
  is in view again, and every five minutes while it is, and by then someone else may be at a shared
  computer. The daf stays, since anyone may read it. Notes, conversations, cards, plans, explained lines and
  whatever was being written are hidden, not thrown away, and are back once the same person signs in. What
  was just refused stays in view behind the sign-in, or it could not be seen what it goes on with; it is
  hidden too at the next look.
- **Another tab can sign someone else in,** since the tabs of a browser share the cookie. The app finds out
  when the first tab is in view again, and starts it anew for that account: its notes, its plan, no
  conversation or chavruta of the one before.
- **No connection is a reason too** (`offline`), given by the app itself. While the server cannot be
  reached, a line above the page says so, and what is open stays open.
- **A form's error names the field, never the value,** because the value may be a password. FastAPI's own
  answer repeats the input.

## 30. A daf is typed, and the app reads it where the learner is

A daf was chosen from two long lists: 37 tractates, then up to 350 amudim. Someone who learns knows the
place by heart and wants to say it: "ב״מ כא".

**Chosen:**
- **Read in the browser, from the list the app already loads** (`jump.ts`, over `/api/shas`). It is
  instant, a guest has it, and nothing is sent.
- **As it is written by hand:** with or without geresh and gershayim, "דף", "ע״ב", "עמוד ב", a dot or a
  colon for the side, also inside a citation ("(ברכות לז:)."), Hebrew or English, numerals in either. Any
  beginning of a tractate's name is enough. Abbreviations are only the ones in common use, listed in one
  table. What fits two tractates offers both.
- **A daf typed without its tractate is read in the one on the page.** With its side it comes first, before
  the names it could begin: "נד ע״ב" in Shabbat is Shabbat 54b, and Nedarim 72a is offered after it. Only
  a whole name comes before it: "עז ב" is Avodah Zarah 2, and daf 77 of the page is offered beside it.
- **It never guesses a daf.** With no side it offers both sides. A daf the tractate does not have gets a
  sentence with its first and last amud. For a name the list does not have it says that it did not find
  such a tractate here, and not that there is none: שקלים, מידות and קינים are tractates, and are not in
  the app.
- **An empty field offers today's daf.** The two lists stay under the field, for whoever would rather look.
- **One set of names** (`names.ts`) for the library, the Bavli and the books their links lead to, and one
  function that writes a reference as a Hebrew reader says it (`places.ts`). A backend test holds it to
  the corpus and to `shas.json`. A book with no Hebrew name there keeps its English reference.

**Rejected:** a search endpoint. It would send a request for every letter, and be slow on a phone with a
poor connection.

## 31. The size of the text and light or dark are settled before the first paint

**Chosen:**
- **Four sizes, for everything that is learned** (Gemara, translation, commentaries, notes, cards, the
  steps of an anatomy) and not for the buttons around it. One CSS factor, `--read`.
- **One tap from the daf,** in the bar that stays over it, with light, dark or "same as device".
- **Kept on the device** and read by a small file of its own (`public/display.js`) before the page is
  drawn, so nothing jumps. It is a file and not an inline script because the security policy allows no
  inline scripts.
- **Changing the size keeps the line** that was being read where it is.

**Checked** by the widths of the font's letters, with no browser: at the largest size on 390 px no word of
the texts in the repository is wider than its column. Anything longer breaks instead of widening the page.

## 32. Notes: found by their place, changed where they stand, deleted with a way back

**Chosen:**
- **Grouped by tractate and daf,** in the order of the books and of the page, with Hebrew names. The box
  finds a note by its words or its place, written as a daf is written.
- **Deleting asks nothing and can be undone.** The row stays, with "bring it back", until the page is
  left. A question before every deletion teaches people to press yes, and a message that disappears after
  a few seconds runs out on whoever reads slowly or uses a screen reader. The screen keeps the deleted
  notes, not the row (`notes.ts`), so searching, saving another note or reading the daf again leaves them
  as they are.
- **A note does not leave while its text is open,** whatever is searched for: what is being written is
  never lost to a search. Once it is saved it stays until the search is typed again.
- **A lost answer is not a second note.** The app names each note it writes, as it does a question (§29),
  and sends it again under the same name (`notes.request_id`, migration 0008). The server then answers with
  the note it already wrote. A deletion that is tried again and finds no such note is a deletion.
- **A note opens the daf at its line** (`/daf/Berakhot_37b:5`), and Back returns to the same search. What
  fills in above the line while the page loads does not push it away, until the learner's first touch.
  The search is kept in the browser's history with whose it is, so Back never shows it to someone else.

**Weak points:** the note is really deleted, and bringing it back writes it again, so it gets a new number
and today's date. The list holds up to 2,000 notes.

## 33. A review card from a step of the anatomy, in the step's own words

**Chosen:**
- **No model.** The front is the step's title, its speaker and its move, and a question fixed for that
  type of move ("מה הקושיא?", §24). The back is its explanation and the words it quotes from the daf, with
  their place. A quotation is never cut. The learner can change both before saving. A move with no type
  (§24) is asked about in words that are true of any step, "מה נאמר כאן?", and so are two terms that their
  type's question does not fit: a possibility is not the question it is weighed in, and a teiku is no
  conclusion.
- **The ordinary cards and schedule,** with one new column, `cards.step` (migration 0007). The card's
  reference is the step's line, so it has a place on the page even without its anatomy.
- **A step is saved once** for each learner. The database holds that, so two open tabs cannot save it
  twice. The step says that it is saved, and can be let go of there.
- **The card says what its words are worth.** From an anatomy Claude wrote, it says "from a draft" until a
  person has checked the anatomy (§26). That is read when the card is shown and not stored with it. A step
  that was corrected after it was saved leaves the card as it is, in the learner's words, and the card says
  that the step has changed.

**Weak points:** a card holds the number of the step. If an anatomy is written again with other steps, the
card opens the same amud at that number, which may be another step; it does say that something changed.
Taking a step out of the review forgets its schedule.

## 34. A privacy policy and terms, and code that does what they say

**Chosen:**
- **The approved words, as they are,** in one file (`frontend/src/legal.ts`), in Hebrew only. A
  translation would be a second text to approve, so the English app shows the Hebrew one and says so.
- **What the texts leave open is on the server, not here.** The date, the business number, the postal
  address and the server's company are settings (`CHAVRUTA_LEGAL_*`), read from `GET /api/legal`. The
  repository is public. The pilot does not start without them, so a page with a hole cannot go up.
- **Off by default.** Someone who runs the app at home has no policy to show, and nothing of theirs is
  deleted for being unused.
- **Pages of their own,** open without an account and on Shabbat. Links open them in a new tab, so a form
  that is half filled in stays.
- **Consent is a box that starts empty, and the server refuses to open an account without it.** It is not
  stored: with the policy on there is no other way to have an account, so the day the account was opened
  is the day of the consent.
- **12 months without a sign-in deletes an account,** with everything in it (`deletion.py`, once a day).
  What counts is giving the password, or choosing a new one from a link. A session lasts 12 hours, so
  whoever uses the app signs in again and again. Accounts from before the change count from the day of
  the change (migration 0009): nobody knows when they last signed in, and the mistake is on the side of
  keeping. The built-in accounts, admins and active subscribers are never deleted this way.
- **The same statement looks and deletes,** so an account whose owner signs in at that moment is either
  kept or was gone before, never half deleted.
- **Two buttons:** a conversation, after a question, and the account, with its password. Unlike a note
  (§32) neither can be brought back.
- **Logs go to the system's journal,** which deletes by age. Docker's own files are limited by size only.
  Files hold a day each and go after 29, so no line is older than 30.
- **Backups are deleted a little before 14 days,** since the check runs once a day.

**Weak points:**
- Nobody is told before an inactive account is deleted: the app has no address of theirs.
- An announcement (§35) reaches whoever opens the app, and nobody else, for the same reason.
- The journal's setting is for the whole server. That is right for a server of its own, which the pilot
  asks for.
- If the daily backup keeps failing, the last good one is kept past its time, so that there is one.

## 35. Announcements inside the app

**Chosen:**
- **The admin writes them on the library page,** and they show at the top of every screen, to guests too.
  The policy and the terms promise an announcement of an important change, and one 14 days before the app
  closes. A setting on the server would need whoever runs it to sign in there and start it again.
- **A closing is announced by its day, and the server refuses a day that is less than 14 days away.** The
  promise is kept by the code and not by counting.
- **A change goes away once it is read, a closing does not.** What was read is remembered in the browser,
  for each account, so the next person at a shared computer still sees it.
- **They come with `/api/status`,** which every open app asks each minute. No second request, and a tab
  that was left open shows a new one within a minute.
- **One that was taken down is kept in the database,** with when it was up: that is how to know what was
  announced, and when.

**Weak points:**
- It reaches only whoever opens the app. There are no addresses to write to, by choice (§34).
- Nothing closes the app on the day of the closing. The admin does.
- `/api/status` now reads the database. While the database is down the app says that it is starting,
  where before it opened and every request failed.
- The words are shown as they were written, in one language.

## 36. The pilot on a computer at home, behind a Cloudflare Tunnel

**Chosen:**
- **A third compose file, on top of the pilot's.** What a pilot promises (the invite code, the budget, the
  policy, the deletion) stays in one place, and only the way in changes.
- **A tunnel and not an open port.** It needs nothing from the router or the internet provider, and the
  home's address is not in the DNS. The price is that Cloudflare opens the traffic, so it has to be named
  in the privacy policy.
- **Caddy stays, inside.** nginx still believes one address about who the visitor is, and the check of the
  log setting and the HSTS header stay where they were. Caddy takes the visitor's address from
  `CF-Connecting-IP`: Cloudflare writes that one itself, and passes on `X-Forwarded-For` with whatever the
  visitor put in it. No port is published, so nobody else can send the header.
- **The search is timed before anything is bought.** `evaluation latency` now uses the snapshot and the
  vectors that ship in the image, so it runs with no database, key, domain or network.
- **A second disk for the backups,** in the same script that makes them, so the 14 days hold there too. A
  disk that is not mounted looks like an empty folder on the first disk. The script compares the two, and
  says that there is no second copy.

**Weak points:**
- One laptop and one home connection: when either is down, so is the app.
- Cloudflare waits 125 seconds for an answer, and our own proxy waits 300. A longer answer is kept, and
  comes when the question is sent again.
- The second disk is in the same home. It holds people's conversations, and it is not encrypted.
- Two of Cloudflare's features would make the policy untrue (a cookie, and counting visits). They are
  switched off by hand, in its dashboard; the page's own content policy blocks the counting script anyway.
- CI has no Cloudflare account. It sends the requests a tunnel would send, and checks that `cloudflared`
  reads the token, but the first real connection is on the laptop.
