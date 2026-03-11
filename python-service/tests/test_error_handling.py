from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models import SampleItem  # noqa: F401


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    engine = create_engine(
        "sqlite+pysqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    testing_session_local = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)

    Base.metadata.create_all(bind=engine)

    def override_get_db() -> Generator[Session, None, None]:
        db = testing_session_local()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)


def test_validation_error_has_professional_response_shape(client: TestClient) -> None:
    response = client.post("/sample-items", json={})

    assert response.status_code == 422
    payload = response.json()
    assert payload["error"]["code"] == "validation_error"
    assert payload["error"]["message"] == "Invalid request data"
    assert isinstance(payload["error"]["details"], list)
    assert payload["meta"]["path"] == "/sample-items"
    assert "timestamp" in payload["meta"]


def test_http_not_found_has_standardized_error_shape(client: TestClient) -> None:
    response = client.get("/briefings/99999")

    assert response.status_code == 404
    payload = response.json()
    assert payload["error"]["code"] == "not_found"
    assert payload["error"]["message"] == "Briefing not found"
    assert payload["meta"]["path"] == "/briefings/99999"
    assert "timestamp" in payload["meta"]


def test_duplicate_briefing_returns_409_conflict(client: TestClient) -> None:
    briefing_data = {
        "companyName": "Tesla",
        "ticker": "TSLA",
        "summary": "Growth company",
        "recommendation": "BUY",
        "keyPoints": ["Point 1", "Point 2"],
        "risks": ["Risk 1"],
        "analystName": "John Smith",
    }

    # Create first briefing
    response1 = client.post("/briefings", json=briefing_data)
    assert response1.status_code == 201

    # Attempt to create duplicate (same ticker + analyst)
    response2 = client.post("/briefings", json=briefing_data)
    assert response2.status_code == 409

    payload = response2.json()
    assert payload["error"]["code"] == "duplicate_briefing"
    assert "Tesla" in payload["error"]["message"] or "TSLA" in payload["error"]["message"]
    assert payload["meta"]["path"] == "/briefings"
    assert "timestamp" in payload["meta"]
