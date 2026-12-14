"""واجهة HTTP لمحرك الجدولة.

المحرك بلا حالة دائمة: يستقبل صفوف قاعدة البيانات من خادم الواجهة ويعيد النتيجة، والحفظ يتم في
قاعدة البيانات عبر خادم الواجهة. المهام تُنفذ واحدة تلو الأخرى (CP-SAT يستخدم كل الأنوية).

التوثيق: ENGINE_API_KEY إن ضُبط يجب إرساله في ترويسة X-Engine-Key.
"""
from __future__ import annotations

import os
import threading
import time
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from pydantic import BaseModel, Field

from .export import render
from .fairness import fairness
from .model import build_problem
from .preflight import preflight
from .solver import Options, solve
from .validate import validate

app = FastAPI(title="Ajyal Scheduler Engine", version="1.0")
_pool = ThreadPoolExecutor(max_workers=1)
_jobs: dict[str, dict] = {}
_lock = threading.Lock()
JOB_TTL = 3600


def auth(x_engine_key: str | None = Header(default=None)) -> None:
    key = os.environ.get("ENGINE_API_KEY")
    if key and x_engine_key != key:
        raise HTTPException(401, "مفتاح المحرك غير صحيح")


class SolveOptions(BaseModel):
    time_limit: float = Field(120, ge=5, le=1800)
    workers: int = Field(8, ge=1, le=32)
    seed: int = 0


class Input(BaseModel):
    tables: dict[str, list[dict[str, Any]]]
    stage_ids: list[str] = []
    options: SolveOptions = SolveOptions()


def _problem(inp: Input):
    try:
        return build_problem(inp.tables, inp.stage_ids or None)
    except (KeyError, ValueError, TypeError) as e:
        raise HTTPException(422, f"بيانات غير مكتملة: {e}") from e


@app.get("/health")
def health() -> dict:
    import ortools
    return {"ok": True, "ortools": ortools.__version__, "jobs": len(_jobs)}


@app.post("/preflight", dependencies=[Depends(auth)])
def run_preflight(inp: Input) -> dict:
    p = _problem(inp)
    issues = preflight(p)
    return {
        "ok": not any(i["severity"] == "hard" for i in issues),
        "issues": issues,
        "summary": {"slots": len(p.slots), "teachers": len(p.teachers), "classrooms": len(p.classrooms),
                    "lessons": sum(q.weekly for q in p.requirements), "duties": sum(d.needed for d in p.duties),
                    "shared_teachers": sum(1 for t in p.teachers.values() if len(t.stages) > 1)},
    }


def _gc() -> None:
    now = time.time()
    with _lock:
        for k in [k for k, j in _jobs.items() if j.get("finished_at") and now - j["finished_at"] > JOB_TTL]:
            del _jobs[k]


def _run(job_id: str, p, opts: Options) -> None:
    job = _jobs[job_id]
    job.update(status="running", started_at=time.time())

    def cb(progress: int, message: str) -> None:
        job.update(progress=progress, message=message)

    try:
        res = solve(p, opts, cb)
        job.update(status="done", progress=100, message="اكتمل", result=res)
    except Exception as e:  # noqa: BLE001
        traceback.print_exc()
        job.update(status="error", message=f"خطأ في المحرك: {e}")
    job["finished_at"] = time.time()


@app.post("/jobs", dependencies=[Depends(auth)])
def create_job(inp: Input) -> dict:
    _gc()
    p = _problem(inp)
    o = inp.options
    opts = Options(time_limit=o.time_limit, workers=o.workers, seed=o.seed,
                   diagnose_time=min(60, o.time_limit / 2), relaxed_time=min(60, o.time_limit / 2))
    job_id = str(uuid.uuid4())
    with _lock:
        queued = sum(1 for j in _jobs.values() if j["status"] in ("queued", "running"))
        _jobs[job_id] = {"status": "queued", "progress": 0, "message": "في الانتظار" if queued else "يبدأ الآن",
                         "created_at": time.time(), "time_limit": o.time_limit}
    _pool.submit(_run, job_id, p, opts)
    return {"job_id": job_id}


@app.get("/jobs/{job_id}", dependencies=[Depends(auth)])
def get_job(job_id: str) -> dict:
    job = _jobs.get(job_id)
    if job is None:
        raise HTTPException(404, "المهمة غير موجودة (ربما أُعيد تشغيل المحرك)")
    out = {k: v for k, v in job.items() if k != "result"}
    if job["status"] == "done":
        out["result"] = job["result"]
    return out


class ExportInput(BaseModel):
    format: str = Field(pattern="^(xlsx|pdf)$")
    doc: dict[str, Any]


@app.post("/export", dependencies=[Depends(auth)])
def export(inp: ExportInput) -> Response:
    """يرسم نموذج مستند إلى Excel أو PDF (انظر export.py)"""
    if len(inp.doc.get("pages", [])) > 400:
        raise HTTPException(413, "المستند أكبر من الحد المسموح (400 صفحة)")
    try:
        data, mime = render(inp.format, inp.doc)
    except (KeyError, ValueError, TypeError, IndexError) as e:
        traceback.print_exc()
        raise HTTPException(422, f"نموذج المستند غير صالح: {e}") from e
    return Response(data, media_type=mime)


class EvaluateInput(Input):
    solution: dict[str, list[dict[str, Any]]]


@app.post("/evaluate", dependencies=[Depends(auth)])
def evaluate(inp: EvaluateInput) -> dict:
    """يقيس العدالة ويعيد فحص القيود على جدول محفوظ (بعد التعديل اليدوي مثلًا)"""
    p = _problem(inp)
    sol = {"entries": [e for e in inp.solution.get("entries", []) if e.get("classroom_id") in p.classrooms],
           "duties": [d for d in inp.solution.get("duties", []) if d.get("duty_requirement_id") in {x.requirement for x in p.duties}]}
    try:
        return {"fairness": fairness(p, sol), "violations": validate(p, sol)}
    except KeyError as e:
        raise HTTPException(422, f"الجدول يشير إلى بيانات غير موجودة: {e}") from e
