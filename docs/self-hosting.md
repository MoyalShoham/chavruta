# Self-hosting chavruta

This guide is for running your own copy: on your laptop, on a home server, or on a small VPS for a
household or a study group. It is written from what the code needs today. If something here does
not match what you see, please [open an issue](https://github.com/MoyalShoham/chavruta/issues/new/choose).

There are two ways to run it:

- **[With Docker Compose](#with-docker-compose)** (recommended). One command brings up PostgreSQL
  with pgvector, runs the migrations, loads the library and starts the API and the web app.
- **[Without Docker](#without-docker)**, for development or if you already run PostgreSQL.

## What you need

| | Minimum | Notes |
|---|---|---|
| Docker | Docker Engine 24+ with the Compose plugin (`docker compose`) | Compose's `env_file` with `required: false` needs Compose 2.24 or newer. |
| Memory | 4 GB free for the API container (its `mem_limit`), plus PostgreSQL | The embedder and the 568M-parameter reranker are loaded in memory. |
| Disk | About 10 GB | The backend image holds about 3 GB of model weights; the database grows with use, and so does the Sefaria cache, up to `CHAVRUTA_SEFARIA_CACHE_MB`. |
| CPU / GPU | Any x86-64 or ARM64 CPU works | On a CPU, a question takes a few seconds before the model starts answering (3 s on a 20-core desktop). The Docker image uses CPU PyTorch; see [Performance](#performance). |
| Network | Outbound HTTPS to `sefaria.org`, `hebcal.com` and `api.anthropic.com` | The backend refuses every other host. Hugging Face is reached only when the image is built. |
| Anthropic API key | Optional | Without one, recorded answers to the sample questions are replayed. Live answers, the Sefaria lookup and generated anatomies need one. |

## With Docker Compose

```bash
git clone https://github.com/MoyalShoham/chavruta.git
cd chavruta
cp .env.example .env        # optional: edit it now or later
docker compose up --build
```

What happens on the first run, in order (all services are in [`docker-compose.yml`](../docker-compose.yml)):

1. **`secrets`** writes three random passwords into `./secrets/`: `db_password`,
   `learner_password` and `admin_password`. Existing files are never overwritten.
2. **`db`** starts PostgreSQL 17 with pgvector (`pgvector/pgvector:pg17`). Its data is in the
   `pgdata` volume.
3. **`migrate`** runs `alembic upgrade head`, which also runs `CREATE EXTENSION vector`.
4. **`ingest`** loads the library from the snapshot in `backend/corpus/` with its precomputed
   vectors, so nothing is embedded and Sefaria is not crawled. It also surveys the license of every
   version Sefaria has, for the dashboard; if Sefaria is unreachable it skips that and goes on.
5. **`api`** (FastAPI, uvicorn) starts once ingest has finished.
6. **`web`** (nginx serving the React build) is up at once on
   [http://localhost:3200](http://localhost:3200) and says the library is loading until the API
   answers.

The first `--build` downloads about 3 GB of model weights from Hugging Face into the image. Later
starts take seconds to a minute.

Reading a daf needs no account. To ask questions and keep notes, sign in as `learner`, or as `admin`
for the library dashboard and the list of accounts:

```bash
cat secrets/learner_password
cat secrets/admin_password
```

To run it in the background, use `docker compose up -d --build`, and `docker compose logs -f api`
to follow the API.

### Configuration

Put settings in `.env` next to `docker-compose.yml`. Every setting is optional. Settings are read
by [`backend/src/chavruta/config.py`](../backend/src/chavruta/config.py) with the prefix
`CHAVRUTA_`.

**Answers and the model**

| Variable | Default | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | unset | Your Anthropic API key. Needed for `live` and `record` modes. |
| `CHAVRUTA_LLM_MODE` | `replay` | `replay` answers only questions whose model responses are recorded in `backend/eval/recordings/llm` (the sample questions). `live` calls the API. `record` calls the API and saves each response as a new recording. |
| `CHAVRUTA_SEFARIA_LOOKUP` | `true` | Look up texts outside the library on Sefaria. Needs the key, since the planner is a model call. `false` answers from the library only. |
| `CHAVRUTA_SEFARIA_CACHE_MB` | `2048` | How much disk Sefaria's answers may take, in megabytes. Past it, the ones that were not read for the longest time are removed, and read again when they are asked for. |
| `CHAVRUTA_LLM_CALLS_PER_HOUR` | `60` | Model calls allowed per account per hour: a spend limit. |
| `CHAVRUTA_LLM_CALLS_PER_DAY` | `300` | The same, per day. |

**Library and answering**

| Variable | Default | What it does |
|---|---|---|
| `CHAVRUTA_CORPUS` | `full` | `full` loads all 23,507 passages. `demo` loads a smaller library (Berakhot 2a–13a, Deuteronomy, the laws of Shema), which starts faster. Read by the `ingest` service. |
| `CHAVRUTA_STRICTNESS` | `balanced` | How strict the scope filter is: `strict`, `balanced` or `lenient`. The admin can change it in the dashboard, and that choice wins and is kept across restarts. |
| `CHAVRUTA_RELEVANCE_THRESHOLD` | `0.05` | The reranker score below which a source is not relevant enough to answer from. Chosen on the dev set; change it only if you re-measure. |
| `CHAVRUTA_RERANK_TOP` | `20` | Candidates the reranker scores per question. Higher is slightly better and slower. |
| `CHAVRUTA_DEVICE` | auto | `cpu`, `cuda` or `mps`. Auto picks CUDA, then MPS, then CPU. |

**Shabbat and Yom Tov.** The app closes from candle lighting to havdalah, by the API, at a location
looked up on [Hebcal](https://www.hebcal.com/home/195/jewish-calendar-rest-api). The default is
Jerusalem. Set your own location so the times are right where your learners are:

| Variable | Default | What it does |
|---|---|---|
| `CHAVRUTA_GEONAMEID` | `281184` (Jerusalem) | A [GeoNames](https://www.geonames.org/) id for your city. |
| `CHAVRUTA_ISRAEL` | `true` | `true` for the Israeli Yom Tov schedule, `false` for the diaspora one. |
| `CHAVRUTA_TIMEZONE` | `Asia/Jerusalem` | An IANA time zone, such as `America/New_York`. |
| `CHAVRUTA_CLOSING` | `auto` | `auto` follows Hebcal. `closed` shows the closed screen (for testing). There is deliberately no "always open" setting. |

**Accounts and the web server**

| Variable | Default | What it does |
|---|---|---|
| `CHAVRUTA_SECRETS_DIR` | `./secrets` | Where the generated passwords are kept. |
| `CHAVRUTA_WEB_PORT` | `3200` | The port the web app listens on, on `127.0.0.1` only. |
| `CHAVRUTA_SESSION_HOURS` | `12` | How long a sign-in lasts. |
| `CHAVRUTA_GUEST_READING` | `true` | Anyone who can reach the app reads without an account: any daf with Rashi and Tosafot, its words in the dictionary, its connections, the Daf Yomi, and an anatomy already written. Never the model, and nothing personal. `false` asks for a sign-in on every screen. See [Reading without an account](#reading-without-an-account). |
| `CHAVRUTA_SECURE_COOKIES` | `false` | Set to `true` when the app is served over HTTPS. |
| `CHAVRUTA_API_DOCS` | `false` | `true` serves the description of the API at `/api/openapi.json` and FastAPI's interactive page at `/api/docs`, to accounts and not to guests. The page loads its scripts from a CDN, which the bundled nginx does not allow, so it opens only straight from the API. |

The passwords cannot be weak: the API refuses to start with a password shorter than 10 characters
or a placeholder such as `change-me`. To set your own, write it into `secrets/learner_password` or
`secrets/admin_password` before the first run, or replace the file and restart the `api` service
(`docker compose restart api`). That ends the account's sessions. See also [Passwords](#passwords).

After you change `.env`, apply it with `docker compose up -d`.

### Reading without an account

A link to a daf, such as `/daf/Berakhot_37b?step=3`, opens for anyone who can reach the app. A guest
reads any daf with Rashi and Tosafot, opens its words in the dictionary, and sees its connections, the
Daf Yomi, and the anatomies that are already written, with their machine and steps. Asking, having a line
explained, chavruta mode, notes, cards, plans, asking for a new anatomy and reporting a mistake in one say
in place that they need an account, and the sign-in opens over the page, so the guest is back at the same
line afterwards.

- **It costs nothing.** No route that is open to guests can reach the model or write to the database. A
  daf outside the library, like a word in the dictionary, is read from Sefaria once and then served from
  the cache on disk.
- **It is limited per address:** 300 requests a minute, of which 120 may be sent on to Sefaria, and 300
  a minute to Sefaria for all guests together. When Sefaria is slow, 8 guests may wait for it at a time, 4
  from one address, and the others are asked to try again, so that the app stays free for everyone. The
  limits are kept in memory. They count the address
  that nginx reports, so set `CHAVRUTA_PROXY` if you run behind a proxy of your own (below).
- **It says nothing about your users:** no names, no notes, not who asked for an anatomy or who checked
  it. Signed-in learners do see the name of the admin who checked an anatomy.
- **Shabbat and Yom Tov** close it to guests as to everyone.

To turn it off, set `CHAVRUTA_GUEST_READING=false` and run `docker compose up -d`.

### Passwords

- **Changing your own:** the person icon at the top, then "Change password". It needs the current
  password, and every other device has to sign in again.
- **Someone forgot theirs:** sign in as `admin`, open Library, then Accounts, and make a link for that
  person. Send it to them any way you like; the app sends no mail. It opens a page where they choose a
  new password, works once, for 24 hours, and is shown to you only when you make it. A new link cancels
  the one before. Send it straight to its owner: whoever holds it can choose the password. There is no
  such button for the admin's own account: a session left open somewhere would be enough to take it.
- **The admin is the one locked out:** make the same link on the server.

  ```bash
  docker compose exec api python -m chavruta.reset_link admin
  ```

  It works for any account. Without Docker, run `uv run python -m chavruta.reset_link admin` in
  `backend/`, with the same settings as the API. The address in the link is taken from `CHAVRUTA_HOST`;
  give another one with `--url`.
- **The files in `secrets/`** hold the passwords `learner` and `admin` start with. A password changed in
  the app stays changed when the server restarts; the file then holds the old one. Writing a new
  password into the file and restarting `api` sets it again, whatever was chosen in the app. It also ends
  the account's sessions and cancels a link that is still open, so this is what to do if someone else may
  have had the password.

### Serving it beyond your own machine

Out of the box the app is reachable only from the machine it runs on: the port is bound to
`127.0.0.1`, and nginx drops requests whose host name is not `localhost` or `127.0.0.1` (a defense
against DNS rebinding). To serve it to a few people you invite, use the ready-made setup in
[A closed pilot](#a-closed-pilot). To do it your own way, under a domain name:

1. **Put HTTPS in front of it.** Run a reverse proxy on the same machine, such as Caddy or nginx,
   that terminates TLS and forwards to `http://127.0.0.1:3200`. With Caddy, the whole
   configuration is:

   ```
   chavruta.example.org {
       reverse_proxy 127.0.0.1:3200
   }
   ```

2. **Allow your host name.** Add `CHAVRUTA_HOST=chavruta.example.org` to `.env`.

3. **Mark cookies secure.** Add `CHAVRUTA_SECURE_COOKIES=true` to `.env` and run
   `docker compose up -d`.

4. **Know the limits before you open it to strangers.** By default there are two accounts,
   `learner` and `admin`, and everyone who uses the app shares the learner account and its notes,
   cards and plans. With `CHAVRUTA_SIGNUP=true` anyone may open an account of their own, with a
   username and a password; there is no email, SSO or MFA yet, and a forgotten password is reset with
   a link that you make ([Passwords](#passwords)). Reading is open to anyone who finds the address
   ([Reading without an account](#reading-without-an-account)). Model calls cost money: to open it to
   the public, turn on subscriptions (below).

### Subscriptions

Reading is cheap to serve; the model is what costs. With `CHAVRUTA_BILLING=true`:

| | Free account | Subscriber (and the admin) |
|---|---|---|
| Every daf, with Rashi, Tosafot and its connections | yes | yes |
| The hand-drawn anatomies, and every anatomy already written | yes | yes |
| A word of the daf in the dictionary | yes | yes |
| Questions, chavruta mode, a line explained, card suggestions | `CHAVRUTA_FREE_CALLS_PER_DAY` (3) a day, `CHAVRUTA_FREE_CALLS_PER_MONTH` (20) a month | up to the spend limit, `CHAVRUTA_LLM_CALLS_PER_HOUR` / `_PER_DAY` |
| Mapping a new sugya (about $0.15 each) | no | yes |

The free quota is counted in the database, by day in `CHAVRUTA_TIMEZONE`; a call that fails is not
counted. The admin can give an account a plan by hand:

```bash
curl -X POST https://chavruta.example.org/api/accounts/USERNAME/plan \
  -H 'X-Chavruta-Client: admin' -H 'Content-Type: application/json' \
  -b 'chavruta_session=…' -d '{"plan": "pro"}'
```

**Payments** go through [Paddle Billing](https://www.paddle.com/billing), a merchant of record: it
charges the card, collects VAT and pays out to an Israeli bank account. (Stripe does not open
accounts for Israeli businesses, and Lemon Squeezy takes no new sellers and closes in March 2027.)
The app never sees a card. To set it up, in a Paddle sandbox account first:

1. Create a product with a monthly price, and copy the price id (`pri_…`) to
   `CHAVRUTA_PADDLE_PRICE_ID`.
2. Under Developer tools, create an API key (`CHAVRUTA_PADDLE_API_KEY`) and a client-side token
   (`CHAVRUTA_PADDLE_CLIENT_TOKEN`).
3. Under Checkout settings, set the default payment link to `https://your-domain/pay.html`, and
   approve your domain.
4. Under Notifications, add a destination `https://your-domain/api/billing/paddle` for the
   `subscription.*` events, and copy its secret key to `CHAVRUTA_PADDLE_WEBHOOK_SECRET`.
5. Set `CHAVRUTA_BILLING=true` and `docker compose up -d`. Subscribe with a
   [test card](https://developer.paddle.com/concepts/payment-methods/credit-debit-card#test-payment-method);
   the account's plan turns to `pro` when the webhook arrives. When it works, switch to a live
   account's keys and set `CHAVRUTA_PADDLE_SANDBOX=false`.

The webhook is checked against its signature and its time before anything in it is read, and is
answered on Shabbat too (it is Paddle's request, not a learner's). Each secret can also be given as a
file, as `CHAVRUTA_PADDLE_API_KEY_FILE` and `CHAVRUTA_PADDLE_WEBHOOK_SECRET_FILE`.

Login throttling is per client address, which nginx takes from the connection. Behind another
reverse proxy, every client arrives from that proxy's address, so failed sign-ins by one person
also slow down the others. If that matters to you, set `CHAVRUTA_PROXY` on the `web` service to your
proxy's address as nginx sees it, and nginx takes the client from its `X-Forwarded-For`; the pilot
setup below does.

### A closed pilot

[`docker-compose.pilot.yml`](../docker-compose.pilot.yml) adds what a small group on a public server
needs, on top of the usual stack:

- **HTTPS** for your domain: Caddy gets and renews the certificate by itself.
- **Invite only:** opening an account needs `CHAVRUTA_SIGNUP_CODE`. Reading does not, so a learner can
  send a friend a link to a daf; `CHAVRUTA_GUEST_READING=false` closes that too.
- **The free quota for every account, and no payments:** billing is on with no Paddle keys, so the
  quota above holds, mapping a new sugya is left to the admin, and the subscribe button says that
  subscriptions open soon. (With billing off, every account could use the model freely.)
- **A monthly budget for the model, over all accounts:** at `CHAVRUTA_MODEL_BUDGET_PER_MONTH` dollars,
  questions stop until the next month, and reading goes on.
- **A privacy policy and terms of use** at `/privacy` and `/terms`, linked from every screen, with the
  consent that opening an account takes. (`CHAVRUTA_LEGAL` turns this on; without it a server has none of
  the three.) They are written for the pilot of this repository's owner. To run one of your own, write
  your own in `frontend/src/legal.ts`.
- **What the policy says is deleted, is:** an account that nobody signed in to for 12 months, with
  everything in it, and server logs after 30 days.
- **A backup of the database every day** in `./backups`, each kept for less than 14 days.

You need a server with Docker, at least 8 GB of memory and 40 GB of disk, ports 80 and 443 open, and a
domain whose DNS A record points to it. The answers are written by Claude's API, but the search that
finds their sources runs on the server's CPU, so more cores mean shorter waits
([Performance](#performance)).

```bash
git clone https://github.com/MoyalShoham/chavruta && cd chavruta
# the system's log, where the containers write too, keeps nothing for more than 30 days
sudo install -D -m 644 deploy/journald-chavruta.conf /etc/systemd/journald.conf.d/chavruta.conf
sudo systemctl restart systemd-journald
cp deploy/pilot.env.example .env && chmod 600 .env
nano .env                     # each value is explained there
docker compose up -d --build  # `.env` names both compose files
```

Four of the values fill in the policy and the terms: the date, the business number, an address for
letters and the server's company. They are shown on public pages, but they are written only in `.env` on
the server, never in the repository. The pilot does not start without them, nor without the log setting
above.

Make a key for this server alone, in a workspace of its own in the
[Claude Console](https://platform.claude.com/), with a spend limit there a little above the budget: the
app adds up the calls that answered, and the Console's limit holds whatever happens in the app.

To see what the model cost this month, in dollars:

```bash
docker compose exec db psql -U chavruta -c \
  "select sum(micro_usd) / 1e6 as usd from model_spend where day >= date_trunc('month', now())"
```

Learners can report a mistake in an anatomy that Claude wrote. Sign in as `admin` and open the library
page (ספרייה) to see the reports; each opens the step it is about, where you can correct its words and
mark the anatomy as checked.

On the same page you can announce a change, or the day the app closes, to everyone who opens it. The terms
promise 14 days before a closing, so an earlier day is refused. An announcement stays until you take it
down there, and closing the app on that day is up to you.

Someone who forgot their password asks you for a [one-time link](#passwords).

The backups are on the same disk as the database, so one broken disk takes both. Give them a second one:
set `CHAVRUTA_BACKUP_COPY` to a folder on another disk, and each backup is copied there and deleted there
at the same age. `docker compose logs backup` says `NO SECOND COPY` when that disk is not mounted; mount
it and run `docker compose restart backup`. Or copy them elsewhere now and then (`scp`), or turn on your
provider's backups. The policy says that what was deleted leaves the backups within 14 days, so copies
you make yourself must not be kept for longer either. A restored backup also brings back what was deleted
since it was made: delete again the accounts whose owners had asked for it. (Inactive ones go by
themselves.) To restore one, stop the API, load it, and start again; it replaces what
is in the database:

```bash
docker compose stop api
gzip -dc backups/chavruta-YYYY-MM-DD.sql.gz | docker compose exec -T db psql -q -U chavruta chavruta
docker compose up -d
```

### On a computer at home

An old laptop can be the server. [`docker-compose.tunnel.yml`](../docker-compose.tunnel.yml) goes on top
of the pilot and replaces the open ports with a
[Cloudflare Tunnel](https://developers.cloudflare.com/tunnel/): the laptop calls out to Cloudflare, and
visitors come in through that connection. Nothing is opened in the router, and it works when the home's
address changes.

**1. The computer.** 8 GB of memory, 40 GB of disk, [Ubuntu Server](https://ubuntu.com/download/server)
and [Docker](https://docs.docker.com/engine/install/ubuntu/). A laptop sleeps when its lid is closed,
unless told otherwise:

```bash
sudo mkdir -p /etc/systemd/logind.conf.d
printf '[Login]\nHandleLidSwitch=ignore\n' | sudo tee /etc/systemd/logind.conf.d/lid.conf
sudo systemctl restart systemd-logind
```

**2. Is it fast enough?** Find out before you buy a domain or open an account: this needs no domain, no
key and no `.env`. It runs the search on ten questions from the evaluation and prints how long each waited
for its sources, before Claude starts to write.

```bash
git clone https://github.com/MoyalShoham/chavruta && cd chavruta
sudo docker compose build api   # downloads a few GB
sudo docker compose run --rm --no-deps api python -m chavruta.evaluation latency --depths 20
```

Look at the median. A question that also looks things up on Sefaria is ranked twice, so it waits about
twice that. Cloudflare gives up on an answer that has not come within
[125 seconds](https://developers.cloudflare.com/fundamentals/reference/connection-limits/), and Claude's
writing is inside them too. The app then says that the question is still being answered, and asking again
brings the answer that was kept.

**3. The domain and the tunnel.** In Cloudflare's dashboard:

1. [Add the domain](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/) on the Free plan,
   and give the company you bought it from the two nameservers that Cloudflare shows.
2. Under Networking > Tunnels, [create a tunnel](https://developers.cloudflare.com/tunnel/get-started/).
   Of the command it shows you need only the token, the long string at its end. Whoever has the token can
   receive your visitors, so it goes in `.env` and nowhere else.
3. Add a route to it, of the type Published application: your domain, and the service `http://caddy:80`.
4. The policy says that there is one cookie and that visits are not counted. Cloudflare can add both, so
   leave Bot Fight Mode off (it sets a cookie) and disable Web Analytics for the domain.

**4. The pilot,** as above, with these two lines in `.env`:

```bash
COMPOSE_FILE=docker-compose.yml:docker-compose.pilot.yml:docker-compose.tunnel.yml
CHAVRUTA_TUNNEL_TOKEN=...
```

The policy's line about the server's company says that the app, the data and the backups are with it. At
home they are with you, and Cloudflare passes the traffic, so change that line in
`frontend/src/legal.ts` before anyone is let in.

While the laptop is off or offline, visitors get an error page of Cloudflare's. `docker compose pull`
followed by `docker compose up -d` brings a newer `cloudflared`, now and then.

### Updating

```bash
git pull
docker compose up -d --build
```

`migrate` runs on every start and applies any new migration. `ingest` runs on every start too, and
only adds passages that are not in the database yet.

### Backups

What is worth keeping:

- **The database** (accounts, conversations, notes, cards, plans, generated anatomies):
  ```bash
  docker compose exec db sh -c 'pg_dump -U chavruta chavruta' > chavruta-$(date +%F).sql
  ```
- **`./secrets/`**, or you will need new passwords.
- **The `data` volume** holds caches (Sefaria responses, the Hebcal schedule) and the admin's
  strictness choice. It can be rebuilt; losing it only costs refetching.

To restore into a fresh install, start the stack once so the database exists, then:

```bash
docker compose exec -T db psql -U chavruta chavruta < chavruta-YYYY-MM-DD.sql
```

### Starting over

```bash
docker compose down -v      # removes the database and the data volume
rm -rf secrets              # on Linux, the files belong to root: use sudo, or see scripts/smoke.sh
```

## Without Docker

You need Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 22, and PostgreSQL with the
[pgvector](https://github.com/pgvector/pgvector) extension (0.5 or newer, for HNSW indexes).

### 1. The database

```bash
createuser chavruta --pwprompt
createdb chavruta --owner chavruta
```

The first migration runs `CREATE EXTENSION IF NOT EXISTS vector`. If the `chavruta` role is not
allowed to create extensions, create it once as a superuser:

```bash
psql -d chavruta -c 'CREATE EXTENSION IF NOT EXISTS vector'
```

### 2. The backend

```bash
cd backend
uv sync --extra ml

export CHAVRUTA_DATABASE_URL='postgresql+psycopg://chavruta:YOUR_DB_PASSWORD@localhost:5432/chavruta'
export CHAVRUTA_LEARNER_PASSWORD='at-least-10-characters'
export CHAVRUTA_ADMIN_PASSWORD='another-10-characters'
# optional: export ANTHROPIC_API_KEY=... CHAVRUTA_LLM_MODE=live
# (or put all of these in the repository's .env, which the backend reads)

uv run python -m chavruta.fetch_models --chosen --reranker   # once: the model weights
uv run alembic upgrade head
uv run python -m chavruta.ingest --preset demo --from-file corpus/chunks.jsonl.gz
uv run uvicorn --factory chavruta.app:make --port 8000
```

Notes:

- Fetch the model weights first. The running app allows outbound connections only to Sefaria,
  Hebcal and the Anthropic API, so it cannot download them itself.
- Outside Docker, `ingest` defaults to the `demo` library. Use `--preset full` for the whole one.
- Instead of `..._PASSWORD`, you can point `CHAVRUTA_LEARNER_PASSWORD_FILE`,
  `CHAVRUTA_ADMIN_PASSWORD_FILE` and `CHAVRUTA_DB_PASSWORD_FILE` at files.
- The backend reads the `.env` at the root of the repository by itself, so the variables above can
  go there instead of being exported. A variable already set in the shell wins over `.env`.

### 3. The frontend

```bash
cd frontend
npm ci
npm run dev        # http://localhost:5173, with /api proxied to http://localhost:8000
```

Set `CHAVRUTA_API` to proxy to another address. For a production build, `npm run build` writes
static files into `frontend/dist/`; serve them with any web server that sends `/api/` to the
backend, as [`frontend/nginx.conf`](../frontend/nginx.conf) does.

## Performance

The slow step is the cross-encoder reranker (`BAAI/bge-reranker-v2-m3`), which scores 20 passages
per question. Measured times, from question to reranked sources: 0.14 s on a desktop GPU, about
3 s on a 20-core desktop CPU, and more on a small VPS. To time it on yours, see
[On a computer at home](#on-a-computer-at-home). The Docker image installs CPU PyTorch. For
a GPU, run the backend [without Docker](#without-docker), where uv installs the CUDA wheels on
Windows and MPS works on macOS, or adapt `backend/Dockerfile` to a CUDA base image.

## Troubleshooting

| What you see | Why, and what to do |
|---|---|
| The page keeps saying the library is loading | The API has not started yet. Run `docker compose logs -f ingest api`. On a first run, ingest takes a few minutes. |
| `CHAVRUTA_LEARNER_PASSWORD (or _FILE) must be set (10+ characters)` | The password file is missing, empty, too short or a placeholder. Check `./secrets/`. |
| The API container restarts, or is killed | It is probably out of memory. It needs about 4 GB. |
| The sample questions answer, but your own questions do not | You are in `replay` mode, which answers only recorded questions. Add `ANTHROPIC_API_KEY` and set `CHAVRUTA_LLM_MODE=live`. |
| "Map this sugya" says the server is not connected to Claude | It needs the API key and `CHAVRUTA_LLM_MODE=live`. |
| Learners are told that the server's connection to Claude is not working | The key is missing, wrong, or out of credit. `docker compose logs api` has a line that starts with `Claude's API did not` and says which, with the request id. |
| Learners are told that Claude is overloaded, or did not answer in time | It is on Claude's side, or your key's rate limit. The same log line has the status. A question that failed is not counted against the free quota. |
| A guest is told that many dapim were opened from here | One address passed the limit for reading without an account. If everyone gets it, your proxy's address is counted as theirs: set `CHAVRUTA_PROXY`. |
| The admin password does not work, and neither does the one in `secrets/` | It was changed in the app. Make a link on the server: see [Passwords](#passwords). |
| The app is closed when it should not be | Check `CHAVRUTA_GEONAMEID`, `CHAVRUTA_ISRAEL` and `CHAVRUTA_TIMEZONE`, and that `CHAVRUTA_CLOSING` is `auto`. |
| A blank response, or the connection closes, from a domain name | nginx drops host names it does not know. See [Serving it beyond your own machine](#serving-it-beyond-your-own-machine). |
| `outbound request to ... is not allowed` in the logs | The network allowlist refused a host. That is by design; see [decisions §11](decisions.md). |
| The image build fails while downloading models | Hugging Face was unreachable or rate-limited. Run the build again. |

## Texts and licenses

The code is MIT. The texts are not: each comes from Sefaria under its own license, which the app
shows next to it, and only Public Domain, CC0, CC-BY and CC-BY-SA versions are stored. If you
serve the app to others, keep the license and attribution shown with each source. See
[`backend/corpus/README.md`](../backend/corpus/README.md) for the snapshot's sources and
attribution.
