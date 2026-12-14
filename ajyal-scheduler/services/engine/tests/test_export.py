"""التصدير: Excel وPDF من نموذج المستند، وقياس العدالة لجدول محفوظ."""
import io

import openpyxl
import pytest
from factory import random_school
from fastapi.testclient import TestClient

from ajyal_engine.api import app
from ajyal_engine.export import shape, to_pdf, to_xlsx, wrap

c = TestClient(app)

DOC = {
    "title": "جدول الفصل 1/أ",
    "branding": {"school_name": "مدرسة الاختبار", "principal_title": "مدير المدارس", "principal_name": "اسم المدير",
                 "slogan": "شعار", "printed_at": "2026/12/14", "version_name": "الأول"},
    "pages": [
        {"title": "الفصل الأول / أ", "sheet": "1/أ", "meta": [["المرحلة", "الأولية"]], "blocks": [
            {"type": "grid", "header_rows": 1, "rows": [
                [{"t": "اليوم", "k": "head"}, {"t": "الحصة 1", "k": "head"}, {"t": "الحصة 2", "k": "head"}, {"t": "الفسحة", "k": "head"}],
                [{"t": "الأحد", "k": "day"}, {"t": "العلوم", "s": "أ. خالد", "k": "lesson", "c": "#16a34a", "cs": 2}, None, {"t": "مناوبة", "k": "gap"}],
                [{"t": "الاثنين", "k": "day"}, {"t": "الرياضيات", "g": "وزاري", "k": "lesson", "c": "#2563eb"}, "", "12"],
            ]},
            {"type": "list", "items": ["أولًا", "ثانيًا"], "ordered": True},
            {"type": "stats", "items": [["العدالة", "90", "#00876d"]]},
        ]},
        {"title": "الأنصبة", "sheet": "1/أ", "blocks": [{"type": "kv", "items": [["المعلم", "أحمد"]]}]},
    ],
}


def test_xlsx_is_rtl_merged_and_typed():
    wb = openpyxl.load_workbook(io.BytesIO(to_xlsx(DOC)))
    assert len(wb.sheetnames) == 2 and len(set(wb.sheetnames)) == 2  # أسماء الأوراق فريدة رغم التكرار
    ws = wb.worksheets[0]
    assert ws.sheet_view.rightToLeft is True
    assert ws.page_setup.orientation == "landscape"
    texts = [str(x.value) for row in ws.iter_rows() for x in row if x.value is not None]
    assert "مدرسة الاختبار" in texts and "الفصل الأول / أ" in texts and "اسم المدير" in texts
    assert any("العلوم" in t and "أ. خالد" in t for t in texts)
    assert 12 in [x.value for row in ws.iter_rows() for x in row]  # الأرقام تُكتب أرقامًا
    assert any(r.max_col - r.min_col == 1 for r in ws.merged_cells.ranges)  # الحصة المتصلة مدموجة


def test_pdf_has_shaped_arabic_and_pages():
    pdf = to_pdf(DOC)
    assert pdf[:5] == b"%PDF-" and pdf.count(b"/Type /Page\n") + pdf.count(b"/Type /Page ") >= 1
    from pypdf import PdfReader  # noqa: PLC0415
    reader = PdfReader(io.BytesIO(pdf))
    assert len(reader.pages) == 2


def test_shape_keeps_times_ltr_and_wraps_in_logical_order():
    assert shape("7:00 - 7:45") == "7:00 - 7:45"
    assert shape("العلوم") != "العلوم"  # حروف مشكلة للعرض
    lines = wrap("كلمة " * 40, "Plex", 9, 60)
    assert len(lines) > 3


@pytest.mark.parametrize("fmt,magic", [("xlsx", b"PK"), ("pdf", b"%PDF")])
def test_export_endpoint(fmt, magic):
    r = c.post("/export", json={"format": fmt, "doc": DOC})
    assert r.status_code == 200 and r.content.startswith(magic)


def test_export_rejects_unknown_format():
    assert c.post("/export", json={"format": "docx", "doc": DOC}).status_code == 422


def test_evaluate_matches_solver_output():
    s = random_school(4)
    j = c.post("/jobs", json={"tables": s.T, "options": {"time_limit": 10, "workers": 4}}).json()
    import time
    for _ in range(200):
        st = c.get(f"/jobs/{j['job_id']}").json()
        if st["status"] in ("done", "error"):
            break
        time.sleep(0.3)
    res = st["result"]
    assert res["status"].startswith("complete")
    r = c.post("/evaluate", json={"tables": s.T, "solution": {"entries": res["entries"], "duties": res["duties"]}}).json()
    assert r["violations"] == []
    assert r["fairness"]["overall"] == res["fairness"]["overall"]
    # تعديل يدوي يكسر قيدًا: حصتان للفصل في الخانة نفسها
    bad = [dict(e) for e in res["entries"]]
    bad[1].update(classroom_id=bad[0]["classroom_id"], weekday=bad[0]["weekday"], period_no=bad[0]["period_no"])
    r = c.post("/evaluate", json={"tables": s.T, "solution": {"entries": bad, "duties": res["duties"]}}).json()
    assert r["violations"]


def test_brackets_are_mirrored_in_arabic():
    # بعد الترتيب للعرض من اليسار يجب أن يبقى القوس مفتوحًا على النص: (الساحة) لا )الساحة(
    out = shape("مناوبة الفسحة (الساحة)")
    assert out.index("(") < out.index(")")
