"""تصدير المستندات إلى Excel (openpyxl) وPDF (ReportLab).

خادم الواجهة يبني «نموذج مستند» عامًا (صفحات وكتل وخلايا) ويرسله إلى هنا، فيُرسم بالتصميم نفسه
في الصيغتين: ألوان شعار المدرسة، والشريط الثلاثي، والزاوية المثلثة، والذيل (التاريخ والشعار
وتوقيع المدير). المحرك لا يعرف معنى الجداول؛ هو يرسم ما يصله فقط.

نموذج المستند:
    {title, filename, paper: "A4"|"A3", orientation: "landscape"|"portrait",
     branding: {school_name, ministry_line, stage_line, slogan, principal_title, principal_name,
                year_name, version_name, printed_at, logo (data-URI أو base64 لصورة)},
     pages: [{title, subtitle, pill, sheet, meta: [[مفتاح, قيمة]],
              blocks: [{type: "grid", title, rows, header_rows, col_widths, dense},
                       {type: "list", title, items, ordered},
                       {type: "kv", title, items: [[مفتاح, قيمة]]},
                       {type: "stats", items: [[عنوان, قيمة, لون]]}]}]}

الخلية: نص، أو {t: نص, s: سطر فرعي, g: وسم, c: لون المادة #hex, k: نوع, cs: امتداد أفقي,
rs: امتداد رأسي, b: عريض}. الخلية المغطاة بامتداد خلية أخرى تُكتب null.
الأنواع: head, day, gap, off, lesson, duty, total, plain, warn, ok, muted.
الأعمدة بالترتيب المنطقي (الأول هو الأيمن)، والعكس للعرض من اليسار يتم هنا.
"""
from __future__ import annotations

import base64
import copy
import io
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import arabic_reshaper
from bidi.algorithm import get_display  # يعكس الأقواس في النص العربي (الدالة السريعة لا تعكسها)

FONTS = Path(__file__).parent / "fonts"
ARABIC = re.compile(r"[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]")

TEAL = "00876D"
NAVY = "0F1A4A"
YELLOW = "F2D500"
ORANGE = "E8400C"
INK = "1E2533"
MUTED = "6B7280"
LINE = "D5DCE3"

KIND_FILL = {
    "head": TEAL, "day": NAVY, "gap": "FFF8D6", "off": "EEF0F3", "duty": "FDE9E1",
    "total": "E3F3EF", "warn": "FDE2E1", "ok": "E2F4EA", "muted": "F5F6F8",
}
KIND_INK = {"head": "FFFFFF", "day": "FFFFFF", "gap": "6B5A00", "off": "9AA1AB", "duty": "8A2A08",
            "total": "0B5547", "warn": "9B1C1C", "ok": "14653A", "muted": INK}


# ---------------------------------------------------------------- أدوات عامة
@dataclass
class Cell:
    t: str = ""
    s: str = ""
    g: str = ""
    c: str | None = None
    k: str = "plain"
    cs: int = 1
    rs: int = 1
    b: bool = False


def cell(v: Any) -> Cell | None:
    if v is None:
        return None
    if isinstance(v, (str, int, float)):
        return Cell(t=str(v))
    return Cell(t=str(v.get("t") or ""), s=str(v.get("s") or ""), g=str(v.get("g") or ""),
                c=_hex(v.get("c")), k=v.get("k") or "plain", cs=max(1, int(v.get("cs") or 1)),
                rs=max(1, int(v.get("rs") or 1)), b=bool(v.get("b")))


def _hex(c: Any) -> str | None:
    if isinstance(c, str) and re.fullmatch(r"#?[0-9a-fA-F]{6}", c):
        return c.lstrip("#").upper()
    return None


def tint(hex6: str, amount: float = 0.86) -> str:
    """يمزج اللون بالأبيض: amount=1 أبيض خالص"""
    r, g, b = (int(hex6[i:i + 2], 16) for i in (0, 2, 4))
    return "".join(f"{round(x + (255 - x) * amount):02X}" for x in (r, g, b))


def darken(hex6: str, amount: float = 0.45) -> str:
    r, g, b = (int(hex6[i:i + 2], 16) for i in (0, 2, 4))
    return "".join(f"{round(x * (1 - amount)):02X}" for x in (r, g, b))


