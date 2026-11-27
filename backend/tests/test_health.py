from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_runs_without_keys():
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
