"""Project-local temporary fixture to avoid restricted Windows shared-temp cleanup."""

from pathlib import Path
from uuid import uuid4

import pytest


@pytest.fixture
def tmp_path() -> Path:
    path = Path(__file__).parent / ".runtime-test-data" / uuid4().hex
    path.mkdir(parents=True, exist_ok=False)
    return path
