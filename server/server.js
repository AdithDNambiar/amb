// server/server.js - WITH STORE AND FORWARD
import express from 'express';
import { WebSocketServer } from 'ws';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';

// Get __dirname equivalent for ES6 modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

// Serve static files from the frontend/public directory
app.use(express.static(path.join(__dirname, '..', 'frontend', 'public')));

// Serve models
app.use('/model', express.static(path.join(__dirname, '..', 'models')));

// Root → index.html
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'frontend', 'public', 'index.html'));
});

// Metrics API
app.use(express.json({ limit: '1mb' }));
app.post('/metrics', (req, res) => {
  global._lastMetrics = req.body;
  res.json({ ok: true });
});

app.get('/metrics', (req, res) => {
  res.json(global._lastMetrics || {});
});

// WebSocket Server
const wss = new WebSocketServer({ server });

// Store connections by room
const rooms = new Map();

wss.on('connection', (ws, req) => {
  try {
    // Parse query parameters
    const url = new URL(req.url, `http://${req.headers.host}`);
    const roomName = url.searchParams.get('room');
    const role = url.searchParams.get('role');

    console.log(`🔗 New connection: Room=${roomName}, Role=${role}`);

    if (!roomName || !role) {
      ws.close(1008, 'Missing room or role');
      return;
    }

    // Initialize room if it doesn't exist
    if (!rooms.has(roomName)) {
      rooms.set(roomName, { 
        publisher: null, 
        viewers: new Set(),
        pendingMessages: [] // Store messages for late-joining viewers
      });
      console.log(`🏠 Created new room: ${roomName}`);
    }

    const room = rooms.get(roomName);

    if (role === 'pub') {
      // Replace existing publisher
      if (room.publisher) {
        console.log(`🔁 Replacing existing publisher in room: ${roomName}`);
        room.publisher.close();
      }
      room.publisher = ws;
      room.pendingMessages = []; // Clear old messages when new publisher joins
      console.log(`🎥 Publisher joined room: ${roomName}`);
      
      // Send welcome message to publisher
      ws.send(JSON.stringify({ type: 'welcome', role: 'publisher', room: roomName }));
      
    } else if (role === 'view') {
      room.viewers.add(ws);
      console.log(`👀 Viewer joined room: ${roomName}. Total viewers: ${room.viewers.size}`);
      
      // Send welcome message to viewer
      ws.send(JSON.stringify({ type: 'welcome', role: 'viewer', room: roomName }));
      
      // Send any pending messages to the new viewer
      if (room.pendingMessages.length > 0) {
        console.log(`📨 Sending ${room.pendingMessages.length} pending messages to new viewer`);
        room.pendingMessages.forEach(message => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(message);
          }
        });
      }
    }

    // Handle messages
    ws.on('message', (data) => {
      try {
        const message = data.toString();
        console.log(`📨 Received message from ${role}: ${message.substring(0, 100)}...`);
        
        if (role === 'pub') {
          // Store message for future viewers
          room.pendingMessages.push(message);
          
          // Relay from publisher to ALL current viewers
          room.viewers.forEach(viewerWs => {
            if (viewerWs.readyState === WebSocket.OPEN) {
              console.log(`📤 Relaying to viewer: ${message.substring(0, 50)}...`);
              viewerWs.send(message);
            }
          });
        } else if (role === 'view') {
          // Relay from viewer to publisher ONLY
          if (room.publisher && room.publisher.readyState === WebSocket.OPEN) {
            console.log(`📤 Relaying to publisher: ${message.substring(0, 50)}...`);
            room.publisher.send(message);
          }
        }
      } catch (error) {
        console.error('❌ Error handling message:', error);
      }
    });

    // Handle cleanup on close
    ws.on('close', () => {
      console.log(`🔌 Connection closed: Role=${role}, Room=${roomName}`);
      
      if (role === 'pub') {
        if (room.publisher === ws) {
          room.publisher = null;
          room.pendingMessages = []; // Clear messages when publisher leaves
          console.log(`🎥 Publisher left room: ${roomName}`);
        }
      } else if (role === 'view') {
        room.viewers.delete(ws);
        console.log(`👀 Viewer left room: ${roomName}. Remaining viewers: ${room.viewers.size}`);
      }

      // Clean up empty rooms
      if (!room.publisher && room.viewers.size === 0) {
        rooms.delete(roomName);
        console.log(`🗑️ Room ${roomName} deleted (empty)`);
      }
    });

    ws.on('error', (error) => {
      console.error('❌ WebSocket error:', error);
    });

  } catch (error) {
    console.error('❌ Connection error:', error);
    ws.close();
  }
});

// Start server
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Server running on http://0.0.0.0:${PORT}`);
  console.log(`✅ WebSocket server ready on ws://0.0.0.0:${PORT}`);
});