FROM python:3.12-slim

# Khong tao file .pyc thua va in log Python ngay lap tuc ra docker logs
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Cai thu vien TRUOC khi copy code de tan dung Docker Layer Caching
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy ma nguon backend vao trong image
COPY app ./app

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
