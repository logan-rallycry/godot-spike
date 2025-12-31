import "dotenv/config";
import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { WebSocketServer, WebSocket } from "ws";
import { verifyToken, extractTokenFromHeader, TokenPayload } from "./auth";
import { GameManager } from "./game/GameManager";
import {
  ClientMessage,
  ServerMessage,
  WelcomeMessage,
  PlayerJoinedMessage,
  PlayerLeftMessage,
} from "./game/types";

const PORT = parseInt(process.env.PORT || "3001", 10);
const TICK_RATE = 20; // 20 updates per second
const TICK_INTERVAL = 1000 / TICK_RATE;

// Initialize Express
const app = express();
app.use(cors());
app.use(express.json());

// Create HTTP server
const httpServer = createServer(app);

// Initialize game manager
const gameManager = new GameManager();

// Track connected clients
interface ConnectedClient {
  id: string;
  socket: WebSocket | any; // WebSocket or Socket.IO socket
  isSocketIO: boolean;
  auth: TokenPayload;
}

const clients = new Map<string, ConnectedClient>();

// ==================== HTTP Endpoints ====================

// Health check endpoint (for Cloud Run wake-up)
app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    players: gameManager.getPlayerCount(),
    uptime: process.uptime(),
  });
});

// Ping endpoint for keeping Cloud Run alive
app.get("/ping", (req, res) => {
  res.json({ pong: Date.now() });
});

// Game stats
app.get("/stats", (req, res) => {
  res.json({
    players: gameManager.getPlayerCount(),
    worldSize: gameManager.worldSize,
  });
});

// ==================== Socket.IO Setup ====================

const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGIN || "*",
    methods: ["GET", "POST"],
  },
  path: "/socket.io",
});

io.on("connection", (socket) => {
  console.log("Socket.IO client connected:", socket.id);

  let clientAuth: TokenPayload | null = null;
  let playerId: string | null = null;

  socket.on("player:join", (data: { token: string }) => {
    const auth = verifyToken(data.token);
    if (!auth) {
      socket.emit("error", { message: "Invalid token" });
      socket.disconnect();
      return;
    }

    clientAuth = auth;
    playerId = auth.userId;

    // Add player to game
    const player = gameManager.addPlayer(
      playerId,
      auth.isGuest ? `Guest_${playerId.slice(0, 6)}` : playerId,
      auth.isGuest
    );

    // Store client reference
    clients.set(playerId, {
      id: playerId,
      socket,
      isSocketIO: true,
      auth,
    });

    // Send welcome message
    const welcome: WelcomeMessage = {
      type: "welcome",
      playerId,
      worldSize: gameManager.worldSize,
    };
    socket.emit("welcome", welcome);

    // Notify other players
    const joinedMsg: PlayerJoinedMessage = {
      type: "player:joined",
      id: playerId,
      x: player.position.x,
      y: player.position.y,
      hue: player.hue,
      name: player.name,
    };
    socket.broadcast.emit("player:joined", joinedMsg);

    console.log(
      `Player joined: ${playerId} (${auth.isGuest ? "guest" : "discord"})`
    );
  });

  socket.on("player:input", (data) => {
    if (!playerId) return;
    gameManager.updatePlayerInput(
      playerId,
      data.x,
      data.y,
      data.dx,
      data.dy,
      data.boosting,
      data.segments
    );
  });

  socket.on("player:spawn", (data) => {
    if (!playerId) return;
    gameManager.spawnPlayerAt(playerId, data.x, data.y, data.hue);
  });

  socket.on("food:eaten", (data) => {
    if (!playerId) return;
    gameManager.eatFood(data.foodId, playerId);
  });

  socket.on("player:died", () => {
    if (!playerId) return;
    const deathMsg = gameManager.playerDied(playerId);
    if (deathMsg) {
      io.emit("player:died", deathMsg);
      broadcastToWS(deathMsg);
    }
  });

  socket.on("disconnect", () => {
    if (playerId) {
      gameManager.removePlayer(playerId);
      clients.delete(playerId);

      const leftMsg: PlayerLeftMessage = {
        type: "player:left",
        id: playerId,
      };
      socket.broadcast.emit("player:left", leftMsg);
      broadcastToWS(leftMsg);

      console.log(`Player left: ${playerId}`);
    }
  });
});

// ==================== Raw WebSocket Setup ====================
// For Godot clients that don't use Socket.IO

const wss = new WebSocketServer({ noServer: true });

