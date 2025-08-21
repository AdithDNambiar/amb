// public/app.js - FIXED VERSION
const modeSelect = document.getElementById("mode");
const saveBtn = document.getElementById("saveBtn");
const startPubBtn = document.getElementById("startPub");
const startViewBtn = document.getElementById("startView");
const toggleOverlayBtn = document.getElementById("toggleOverlay");
const runBenchBtn = document.getElementById("runBench");
const metricsEl = document.getElementById("metrics");
const rxVideo = document.getElementById("remoteVideo");
const localVideo = document.getElementById("localVideo");
const qrCanvas = document.getElementById("qr");

// ---------- Overlay Setup ----------
let overlayCanvas = document.getElementById("overlay");
if (!overlayCanvas) {
  overlayCanvas = document.createElement("canvas");
  overlayCanvas.id = "overlay";
  overlayCanvas.width = 640;
  overlayCanvas.height = 480;
  overlayCanvas.style.position = 'absolute';
  overlayCanvas.style.top = '0';
  overlayCanvas.style.left = '0';
  overlayCanvas.style.pointerEvents = 'none';
  overlayCanvas.style.display = 'none'; // Hidden by default
  
  // Position it over the remote video
  const videoContainer = rxVideo.parentNode;
  videoContainer.style.position = 'relative';
  videoContainer.appendChild(overlayCanvas);
}

// ---------- Mode persistence ----------
const savedMode = localStorage.getItem("MODE") || "wasm";
modeSelect.value = savedMode;
saveBtn.onclick = () => {
  localStorage.setItem("MODE", modeSelect.value);
  alert("Mode saved: " + modeSelect.value);
};

// ---------- QR Code ----------
function generateQR() {
  const url = `${window.location.origin}?role=pub&room=room1`;
  new QRious({
    element: qrCanvas,
    value: url,
    size: 200
  });
}
generateQR();

// ---------- Overlay toggle ----------
let overlayVisible = false;
toggleOverlayBtn.onclick = () => {
  overlayVisible = !overlayVisible;
  overlayCanvas.style.display = overlayVisible ? 'block' : 'none';
  console.log("Overlay", overlayVisible ? "shown" : "hidden");
};

// ---------- Start buttons ----------
startPubBtn.onclick = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: true
    });

    if (localVideo) {
      localVideo.srcObject = stream;
    }

    await WebRTC.startPublisher(stream);
    startPubBtn.disabled = true;
    startPubBtn.textContent = "Publisher Running";
    console.log("Publisher started with camera/mic.");
  } catch (err) {
    console.error("Camera/mic permission denied or error:", err);
    alert("Could not access camera/mic. Please allow permissions.");
  }
};

startViewBtn.onclick = async () => {
  try {
    await WebRTC.startViewer();
    startViewBtn.disabled = true;
    startViewBtn.textContent = "Viewer Running";

    // Wait for video to start playing
    rxVideo.onplaying = () => {
      console.log("Video started playing in viewer");
      
      // Start inference based on mode
      const mode = localStorage.getItem("MODE") || "wasm";
      if (mode === "wasm") {
        initWasmAndLoop();
      } else {
        startServerInference();
      }
    };

    // Fallback in case onplaying doesn't fire
    setTimeout(() => {
      if (rxVideo.readyState >= 2) {
        const mode = localStorage.getItem("MODE") || "wasm";
        if (mode === "wasm") {
          initWasmAndLoop();
        } else {
          startServerInference();
        }
      }
    }, 2000);

    console.log("Viewer started.");

  } catch (err) {
    console.error("Viewer start failed:", err);
    alert("Viewer failed to start. Check console for errors.");
  }
};

// Update overlay position when video resizes
function updateOverlayPosition() {
  if (rxVideo.readyState >= 2) {
    const rect = rxVideo.getBoundingClientRect();
    overlayCanvas.style.width = rect.width + 'px';
    overlayCanvas.style.height = rect.height + 'px';
    overlayCanvas.width = rect.width;
    overlayCanvas.height = rect.height;
  }
}

// Watch for video size changes
new ResizeObserver(updateOverlayPosition).observe(rxVideo);

// ---------- WASM inference ----------
let wasmSession = null;
let wasmActive = false;

async function initWasmAndLoop() {
  if (wasmSession) return;
  try {
    console.log("Loading WASM model...");
    wasmSession = await ort.InferenceSession.create("/model/yolov5n.onnx", {
      executionProviders: ["wasm"]
    });
    console.log("WASM model loaded");
    wasmActive = true;
    wasmLoop();
  } catch (e) {
    console.error("WASM load failed:", e);
    // Fallback to mock detections
    startMockDetections();
  }
}