def logo_bytes(src: str | None) -> bytes | None:
    """الشعار يصل data-URI أو base64؛ يُحوَّل إلى PNG لأن بعض القارئات لا تفهم webp"""
    if not src:
        return None
    try:
        raw = base64.b64decode(src.split(",", 1)[1] if src.startswith("data:") else src)
        from PIL import Image
        im = Image.open(io.BytesIO(raw))
        im.load()
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA")
        im.thumbnail((400, 400))
        out = io.BytesIO()
        im.save(out, "PNG")
        return out.getvalue()
    except Exception:  # noqa: BLE001 - شعار تالف لا يوقف التصدير
        return None


def safe_sheet_title(title: str, used: set[str]) -> str:
    base = re.sub(r"[\[\]:*?/\\]", "-", title or "ورقة").strip()[:28] or "ورقة"
    name, n = base, 2
    while name in used:
        name = f"{base[:25]}({n})"
        n += 1
    used.add(name)
    return name


def normalize(doc: dict) -> dict:
    """يتحقق من أن كل جدول مستطيل، ويحوّل الخلايا إلى Cell (على نسخة، فالأصل لا يتغير)"""
    doc = copy.deepcopy(doc)
    for page in doc.get("pages", []):
        for blk in page.get("blocks", []):
            if blk.get("type") != "grid":
                continue
            rows = [[cell(v) for v in r] for r in blk.get("rows", [])]
            width = max((len(r) for r in rows), default=0)
            blk["_rows"] = [r + [Cell()] * (width - len(r)) for r in rows]
            blk["_n"] = width
    return doc


