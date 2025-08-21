// public/webrtc.js - ADD DEBUG VERSION
const WebRTC = (() => {
  let pc = null;
  let ws = null;
  let localStream = null;
  let currentRoom = "room1";
  let currentRole = null;

  const sendQueue = [];

  function safeSend(obj) {
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn("⚠️ WS not open, queuing", obj);
      sendQueue.push(obj);
      return;
    }
    console.log("📤 Sending:", JSON.stringify(obj).substring(0, 100) + "...");
    ws.send(JSON.stringify(obj));
  }

  function flushQueue() {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    while (sendQueue.length) {
      const m = sendQueue.shift();
      try { 
        console.log("📤 Flushing:", JSON.stringify(m).substring(0, 100) + "...");
        ws.send(JSON.stringify(m)); 
      } catch (e) { console.error("WS send failed", e); }
    }
  }

  function closeWS() {
    if (ws) {
      console.log("🔌 Closing WebSocket");
      ws.onopen = ws.onmessage = ws.onclose = null;
      try { ws.close(); } catch {}
      ws = null;
    }
  }

  function getWebSocketURL(room, role) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws?room=${room}&role=${role}`;
    console.log("🌐 WebSocket URL:", url);
    return url;
  }

  async function createPeer() {
    if (pc) {
      console.log("♻️ Reusing existing PeerConnection");
      return pc;
    }

    console.log("🆕 Creating new PeerConnection");
    pc = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        console.log("🧊 ICE candidate generated");
        safeSend({ candidate: event.candidate });
      }
    };

    pc.ontrack = (event) => {
      console.log("🎥 Track received:", event.track.kind);
      const remoteVid = document.getElementById("remoteVideo");
      if (remoteVid && event.streams && event.streams[0]) {
        console.log("📹 Attaching remote stream to video element");
        remoteVid.srcObject = event.streams[0];
        
        // Add event listeners to debug video state
        remoteVid.onloadedmetadata = () => {
          console.log("📏 Video metadata loaded");
        };
        remoteVid.onloadstart = () => {
          console.log("🚀 Video load started");
        };
        remoteVid.onplaying = () => {
          console.log("▶️ Video started playing");
        };
      }
    };

    pc.onconnectionstatechange = () => {
      console.log("🔌 PeerConnection state:", pc.connectionState);
    };

    pc.onsignalingstatechange = () => {
      console.log("📶 Signaling state:", pc.signalingState);
    };

    pc.oniceconnectionstatechange = () => {
      console.log("❄️ ICE connection state:", pc.iceConnectionState);
    };

    return pc;
  }

  async function startPublisher(stream) {
    console.log("🎬 Starting Publisher");
    currentRole = "pub";
    await createPeer();

    localStream = stream;

    // Preview
    const localVid = document.getElementById("localVideo");
    if (localVid) {
      localVid.srcObject = localStream;
      console.log("📷 Local video preview set");
    }

    // Attach tracks
    localStream.getTracks().forEach((t) => {
      console.log("➕ Adding track:", t.kind);
      pc.addTrack(t, localStream);
    });

    // Open WS
    closeWS();
    const wsUrl = getWebSocketURL(currentRoom, 'pub');
    ws = new WebSocket(wsUrl);

    ws.onopen = async () => {
      console.log("✅ Publisher WebSocket connected");
      flushQueue();
      const offer = await pc.createOffer();
      console.log("📝 Created offer");
      await pc.setLocalDescription(offer);
      console.log("📤 Setting local description and sending offer");
      safeSend({ sdp: pc.localDescription });
    };

    ws.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(ev.data.toString());
        console.log("📩 Publisher received:", Object.keys(msg).join(', '));
        
        if (msg.sdp) {
          console.log("📥 Received SDP:", msg.sdp.type);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          console.log("✅ Remote description set");
        } else if (msg.candidate) {
          console.log("🧊 Received ICE candidate");
          try { 
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
            console.log("✅ ICE candidate added");
          } catch (err) { 
            console.error("❌ ICE add error:", err); 
          }
        }
      } catch (error) {
        console.error("❌ Error parsing message:", error);
      }
    };

    ws.onclose = () => console.warn("⚠️ Publisher WebSocket closed");
    ws.onerror = (error) => console.error("❌ WebSocket error:", error);
  }

  async function startViewer() {
    console.log("👀 Starting Viewer");
    currentRole = "view";
    await createPeer();

    // Add transceivers for receiving
    try {
      pc.addTransceiver('video', { direction: 'recvonly' });
      console.log("📹 Added video transceiver (recvonly)");
      pc.addTransceiver('audio', { direction: 'recvonly' });
      console.log("🔊 Added audio transceiver (recvonly)");
    } catch (error) {
      console.warn("⚠️ Could not add transceivers:", error);
    }

    // Open WS
    closeWS();
    const wsUrl = getWebSocketURL(currentRoom, 'view');
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log("✅ Viewer WebSocket connected");
      flushQueue();
    };

    ws.onmessage = async (ev) => {
      try {
        const msg = JSON.parse(ev.data.toString());
        console.log("📩 Viewer received:", Object.keys(msg).join(', '));
        
        if (msg.sdp) {
          console.log("📥 Received SDP:", msg.sdp.type);
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          console.log("✅ Remote description set");
          
          if (msg.sdp.type === "offer") {
            console.log("📝 Creating answer");
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            console.log("📤 Sending answer");
            safeSend({ sdp: pc.localDescription });
          }
        } else if (msg.candidate) {
          console.log("🧊 Received ICE candidate");
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
            console.log("✅ ICE candidate added");
          } catch (err) {
            console.error("❌ ICE add error:", err);
          }
        }
      } catch (error) {
        console.error("❌ Error parsing message:", error);
      }
    };

    ws.onclose = () => console.warn("⚠️ Viewer WebSocket closed");
    ws.onerror = (error) => console.error("❌ WebSocket error:", error);
  }

  function leave() {
    console.log("👋 Leaving room");
    currentRole = null;
    sendQueue.length = 0;
    closeWS();
    if (pc) {
      try { pc.getSenders().forEach(s => s.track && s.track.stop()); } catch {}
      try { pc.close(); } catch {}
      pc = null;
      console.log("✅ PeerConnection closed");
    }
    if (localStream) {
      try { localStream.getTracks().forEach(t => t.stop()); } catch {}
      localStream = null;
      console.log("✅ Local stream stopped");
    }
  }

  function getParams() {
    const u = new URLSearchParams(window.location.search);
    return {
      role: u.get("role") || null,
      room: u.get("room") || "room1",
    };
  }

  return {
    startPublisher,
    startViewer,
    leave,
    getParams,
  };
})();

window.WebRTC = WebRTC;