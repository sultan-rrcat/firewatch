FROM python:3.11-slim

# System deps for OpenCV (headless) and ONNX Runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libxcb1 \
    libsm6 \
    libxext6 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /edge

# Install Python deps first (layer cache: only re-runs when requirements.txt changes)
COPY app/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy full app package (ONNX model baked in via app/models/)
COPY app/ ./app/

# Ensure logs directory exists inside container
RUN mkdir -p ./app/logs

# Run the inference pipeline as a module
CMD ["python", "-m", "app.services.inference"]