// Lightweight metrics tracker
const Metrics = (() => {
  let count = 0;
  let totalTime = 0;
  let fps = 0;

  function reset() {
    count = 0;
    totalTime = 0;
    fps = 0;
  }

  function addInference(timeMs) {
    count++;
    totalTime += timeMs;
    fps = count / (totalTime / 1000);
  }

  function get() {
    return {
      inferences: count,
      avgMs: count ? totalTime / count : 0,
      fps: fps,
      timestamp: new Date().toISOString(),
    };
  }

  // ✅ alias for compatibility with app.js
  function snapshot() {
    return get();
  }

  return { reset, addInference, get, snapshot };
})();