# ================================================================== Excel
def to_xlsx(doc: dict) -> bytes:
    from openpyxl import Workbook
    from openpyxl.cell.rich_text import CellRichText, TextBlock
    from openpyxl.cell.text import InlineFont
    from openpyxl.drawing.image import Image as XLImage
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    doc = normalize(doc)
    br = doc.get("branding", {})
    wb = Workbook()
    wb.remove(wb.active)
    used: set[str] = set()
    logo = logo_bytes(br.get("logo"))
    font = "Arial"
    thin = Side(style="thin", color=LINE)
    box = Border(left=thin, right=thin, top=thin, bottom=thin)
    center = Alignment(horizontal="center", vertical="center", wrap_text=True, readingOrder=2)
    right = Alignment(horizontal="right", vertical="center", wrap_text=True, readingOrder=2)
    fill = lambda c: PatternFill("solid", start_color=c, end_color=c)  # noqa: E731

    for page in doc.get("pages", []) or [{"title": doc.get("title", ""), "blocks": []}]:
        ws = wb.create_sheet(safe_sheet_title(page.get("sheet") or page.get("title"), used))
        ws.sheet_view.rightToLeft = True
        ws.sheet_view.showGridLines = False
        grids = [b for b in page.get("blocks", []) if b.get("type") == "grid"]
        ncols = max([b["_n"] for b in grids] + [8])
        last = get_column_letter(ncols)

        def band(row: int, text: str, size: int, color: str, bold=True, bg: str | None = None, h: float | None = None):
            ws.merge_cells(f"A{row}:{last}{row}")
            c = ws.cell(row, 1, text)
            c.font = Font(name=font, size=size, bold=bold, color=color)
            c.alignment = center
            if bg:
                for i in range(1, ncols + 1):
                    ws.cell(row, i).fill = fill(bg)
            if h:
                ws.row_dimensions[row].height = h

        # الشريط الثلاثي: فيروزي ثم أصفر ثم برتقالي
        third = max(1, ncols // 3)
        for i in range(1, ncols + 1):
            ws.cell(1, i).fill = fill(TEAL if i <= ncols - 2 * third else YELLOW if i <= ncols - third else ORANGE)
        ws.row_dimensions[1].height = 5
        band(2, br.get("school_name", ""), 15, NAVY, h=24)
        sub = " — ".join(x for x in (br.get("ministry_line"), br.get("stage_line"), br.get("year_name")) if x)
        band(3, sub, 9, MUTED, bold=False)
        band(4, page.get("title") or doc.get("title", ""), 14, TEAL, h=24)
        r = 5
        line = " · ".join(x for x in [page.get("pill"), page.get("subtitle")] + [f"{k}: {v}" for k, v in page.get("meta", [])] if x)
        if line:
            band(r, line, 9, INK, bold=False)
            r += 1
        if logo:
            img = XLImage(io.BytesIO(logo))
            scale = 58 / max(img.height, 1)
            img.height, img.width = img.height * scale, img.width * scale
            ws.add_image(img, "A2")
        r += 1

        for blk in page.get("blocks", []):
            t = blk.get("type")
            if blk.get("title"):
                ws.merge_cells(f"A{r}:{last}{r}")
                c = ws.cell(r, 1, blk["title"])
                c.font = Font(name=font, size=11, bold=True, color=NAVY)
                c.alignment = right
                c.border = Border(bottom=Side(style="medium", color=TEAL))
                r += 1
            if t == "grid":
                rows, hdr = blk["_rows"], int(blk.get("header_rows") or 0)
                dense = bool(blk.get("dense"))
                fs = 7 if dense else 9
                covered: set[tuple[int, int]] = set()
                for ri, row in enumerate(rows):
                    tall = False
                    for ci, v in enumerate(row):
                        rr, cc = r + ri, ci + 1
                        if v is None or (ri, ci) in covered:
                            continue
                        x = ws.cell(rr, cc)
                        if v.cs > 1 or v.rs > 1:
                            ws.merge_cells(start_row=rr, start_column=cc, end_row=rr + v.rs - 1, end_column=cc + v.cs - 1)
                            for a in range(v.rs):
                                for b in range(v.cs):
                                    covered.add((ri + a, ci + b))
                                    ws.cell(rr + a, cc + b).border = box
                        bg = KIND_FILL.get(v.k)
                        ink = KIND_INK.get(v.k, INK)
                        if v.k == "lesson" and v.c:
                            bg, ink = tint(v.c, 0.82), darken(v.c, 0.55)
                        if v.s or v.g:
                            parts = [TextBlock(InlineFont(rFont=font, sz=fs + (0 if dense else 0.5), b=True, color=ink), v.t)]
                            if v.g:
                                parts.append(TextBlock(InlineFont(rFont=font, sz=fs - 2, color=ORANGE), f" ({v.g})"))
                            if v.s:
                                parts.append(TextBlock(InlineFont(rFont=font, sz=fs - 1, color=MUTED if v.k != "head" else "E6F4F1"), "\n" + v.s))
                            x.value = CellRichText(*parts)
                            tall = True
                        else:
                            x.value = _num(v.t)
                            x.font = Font(name=font, size=fs, bold=v.b or v.k in ("head", "day", "total"), color=ink)
                        x.alignment = center if v.k != "plain" or ci else center
                        if bg:
                            for a in range(v.rs):
                                for b in range(v.cs):
                                    ws.cell(rr + a, cc + b).fill = fill(bg)
                        x.border = box
                        if v.k == "lesson" and v.c:
                            x.border = Border(left=thin, right=thin, top=thin, bottom=Side(style="medium", color=v.c))
                    ws.row_dimensions[r + ri].height = (30 if dense else 38) if tall else (16 if dense else 20)
                ws.print_title_rows = None
                r += len(rows) + 1
            elif t in ("list", "kv"):
                for i, it in enumerate(blk.get("items", [])):
                    ws.merge_cells(f"A{r}:{last}{r}")
                    text = f"{it[0]}: {it[1]}" if t == "kv" else (f"{i + 1}. {it}" if blk.get("ordered") else f"• {it}")
                    c = ws.cell(r, 1, text)
                    c.font = Font(name=font, size=10, color=INK)
                    c.alignment = right
                    ws.row_dimensions[r].height = 18 if len(text) < 140 else 32
                    r += 1
                r += 1
            elif t == "stats":
                items = blk.get("items", [])
                for i, it in enumerate(items):
                    col = 1 + i * 2
                    if col + 1 > ncols:
                        break
                    ws.merge_cells(start_row=r, start_column=col, end_row=r, end_column=col + 1)
                    ws.merge_cells(start_row=r + 1, start_column=col, end_row=r + 1, end_column=col + 1)
                    color = _hex(it[2] if len(it) > 2 else None) or TEAL
                    a = ws.cell(r, col, it[0])
                    a.font = Font(name=font, size=8, color=MUTED)
                    a.alignment = center
                    b = ws.cell(r + 1, col, _num(str(it[1])))
                    b.font = Font(name=font, size=14, bold=True, color=color)
                    b.alignment = center
                    for rr in (r, r + 1):
                        for cc in (col, col + 1):
                            ws.cell(rr, cc).fill = fill(tint(color, 0.9))
                ws.row_dimensions[r + 1].height = 24
                r += 3

        # الذيل: المعلومات يمينًا، الشعار في الوسط، التوقيع يسارًا
        r += 1
        for i in range(1, ncols + 1):
            ws.cell(r, i).border = Border(top=Side(style="medium", color=TEAL))
        a = max(1, ncols // 3)
        info = " · ".join(x for x in (f"تاريخ الطباعة: {br['printed_at']}" if br.get("printed_at") else "",
                                       f"الإصدار: {br['version_name']}" if br.get("version_name") else "") if x)
        ws.merge_cells(start_row=r + 1, start_column=1, end_row=r + 2, end_column=a)
        c = ws.cell(r + 1, 1, info)
        c.font = Font(name=font, size=8, color=MUTED)
        c.alignment = right
        if br.get("slogan"):
            ws.merge_cells(start_row=r + 1, start_column=a + 1, end_row=r + 2, end_column=ncols - a)
            c = ws.cell(r + 1, a + 1, br["slogan"])
            c.font = Font(name=font, size=10, bold=True, color=NAVY)
            c.alignment = center
        ws.merge_cells(start_row=r + 1, start_column=ncols - a + 1, end_row=r + 1, end_column=ncols)
        ws.merge_cells(start_row=r + 2, start_column=ncols - a + 1, end_row=r + 2, end_column=ncols)
        c = ws.cell(r + 1, ncols - a + 1, br.get("principal_title", ""))
        c.font = Font(name=font, size=9, color=MUTED)
        c.alignment = center
        c = ws.cell(r + 2, ncols - a + 1, br.get("principal_name", ""))
        c.font = Font(name=font, size=11, bold=True, color=NAVY)
        c.alignment = center

        # عرض الأعمدة: النسب المرسلة تُحوَّل إلى عرض Excel
        widths = next((b.get("col_widths") for b in grids if b.get("col_widths")), None)
        total = 150 if (doc.get("orientation") or "landscape") == "landscape" else 100
        if doc.get("paper") == "A3":
            total *= 1.4
        for i in range(ncols):
            w = (widths[i] if widths and i < len(widths) else 1) / (sum(widths) if widths else ncols) * total
            ws.column_dimensions[get_column_letter(i + 1)].width = max(3.5, round(w, 1))

        ps = ws.page_setup
        ps.orientation = doc.get("orientation") or "landscape"
        ps.paperSize = ws.PAPERSIZE_A3 if doc.get("paper") == "A3" else ws.PAPERSIZE_A4
        ps.fitToWidth, ps.fitToHeight = 1, 0
        ws.sheet_properties.pageSetUpPr.fitToPage = True
        ws.page_margins.left = ws.page_margins.right = 0.25
        ws.page_margins.top = ws.page_margins.bottom = 0.3
        ws.print_options.horizontalCentered = True
        ws.oddFooter.center.text = "&P / &N"
        ws.oddFooter.center.size = 8

    out = io.BytesIO()
    wb.properties.title = doc.get("title", "")
    wb.properties.creator = "جدول أجيال المواهب"
    wb.save(out)
    return _prefix_drawings(out.getvalue())


def _prefix_drawings(data: bytes) -> bytes:
    """openpyxl يكتب عناصر الرسم (الشعار) بلا البادئة المعتادة xdr: ؛ Excel يقبلها لكن بعض القارئات
    (ExcelJS، وبعض أدوات الاستيراد) تتعطل. نعيد كتابتها بالبادئات القياسية."""
    import xml.etree.ElementTree as ET
    import zipfile

    ET.register_namespace("xdr", "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing")
    ET.register_namespace("a", "http://schemas.openxmlformats.org/drawingml/2006/main")
    ET.register_namespace("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships")
    src = zipfile.ZipFile(io.BytesIO(data))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
        for item in src.infolist():
            body = src.read(item.filename)
            if item.filename.startswith("xl/drawings/drawing") and item.filename.endswith(".xml"):
                body = ET.tostring(ET.fromstring(body), xml_declaration=True, encoding="UTF-8")
            dst.writestr(item, body)
    return out.getvalue()


def _num(t: str):
    """الأرقام تُكتب أرقامًا ليتمكن المستخدم من جمعها في Excel"""
    if re.fullmatch(r"-?\d+", t or ""):
        return int(t)
    if re.fullmatch(r"-?\d+\.\d+", t or ""):
        return float(t)
    return t


# ==================================================================== PDF
@lru_cache(maxsize=1)
def _register_fonts() -> None:
    from reportlab.lib.fonts import addMapping
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    pdfmetrics.registerFont(TTFont("Plex", str(FONTS / "IBMPlexSansArabic-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("Plex-SemiBold", str(FONTS / "IBMPlexSansArabic-SemiBold.ttf")))
    pdfmetrics.registerFont(TTFont("Plex-Bold", str(FONTS / "IBMPlexSansArabic-Bold.ttf")))
    addMapping("Plex", 0, 0, "Plex")
    addMapping("Plex", 1, 0, "Plex-Bold")


def shape(text: str) -> str:
    """تشكيل الحروف العربية ثم ترتيبها للعرض من اليسار (السطر الواحد)"""
    if not text:
        return ""
    if not ARABIC.search(text):
        return text  # الأوقات والأرقام والنص اللاتيني تبقى كما هي
    return get_display(arabic_reshaper.reshape(text))


def wrap(text: str, font: str, size: float, width: float) -> list[str]:
    """يُقسَّم النص إلى أسطر بالترتيب المنطقي أولًا، ثم يُرتب كل سطر للعرض. ترتيب السطر كاملًا
    قبل التقسيم يقلب ترتيب الأسطر في النص العربي."""
    from reportlab.pdfbase.pdfmetrics import stringWidth

    out: list[str] = []
    for para in str(text).split("\n"):
        words, cur = para.split(), ""
        for w in words:
            cand = f"{cur} {w}".strip()
            if cur and stringWidth(arabic_reshaper.reshape(cand), font, size) > width:
                out.append(cur)
                cur = w
            else:
                cur = cand
        out.append(cur)
    return [shape(x) for x in out]


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def to_pdf(doc: dict) -> bytes:
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER, TA_RIGHT
    from reportlab.lib.pagesizes import A3, A4, landscape, portrait
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.lib.utils import ImageReader
    from reportlab.pdfbase.pdfmetrics import stringWidth
    from reportlab.platypus import (KeepTogether, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table,
                                    TableStyle)

    _register_fonts()
    doc = normalize(doc)
    br = doc.get("branding", {})
    size = (A3 if doc.get("paper") == "A3" else A4)
    size = landscape(size) if (doc.get("orientation") or "landscape") == "landscape" else portrait(size)
    W, H = size
    margin = 9 * mm
    top, bottom = 25 * mm, 19 * mm
    avail = W - 2 * margin
    logo = logo_bytes(br.get("logo"))
    logo_img = ImageReader(io.BytesIO(logo)) if logo else None
    C = lambda h: colors.HexColor("#" + h)  # noqa: E731

    def para(text: str, font="Plex", sz=9.0, color=INK, align=TA_CENTER, width: float | None = None, lead=1.25) -> Paragraph:
        lines = wrap(text, font, sz, width) if width else [shape(x) for x in str(text).split("\n")]
        st = ParagraphStyle("p", fontName=font, fontSize=sz, leading=sz * lead, textColor=C(color), alignment=align,
                            wordWrap=None, splitLongWords=0)
        return Paragraph("<br/>".join(_esc(x) for x in lines), st)

    def decorate(canv, _doc) -> None:
        canv.saveState()
        # الشريط الثلاثي أعلى الصفحة
        seg = W / 3
        for i, col in enumerate((ORANGE, YELLOW, TEAL)):
            canv.setFillColor(C(col))
            canv.rect(i * seg, H - 3.2 * mm, seg + 0.5, 3.2 * mm, stroke=0, fill=1)
        # الشعار يمينًا، واسم المدرسة بجانبه
        x = W - margin
        if logo_img:
            iw, ih = logo_img.getSize()
            h = 15 * mm
            w = iw * h / ih
            canv.drawImage(logo_img, x - w, H - 5 * mm - h, w, h, mask="auto")
            x -= w + 3 * mm
        canv.setFillColor(C(NAVY))
        canv.setFont("Plex-Bold", 12)
        canv.drawRightString(x, H - 11 * mm, shape(br.get("school_name", "")))
        canv.setFont("Plex", 7.5)
        canv.setFillColor(C(MUTED))
        sub = " — ".join(v for v in (br.get("ministry_line"), br.get("stage_line")) if v)
        canv.drawRightString(x, H - 15.5 * mm, shape(sub))
        if br.get("year_name"):
            canv.drawRightString(x, H - 19.5 * mm, shape(br["year_name"]))
        # الزاوية المثلثة أعلى اليسار
        p = canv.beginPath()
        p.moveTo(0, H - 3.2 * mm)
        p.lineTo(22 * mm, H - 3.2 * mm)
        p.lineTo(0, H - 22 * mm)
        p.close()
        canv.setFillColor(C(tint(TEAL, 0.85)))
        canv.drawPath(p, stroke=0, fill=1)
        p = canv.beginPath()
        p.moveTo(0, H - 3.2 * mm)
        p.lineTo(11 * mm, H - 3.2 * mm)
        p.lineTo(0, H - 13 * mm)
        p.close()
        canv.setFillColor(C(YELLOW))
        canv.drawPath(p, stroke=0, fill=1)

        # الذيل: خط فيروزي ثم ثلاثة أجزاء
        fy = 15 * mm
        canv.setStrokeColor(C(TEAL))
        canv.setLineWidth(1.2)
        canv.line(margin, fy, W - margin, fy)
        canv.setFillColor(C(MUTED))
        canv.setFont("Plex", 7)
        info = [f"تاريخ الطباعة: {br['printed_at']}" if br.get("printed_at") else "",
                f"الإصدار: {br['version_name']}" if br.get("version_name") else ""]
        y = fy - 4.5 * mm
        for line in (v for v in info if v):
            canv.drawRightString(W - margin, y, shape(line))
            y -= 3.6 * mm
        # الشعار في كبسولة وسط الذيل
        if br.get("slogan"):
            s = shape(br["slogan"])
            tw = stringWidth(s, "Plex-SemiBold", 8.5) + 12 * mm
            cx = W / 2
            canv.setFillColor(C(tint(TEAL, 0.9)))
            canv.roundRect(cx - tw / 2, fy - 9.5 * mm, tw, 6.5 * mm, 3.2 * mm, stroke=0, fill=1)
            for dx, col in ((-tw / 2 + 3 * mm, YELLOW), (tw / 2 - 3 * mm, ORANGE)):
                t = canv.beginPath()
                t.moveTo(cx + dx - 1.4 * mm, fy - 7.4 * mm)
                t.lineTo(cx + dx + 1.4 * mm, fy - 7.4 * mm)
                t.lineTo(cx + dx, fy - 5 * mm)
                t.close()
                canv.setFillColor(C(col))
                canv.drawPath(t, stroke=0, fill=1)
            canv.setFillColor(C(NAVY))
            canv.setFont("Plex-SemiBold", 8.5)
            canv.drawCentredString(cx, fy - 7.3 * mm, s)
        # التوقيع: المسمى فوق منتصف الاسم
        sx = margin + 30 * mm
        canv.setFillColor(C(MUTED))
        canv.setFont("Plex", 7.5)
        canv.drawCentredString(sx, fy - 4.8 * mm, shape(br.get("principal_title", "")))
        canv.setFillColor(C(NAVY))
        canv.setFont("Plex-Bold", 9.5)
        canv.drawCentredString(sx, fy - 9.5 * mm, shape(br.get("principal_name", "")))
        canv.setFillColor(C(MUTED))
        canv.setFont("Plex", 6.5)
        canv.drawCentredString(W / 2, 3.5 * mm, f"{canv.getPageNumber()}")
        canv.restoreState()

    story: list = []
    pages = doc.get("pages", [])
    for pi, page in enumerate(pages):
        if pi:
            story.append(PageBreak())
        # العنوان والكبسولة والبيانات
        story.append(para(page.get("title") or doc.get("title", ""), "Plex-Bold", 15, TEAL))
        meta = [x for x in [page.get("pill"), page.get("subtitle")] + [f"{k}: {v}" for k, v in page.get("meta", [])] if x]
        if meta:
            story.append(Spacer(1, 1 * mm))
            story.append(para("   ·   ".join(meta), "Plex", 8.5, MUTED, width=avail))
        story.append(Spacer(1, 3 * mm))

        for blk in page.get("blocks", []):
            t = blk.get("type")
            parts: list = []
            if blk.get("title"):
                parts.append(para(blk["title"], "Plex-Bold", 10.5, NAVY, TA_RIGHT))
                parts.append(Spacer(1, 1.2 * mm))
            if t == "grid":
                parts.append(_pdf_grid(blk, avail, para, C, mm, Table, TableStyle, stringWidth))
                parts.append(Spacer(1, 4 * mm))
                story.extend(parts if len(blk["_rows"]) > 25 else [KeepTogether(parts)])
                continue
            if t in ("list", "kv"):
                rows = []
                for i, it in enumerate(blk.get("items", [])):
                    if t == "kv":
                        rows.append([para(str(it[1]), "Plex", 8.5, INK, TA_RIGHT, avail * 0.7 - 4),
                                     para(str(it[0]), "Plex-SemiBold", 8.5, NAVY, TA_RIGHT, avail * 0.3 - 4)])
                    else:
                        mark = f"{i + 1}." if blk.get("ordered") else "•"
                        rows.append([para(str(it), "Plex", 8.5, INK, TA_RIGHT, avail - 14 * mm), para(mark, "Plex-Bold", 8.5, TEAL)])
                if rows:
                    widths = [avail * 0.7, avail * 0.3] if t == "kv" else [avail - 8 * mm, 8 * mm]
                    tb = Table(rows, colWidths=widths)
                    tb.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 1.2),
                                            ("BOTTOMPADDING", (0, 0), (-1, -1), 1.2),
                                            ("BACKGROUND", (0, 0), (-1, -1), C(tint(TEAL, 0.95))),
                                            ("LINEBEFORE", (-1, 0), (-1, -1), 0, C(TEAL)),
                                            ("LINEAFTER", (-1, 0), (-1, -1), 2, C(TEAL))]))
                    parts.append(tb)
                parts.append(Spacer(1, 4 * mm))
                story.append(KeepTogether(parts))
            elif t == "stats":
                items = blk.get("items", [])
                if items:
                    w = avail / len(items)
                    row = []
                    style = [("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("TOPPADDING", (0, 0), (-1, -1), 3),
                             ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]
                    for i, it in enumerate(reversed(items)):
                        color = _hex(it[2] if len(it) > 2 else None) or TEAL
                        row.append([para(str(it[1]), "Plex-Bold", 15, color), para(str(it[0]), "Plex", 7.5, MUTED, width=w - 6)])
                        style += [("BACKGROUND", (i, 0), (i, 0), C(tint(color, 0.9))),
                                  ("LINEBELOW", (i, 0), (i, 0), 2, C(color)),
                                  ("LINEAFTER", (i, 0), (i, 0), 3, colors.white)]
                    tb = Table([row], colWidths=[w] * len(items))
                    tb.setStyle(TableStyle(style))
                    parts.append(tb)
                parts.append(Spacer(1, 4 * mm))
                story.append(KeepTogether(parts))

    buf = io.BytesIO()
    pdf = SimpleDocTemplate(buf, pagesize=size, leftMargin=margin, rightMargin=margin, topMargin=top,
                            bottomMargin=bottom, title=doc.get("title", ""), author="جدول أجيال المواهب")
    pdf.build(story or [Spacer(1, 1)], onFirstPage=decorate, onLaterPages=decorate)
    return buf.getvalue()


def _pdf_grid(blk, avail, para, C, mm, Table, TableStyle, stringWidth):
    """جدول بخلايا ملونة. الأعمدة تُعكس للعرض من اليسار مع نقل الخلية الممتدة إلى أول عمود مرئي."""
    rows: list[list[Cell | None]] = blk["_rows"]
    n = blk["_n"]
    hdr = int(blk.get("header_rows") or 0)
    dense = bool(blk.get("dense"))
    rel = blk.get("col_widths") or [1] * n
    rel = (rel + [1] * n)[:n]
    total = sum(rel)
    widths_logical = [avail * w / total for w in rel]
    widths = list(reversed(widths_logical))
    base = 6.2 if dense else 8.4
    if n > 30:
        base = min(base, 5.6)

    covered: set[tuple[int, int]] = set()
    data: list[list[Any]] = [["" for _ in range(n)] for _ in rows]
    style = [
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("GRID", (0, 0), (-1, -1), 0.4, C(LINE)),
        ("BOX", (0, 0), (-1, -1), 0.8, C(NAVY)),
        ("LEFTPADDING", (0, 0), (-1, -1), 1.2), ("RIGHTPADDING", (0, 0), (-1, -1), 1.2),
        ("TOPPADDING", (0, 0), (-1, -1), 1.6 if dense else 2.4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.6 if dense else 2.4),
    ]
    for ri, row in enumerate(rows):
        if ri % 2 == 1 and ri >= hdr:
            style.append(("BACKGROUND", (0, ri), (-1, ri), C("FAFBFC")))
    for ri, row in enumerate(rows):
        for ci, v in enumerate(row):
            if v is None or (ri, ci) in covered:
                continue
            for a in range(v.rs):
                for b in range(v.cs):
                    covered.add((ri + a, ci + b))
            vc = n - ci - v.cs  # أول عمود مرئي من اليسار
            w = sum(widths_logical[ci:ci + v.cs]) - 3
            ink = KIND_INK.get(v.k, "1E2533")
            bg = KIND_FILL.get(v.k)
            if v.k == "lesson" and v.c:
                bg, ink = tint(v.c, 0.84), darken(v.c, 0.55)
            size = base + (1 if v.k in ("head", "day") and not dense else 0)
            # تصغير الخط إذا كانت كلمة واحدة أعرض من الخلية
            longest = max((stringWidth(arabic_reshaper.reshape(x), "Plex-Bold", size) for x in v.t.split()), default=0)
            if longest > w > 0:
                size = max(4.2, size * w / longest)
            bold = "Plex-Bold" if (v.b or v.k in ("head", "day", "lesson", "total")) else "Plex"
            flow = [para(v.t, bold, size, ink, width=w)] if v.t else []
            if v.g:
                flow.append(para(v.g, "Plex", max(4, size - 2.2), "C2410C", width=w))
            if v.s:
                flow.append(para(v.s, "Plex", max(4, size - 1.4), "4B5563" if v.k != "head" else "E6F4F1", width=w))
            data[ri][vc] = flow if len(flow) > 1 else (flow[0] if flow else "")
            if v.cs > 1 or v.rs > 1:
                style.append(("SPAN", (vc, ri), (vc + v.cs - 1, ri + v.rs - 1)))
            if bg:
                style.append(("BACKGROUND", (vc, ri), (vc + v.cs - 1, ri + v.rs - 1), C(bg)))
            if v.k == "lesson" and v.c:
                # شريط لون المادة على الحافة اليمنى (بداية السطر العربي)
                style.append(("LINEAFTER", (vc + v.cs - 1, ri), (vc + v.cs - 1, ri + v.rs - 1), 2.2, C(v.c)))
    if hdr:
        style.append(("LINEBELOW", (0, hdr - 1), (-1, hdr - 1), 1, C(NAVY)))
    heights = None
    if blk.get("row_mm"):
        heights = [None if i < hdr else blk["row_mm"] * mm for i in range(len(rows))]
    tb = Table(data, colWidths=widths, rowHeights=heights, repeatRows=hdr)
    tb.setStyle(TableStyle(style))
    return tb


def render(fmt: str, doc: dict) -> tuple[bytes, str]:
    if fmt == "xlsx":
        return to_xlsx(doc), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    if fmt == "pdf":
        return to_pdf(doc), "application/pdf"
    raise ValueError(f"صيغة غير مدعومة: {fmt}")
