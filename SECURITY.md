# Security

## Reporting a vulnerability

Please do not open a public issue for a security problem. Report it privately through GitHub:
on the repository's **Security** tab, choose
[**Report a vulnerability**](https://github.com/MoyalShoham/chavruta/security/advisories/new).

Include what you found, how to reproduce it, and what an attacker could do with it. You will get a
reply as soon as possible, and credit in the fix if you want it.

## What is in scope

The app is designed for a personal or household deployment (see
[docs/self-hosting.md](docs/self-hosting.md)). Reports are especially welcome about:

- a way around the network allowlist (`backend/src/chavruta/net.py`);
- reaching, without signing in, anything but reading: a daf, its commentaries and connections, the
  dictionary, the Daf Yomi and an anatomy already written are open to guests by design
  ([decisions §27](docs/decisions.md)); the model, anyone's notes, names or usage, reports of mistakes,
  and every write are not. The same for reaching the admin features as a learner;
- using, guessing or finding in a log a one-time link to a new password that was made for someone
  else ([decisions §28](docs/decisions.md));
- getting the app to store or show a text under a license other than Public Domain, CC0, CC-BY or
  CC-BY-SA;
- getting a source's text to act as instructions to the model (prompt injection) in a way that
  changes what the app shows;
- getting around the guardrails, such as answering a crisis message without emergency numbers
  first.

Known limits, already documented in the README, are not vulnerabilities by themselves: two shared
local accounts with no MFA, and generated secrets readable by local users of the host.
