# syntax=docker/dockerfile:1
# محرك الجدولة (FastAPI + OR-Tools) — لا يحتاج إنترنت أثناء العمل
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY requirements.txt .
# شهادة إضافية اختيارية لشبكات تفحص HTTPS (انظر docs/school-server.md)؛ لا تُحفظ في الصورة
RUN --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export PIP_CERT=/run/secrets/extra_ca; fi; \
    pip install --no-cache-dir -r requirements.txt
COPY ajyal_engine ./ajyal_engine
COPY scripts/benchmark.py ./scripts/benchmark.py
RUN useradd -r -u 10001 engine
USER engine
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health').status==200 else 1)"
# عامل واحد: الحل نفسه يستخدم كل الأنوية عبر CP-SAT
CMD ["uvicorn", "ajyal_engine.api:app", "--host", "0.0.0.0", "--port", "8000"]
