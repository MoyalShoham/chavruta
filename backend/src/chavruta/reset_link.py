"""A link to choose a new password, from the server's own command line: for when it is the admin who
is locked out, or whenever that is easier than the admin screen.

    docker compose exec api python -m chavruta.reset_link admin

The link is printed here and nowhere else. It works once, for 24 hours.
"""

from __future__ import annotations

import argparse
import os
import sys

from chavruta import passwords, services
from chavruta.config import Settings, load_env_file
from chavruta.db import make_engine, make_sessions


def default_url() -> str:
    host = os.environ.get("CHAVRUTA_HOST")
    return f"https://{host}" if host else f"http://localhost:{os.environ.get('CHAVRUTA_WEB_PORT') or 3200}"


def main(argv: list[str] | None = None) -> int:
    load_env_file()
    parser = argparse.ArgumentParser(
        prog="python -m chavruta.reset_link",
        description=__doc__,
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("username", help="the account: admin, learner, or a name someone signed up with")
    parser.add_argument("--url", default=default_url(), help="the address people open the app at")
    args = parser.parse_args(argv)
    engine = make_engine(Settings().dsn())
    try:
        with make_sessions(engine)() as s:
            user = services.account(s, args.username)
            token, expires = passwords.issue_link(s, user)
    except services.NotFoundError:
        print(f"there is no account named {args.username}", file=sys.stderr)
        return 1
    finally:
        engine.dispose()
    print(f"{args.url.rstrip('/')}{passwords.RESET_PATH}#{token}")
    print(f"for {args.username}, once, until {expires:%Y-%m-%d %H:%M} UTC", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