wss.on("connection", (ws, request) => {
  let clientAuth: TokenPayload | null = null;
  let playerId: string | null = null;

  ws.on("message", (data) => {
    try {
      const rawData = data.toString();
      const message: ClientMessage = JSON.parse(rawData);

      switch (message.type) {
        case "player:join": {
          const auth = verifyToken(message.token);
          if (!auth) {
            ws.send(
              JSON.stringify({ type: "error", message: "Invalid token" })
            );
            ws.close();
            return;
          }

          clientAuth = auth;
          playerId = auth.userId;

          const player = gameManager.addPlayer(
            playerId,
            auth.isGuest ? `Guest_${playerId.slice(0, 6)}` : playerId,
            auth.isGuest
          );

          clients.set(playerId, {
            id: playerId,
            socket: ws,
            isSocketIO: false,
            auth,
          });

          const welcome: WelcomeMessage = {
            type: "welcome",
            playerId,
            worldSize: gameManager.worldSize,
          };
          ws.send(JSON.stringify(welcome));

          const joinedMsg: PlayerJoinedMessage = {
            type: "player:joined",
            id: playerId,
            x: player.position.x,
            y: player.position.y,
            hue: player.hue,
            name: player.name,
          };
          broadcastToOthers(playerId, joinedMsg);

          console.log(`Player joined (WS): ${playerId}`);
          break;
        }

        case "player:input": {
          if (!playerId) return;
          gameManager.updatePlayerInput(
            playerId,
            message.x,
            message.y,
            message.dx,
            message.dy,
            message.boosting,
            message.segments
          );
          break;
        }

        case "player:spawn": {
          if (!playerId) return;
          gameManager.spawnPlayerAt(
            playerId,
            message.x,
            message.y,
            message.hue
          );
          break;
        }

        case "food:eaten": {
          if (!playerId) return;
          gameManager.eatFood(message.foodId, playerId);
          break;
        }

        case "player:died": {
          if (!playerId) return;
          const deathMsg = gameManager.playerDied(playerId);
          if (deathMsg) {
            broadcastToAll(deathMsg);
          }
          break;
        }
      }
    } catch (error) {
      console.error("Error processing WebSocket message:", error);
    }
  });

  ws.on("close", () => {
    if (playerId) {
      gameManager.removePlayer(playerId);
      clients.delete(playerId);

      const leftMsg: PlayerLeftMessage = {
        type: "player:left",
        id: playerId,
      };
      broadcastToAll(leftMsg);

      console.log(`Player left (WS): ${playerId}`);
    }
  });

  ws.on("error", (error) => {
    console.error("WebSocket error:", error);
  });
});

// Handle WebSocket upgrade for raw WS connections
httpServer.on("upgrade", (request, socket, head) => {
  const pathname = request.url || "";

  // Socket.IO handles its own upgrades
  if (pathname.startsWith("/socket.io")) {
    return;
  }

  // Handle raw WebSocket on /ws path
  if (pathname.startsWith("/ws")) {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  } else {
    socket.destroy();
  }
});

// ==================== Game Loop ====================

function broadcastToAll(message: ServerMessage): void {
  const data = JSON.stringify(message);

  // Socket.IO clients
  io.emit(message.type, message);

  // Raw WebSocket clients
  for (const client of clients.values()) {
    if (!client.isSocketIO && client.socket.readyState === WebSocket.OPEN) {
      client.socket.send(data);
    }
  }
}

function broadcastToOthers(excludeId: string, message: ServerMessage): void {
  const data = JSON.stringify(message);

  for (const [id, client] of clients) {
    if (id === excludeId) continue;

    if (client.isSocketIO) {
      client.socket.emit(message.type, message);
    } else if (client.socket.readyState === WebSocket.OPEN) {
      client.socket.send(data);
    }
  }
}

function broadcastToWS(message: ServerMessage): void {
  const data = JSON.stringify(message);

  for (const client of clients.values()) {
    if (!client.isSocketIO && client.socket.readyState === WebSocket.OPEN) {
      client.socket.send(data);
    }
  }
}

// Game tick loop
setInterval(() => {
  // Process game tick
  const foodSpawn = gameManager.tick();
  if (foodSpawn) {
    broadcastToAll(foodSpawn);
  }

  // Broadcast state to all clients
  const state = gameManager.getState();
  broadcastToAll(state);
}, TICK_INTERVAL);

// ==================== Start Server ====================

httpServer.listen(PORT, () => {
  console.log(`
🐍 Snake Multiplayer Server
===========================
HTTP:      http://localhost:${PORT}
WebSocket: ws://localhost:${PORT}/ws
Socket.IO: ws://localhost:${PORT}/socket.io

Endpoints:
- GET /health - Health check
- GET /ping   - Keep-alive ping
- GET /stats  - Game statistics
`);
});
