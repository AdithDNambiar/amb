const Overlay = (() => {
  const video = () => document.getElementById('rxVideo');
  const canvas = () => document.getElementById('overlay');
  let show = true;

  function toggle() { 
    show = !show; 
    if (!show) clear(); 
  }

  function clear() {
    const c = canvas().getContext('2d');
    c.clearRect(0, 0, canvas().width, canvas().height);
  }

  function draw(detections) {
    if (!show) return;
    const v = video();
    const cnv = canvas();
    const c = cnv.getContext('2d');
    cnv.width = v.videoWidth;
    cnv.height = v.videoHeight;

    // Clear previous drawings
    c.clearRect(0, 0, cnv.width, cnv.height);

    // Styles
    c.lineWidth = 2;
    c.font = "16px Arial";
    c.strokeStyle = "lime";
    c.fillStyle = "yellow";

    detections.forEach(d => {
      const x = d.xmin * cnv.width;
      const y = d.ymin * cnv.height;
      const w = (d.xmax - d.xmin) * cnv.width;
      const h = (d.ymax - d.ymin) * cnv.height;

      // Draw bounding box
      c.strokeRect(x, y, w, h);

      // Label with confidence
      const label = `${d.label} ${(d.score * 100).toFixed(0)}%`;

      // Background for label
      c.fillStyle = "rgba(0,0,0,0.6)";
      c.fillRect(x, y > 20 ? y - 20 : y + 5, c.measureText(label).width + 8, 18);

      // Label text
      c.fillStyle = "yellow";
      c.fillText(label, x + 4, y > 20 ? y - 6 : y + 18);
    });
  }

  return { toggle, draw, clear };
})();