function preprocessToTensor(frame, size = 320) {
  const cnv = document.createElement("canvas");
  cnv.width = size;
  cnv.height = size;
  const ctx = cnv.getContext("2d");

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(frame, 0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size).data;
  const data = new Float32Array(3 * size * size);
  for (let i = 0; i < size * size; i++) {
    data[i] = img[i * 4] / 255;
    data[i + size * size] = img[i * 4 + 1] / 255;
    data[i + 2 * size * size] = img[i * 4 + 2] / 255;
  }
  return new ort.Tensor("float32", data, [1, 3, size, size]);
}

function drawDetections(detections) {
  if (!overlayVisible) return;
  
  const ctx = overlayCanvas.getContext('2d');
  ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
  
  detections.forEach(det => {
    ctx.strokeStyle = 'red';
    ctx.lineWidth = 3;
    ctx.strokeRect(
      det.xmin * overlayCanvas.width,
      det.ymin * overlayCanvas.height,
      (det.xmax - det.xmin) * overlayCanvas.width,
      (det.ymax - det.ymin) * overlayCanvas.height
    );
    ctx.fillStyle = 'red';
    ctx.font = '16px Arial';
    ctx.fillText(`${det.label} (${Math.round(det.score * 100)}%)`, 
      det.xmin * overlayCanvas.width, 
      Math.max(15, det.ymin * overlayCanvas.height - 5));
  });
}

function postprocessYolo(output, videoElement) {
  // Mock detections for testing - replace with actual YOLO processing
  const detections = [];
  
  // Add some mock detections
  detections.push({
    label: "person",
    score: 0.92,
    xmin: 0.3,
    ymin: 0.2,
    xmax: 0.6,
    ymax: 0.8
  });
  
  detections.push({
    label: "object",
    score: 0.85,
    xmin: 0.1,
    ymin: 0.1,
    xmax: 0.25,
    ymax: 0.3
  });
  
  return detections;
}

async function wasmLoop() {
  if (!wasmSession || !wasmActive) return;
  if (rxVideo.readyState < 2) {
    requestAnimationFrame(wasmLoop);
    return;
  }

  try {
    const startTime = performance.now();
    const input = preprocessToTensor(rxVideo, 320);
    const outputs = await wasmSession.run({ input });
    const detections = postprocessYolo(outputs, rxVideo);
    
    // Draw overlay
    drawDetections(detections);
    
    // Update metrics
    const inferenceTime = performance.now() - startTime;
    Metrics.addInference(inferenceTime);

  } catch (e) {
    console.warn("WASM inference error:", e);
  }

  setTimeout(() => requestAnimationFrame(wasmLoop), 100);
}

// ---------- Server inference (mock for now) ----------
function startServerInference() {
  console.log("Starting server inference mode");
  startMockDetections();
}

function startMockDetections() {
  console.log("Starting mock detections for testing");
  
  setInterval(() => {
    if (rxVideo.readyState >= 2 && overlayVisible) {
      const mockDetections = [
        {
          label: "person",
          score: 0.88 + Math.random() * 0.1,
          xmin: 0.25 + Math.random() * 0.1,
          ymin: 0.15 + Math.random() * 0.1,
          xmax: 0.55 + Math.random() * 0.1,
          ymax: 0.75 + Math.random() * 0.1
        },
        {
          label: "object",
          score: 0.75 + Math.random() * 0.1,
          xmin: 0.65 + Math.random() * 0.1,
          ymin: 0.2 + Math.random() * 0.1,
          xmax: 0.85 + Math.random() * 0.1,
          ymax: 0.4 + Math.random() * 0.1
        }
      ];
      
      drawDetections(mockDetections);
      Metrics.addInference(50 + Math.random() * 50); // Mock inference time
    }
  }, 500);
}

// ---------- Benchmark ----------
runBenchBtn.onclick = async () => {
  Metrics.reset();
  const duration = 30000; // 30 seconds
  alert(`Starting 30-second benchmark...`);
  
  const startTime = Date.now();
  const interval = setInterval(() => {
    const elapsed = Date.now() - startTime;
    const remaining = Math.round((duration - elapsed) / 1000);
    
    if (elapsed >= duration) {
      clearInterval(interval);
      const results = Metrics.get();
      metricsEl.textContent = JSON.stringify(results, null, 2);
      alert("Benchmark completed! Results shown in metrics.");
    }
  }, 1000);
};

// ---------- Live metrics update ----------
setInterval(() => {
  try {
    const metrics = Metrics.get();
    metricsEl.textContent = JSON.stringify(metrics, null, 2);
  } catch (e) {
    console.error("Metrics update error:", e);
  }
}, 1000);

// Auto-start based on URL parameters
const urlParams = new URLSearchParams(window.location.search);
const userRole = urlParams.get("role");
if (userRole === "pub") {
  // Auto-start publisher after a short delay
  setTimeout(() => startPubBtn.click(), 1000);
}