#!/usr/bin/env bash
set -e

echo "Ensuring bench script is executable..."
chmod +x ./bench/run_bench.sh || true

# ensure models directory
mkdir -p ./models

# fetch YOLOv5n model if missing
if [ ! -f "./models/yolov5n.onnx" ]; then
  echo "Downloading yolov5n.onnx (small) ..."
  curl -L -o ./models/yolov5n.onnx \
    https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov5n.onnx || true
fi

echo "Starting docker compose..."
docker-compose up --build -d

echo "✅ App started"
echo "👉 Open http://localhost:3000 on your laptop."
echo "👉 On the page, copy/scan the phone URL shown under the QR."
