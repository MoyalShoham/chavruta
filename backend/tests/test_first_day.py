"""The first day of the pilot, over the API and with its settings: a guest with a friend's link, who opens
an account and uses their free questions, and the admin who helps when the password is forgotten."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from tests.test_api import ADMIN_PW, H, answer_llm, build, sign_in

pytestmark = pytest.mark.db

LINE = "Shabbat 2a:1"
STEP = {"ref": LINE, "step": 0, "front": "מה נאמר כאן?", "back": "הסבר"}
ACCOUNT = {"username": "first.day", "password": "a-good-password", "display_name": "רבקה"}


def test_from_a_friends_link_to_an_account_its_free_questions_and_a_new_password(
    loaded: sessionmaker[Session],
) -> None:
    llm = answer_llm()

    def browser() -> TestClient:
        return build(loaded, llm, billing=True, signup=True, signup_code="uman-5787", guest_reading=True)

    # the link opens for someone with no account, and nothing personal does
    phone = browser()
    daf = phone.get("/api/sugya", params={"ref": "Shabbat 2a"})
    assert daf.status_code == 200 and daf.headers["x-chavruta-viewer"] == "guest"
    assert (daf.json()["notes"], daf.json()["explained"], daf.json()["saved_steps"]) == ([], {}, [])
    question = {"question": "מה כתוב כאן?", "mode": "explain", "anchor_ref": LINE, "request_id": "a" * 32}
    for method, path, body in (
        ("POST", "/api/ask", question),
        ("POST", "/api/cards", STEP),
        ("PUT", "/api/notes/1", {"ref": LINE, "body": "x"}),
        ("DELETE", "/api/notes/1", None),
        ("DELETE", "/api/cards/1", None),
    ):
        refused = phone.request(method, path, json=body, headers=H)
        assert (refused.status_code, refused.json()["reason"]) == (401, "sign_in"), path

    # an account takes the invite code
    wrong = phone.post("/api/signup", json={**ACCOUNT, "code": "guess"}, headers=H)
    assert (wrong.status_code, wrong.json()["reason"]) == (403, "wrong_invite")
    made = phone.post("/api/signup", json={**ACCOUNT, "code": "uman-5787"}, headers=H)
    assert made.status_code == 200, made.text

    def left() -> int:
        return int(phone.get("/api/me").json()["usage"]["left"])

    # what they keep costs nothing; a question is counted once, however often it is sent
    assert left() == 3
    note = phone.post("/api/notes", json={"ref": LINE, "body": "לברר"}, headers=H).json()
    put = phone.put(f"/api/notes/{note['id']}", json={"ref": LINE, "body": "לברר עוד"}, headers=H)
    assert put.json()["body"] == "לברר עוד"
    assert phone.post("/api/cards", json=STEP, headers=H).status_code == 201
    assert phone.post("/api/cards", json=STEP, headers=H).json()["reason"] == "step_saved"
    assert left() == 3
    first = phone.post("/api/ask", json=question, headers=H).json()
    calls = len(llm.requests)
    again = phone.post("/api/ask", json=question, headers=H).json()
    assert (again["conversation_id"], len(llm.requests)) == (first["conversation_id"], calls)
    assert left() == 2
    # a line that was explained is opened again for nothing, also from another device
    phone.post("/api/ask", json={**question, "request_id": "b" * 32}, headers=H)
    assert (left(), len(llm.requests)) == (2, calls)
    ask = {"question": "מאימתי קורין את שמע?", "mode": "ask"}
    for n in "cd":
        asked = phone.post("/api/ask", json={**ask, "request_id": n * 32}, headers=H)
        assert asked.status_code == 200, asked.text
    calls = len(llm.requests)
    over = phone.post("/api/ask", json={**ask, "request_id": "e" * 32}, headers=H)
    assert (over.status_code, over.json()["reason"], len(llm.requests)) == (402, "quota", calls)
    daf = phone.get("/api/sugya", params={"ref": "Shabbat 2a"})
    assert "x-chavruta-viewer" not in daf.headers
    assert [n["body"] for n in daf.json()["notes"]] == ["לברר עוד"]
    assert list(daf.json()["explained"]) == [LINE] and len(daf.json()["saved_steps"]) == 1

    # the password is forgotten: the admin makes a link, and sees nothing of theirs
    admin = browser()
    sign_in(admin, "admin", ADMIN_PW)
    assert ACCOUNT["username"] in [a["username"] for a in admin.get("/api/accounts").json()]
    assert admin.get("/api/notes").json() == [] and admin.get("/api/cards").json() == []
    own = admin.post("/api/accounts/admin/reset-link", json={}, headers=H)
    assert (own.status_code, own.json()["reason"]) == (409, "own_reset_link")
    path = admin.post(f"/api/accounts/{ACCOUNT['username']}/reset-link", json={}, headers=H).json()["path"]
    token = path.partition("#")[2]
    laptop = browser()
    body = {"token": token, "new_password": "another-good-one"}
    assert laptop.post("/api/password/reset", json=body, headers=H).status_code == 200
    assert browser().post("/api/password/reset", json=body, headers=H).json()["reason"] == "reset_link"
    # the phone is signed out and reads on as a guest; the laptop has what they kept
    assert phone.get("/api/me").status_code == 401
    assert phone.get("/api/sugya", params={"ref": "Shabbat 2a"}).json()["notes"] == []
    assert [c["step"] for c in laptop.get("/api/cards").json()] == [0]
    assert laptop.get("/api/me").json()["usage"]["left"] == 0
