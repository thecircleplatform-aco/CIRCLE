FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY config.py main.py model_manager.py nllb_langs.py ./
COPY services ./services

ENV CIRCLE_AI_HOST=0.0.0.0
ENV CIRCLE_AI_PORT=8000
ENV CIRCLE_AI_MODELS_DIR=/data/models/cache

EXPOSE 8000

CMD ["python", "main.py"]
