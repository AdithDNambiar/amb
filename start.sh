#!/usr/bin/env bash
set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${GREEN}🚀 Starting WebRTC Inference Demo with Ngrok...${NC}"

echo -e "${YELLOW}Ensuring bench script is executable...${NC}"
chmod +x ./bench/run_bench.sh 2>/dev/null || true

# Ensure models directory
mkdir -p ./models

# Fetch YOLOv5n model if missing
if [ ! -f "./models/yolov5n.onnx" ]; then
    echo -e "${YELLOW}Downloading yolov5n.onnx (small)...${NC}"
    curl -L -o ./models/yolov5n.onnx \
        https://github.com/ultralytics/assets/releases/download/v0.0.0/yolov5n.onnx 2>/dev/null || \
    echo -e "${RED}❌ Failed to download model. Using placeholder.${NC}"
else
    echo -e "${GREEN}✅ Model found: ./models/yolov5n.onnx${NC}"
fi

echo -e "${BLUE}Starting server...${NC}"
node server.js &

# Wait a bit for server to start
sleep 3

echo -e "${YELLOW}Starting ngrok tunnel...${NC}"
npx ngrok http 3000 > ngrok.log 2>&1 &

# Wait for ngrok to start
sleep 5

# Get ngrok URL
NGROK_URL=$(curl -s http://localhost:4040/api/tunnels | jq -r '.tunnels[0].public_url')
if [ -z "$NGROK_URL" ] || [ "$NGROK_URL" = "null" ]; then
    echo -e "${RED}❌ Failed to get ngrok URL. Check ngrok.log for details.${NC}"
    echo -e "${YELLOW}Using localhost instead...${NC}"
    NGROK_URL="http://localhost:3000"
else
    echo -e "${GREEN}✅ Ngrok tunnel established!${NC}"
fi

echo -e "${GREEN}✅ App started successfully!${NC}"
echo -e "${BLUE}👉 Local URL: ${YELLOW}http://localhost:3000${NC}"
echo -e "${BLUE}👉 Public URL: ${YELLOW}$NGROK_URL${NC}"
echo -e "${BLUE}👉 Use the public URL on your phone to scan the QR code${NC}"
echo -e "${BLUE}👉 Run benchmark: ${YELLOW}./bench/run_bench.sh --duration 30${NC}"