import os
from pathlib import Path

import pytest

from chavruta.config import Settings, load_env_file


@pytest.fixture(autouse=True)
def _own_environ(monkeypatch: pytest.MonkeyPatch) -> None:
    """Whatever a test's .env sets is gone after it."""
    monkeypatch.setattr(os, "environ", os.environ.copy())
    for name in ("ANTHROPIC_API_KEY", "CHAVRUTA_LLM_MODE", "CHAVRUTA_CLOSING"):
        os.environ.pop(name, None)


def test_env_file_is_read_outside_docker(tmp_path: Path) -> None:
    env = tmp_path / ".env"
    env.write_text("ANTHROPIC_API_KEY=sk-ant-from-file\nCHAVRUTA_LLM_MODE=live\n", encoding="utf-8")
    assert load_env_file(env)
    assert os.environ["ANTHROPIC_API_KEY"] == "sk-ant-from-file"
    assert Settings().llm_mode.value == "live"


def test_variables_already_set_win(tmp_path: Path) -> None:
    env = tmp_path / ".env"
    env.write_text("CHAVRUTA_CLOSING=closed\n", encoding="utf-8")
    os.environ["CHAVRUTA_CLOSING"] = "auto"
    load_env_file(env)
    assert Settings().closing == "auto"


def test_a_missing_file_is_fine(tmp_path: Path) -> None:
    assert not load_env_file(tmp_path / ".env")
