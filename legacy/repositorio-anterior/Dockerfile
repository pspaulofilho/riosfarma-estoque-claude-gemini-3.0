FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
COPY database database
COPY frontend frontend
ENV HOST=0.0.0.0
EXPOSE 8000
CMD ["python","backend/server.py"]
