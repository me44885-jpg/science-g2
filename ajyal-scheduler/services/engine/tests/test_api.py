import time

from factory import random_school
from fastapi.testclient import TestClient

from ajyal_engine.api import app

c = TestClient(app)


def test_health():
    assert c.get("/health").json()["ok"] is True


def test_preflight_and_job_roundtrip(monkeypatch):
    T = random_school(3).T
    r = c.post("/preflight", json={"tables": T})
    assert r.status_code == 200 and r.json()["ok"] is True
    j = c.post("/jobs", json={"tables": T, "options": {"time_limit": 5, "workers": 4}}).json()
    for _ in range(100):
        s = c.get(f"/jobs/{j['job_id']}").json()
        if s["status"] in ("done", "error"):
            break
        time.sleep(0.3)
    assert s["status"] == "done", s
    assert s["result"]["status"].startswith("complete")
    assert s["result"]["entries"]


def test_api_key(monkeypatch):
    monkeypatch.setenv("ENGINE_API_KEY", "secret")
    assert c.post("/preflight", json={"tables": {}}).status_code == 401
    assert c.post("/preflight", json={"tables": random_school(0).T}, headers={"X-Engine-Key": "secret"}).status_code == 200


def test_bad_input_is_422():
    T = random_school(0).T
    T["timing_profiles"] = []
    assert c.post("/preflight", json={"tables": T}).status_code == 422
