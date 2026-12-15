FROM python:3.12-slim
RUN pip install --no-cache-dir numpy pandas matplotlib scipy sympy scikit-learn openpyxl python-docx reportlab pillow
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 MPLBACKEND=Agg MPLCONFIGDIR=/tmp/matplotlib HOME=/tmp
COPY runner.py /opt/runner.py
USER 65534:65534
WORKDIR /output
CMD ["python", "-I", "-B", "/opt/runner.py"]
