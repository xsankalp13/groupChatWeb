import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { parse } from "url";

const dev = process.env.NODE_ENV !== "production";
const hostname = "0.0.0.0";
const port = 3000;
// when using middleware `hostname` and `port` must be provided below
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

type User = {
  id: string;
  name: string;
  color?: string;
  avatarUrl?: string;
};

type Message = {
  id: string;
  sender: string;
  text: string;
  system?: boolean;
  color?: string;
  avatarUrl?: string;
};

type Room = {
  id: string;
  users: User[];
  messages: Message[];
};

const rooms: Record<string, Room> = {};
const roomTimeouts: Record<string, NodeJS.Timeout> = {};

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url!, true);
    handle(req, res, parsedUrl);
  });

  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"]
    }
  });

  io.on("connection", (socket) => {


    socket.on("create-room", (name: string, { color, avatarUrl }: { color?: string, avatarUrl?: string } = {}, callback) => {
      const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
      rooms[roomId] = {
        id: roomId,
        users: [{ id: socket.id, name, color, avatarUrl }],
        messages: [{ id: "system", sender: "System", text: `Room ${roomId} created`, system: true }],
      };
      if (roomTimeouts[roomId]) {
        clearTimeout(roomTimeouts[roomId]);
        delete roomTimeouts[roomId];
      }
      socket.join(roomId);
      callback(roomId);
    });

    socket.on("join-room", ({ roomId, name, color, avatarUrl }: { roomId: string; name: string, color?: string, avatarUrl?: string }, callback) => {
      if (!rooms[roomId]) {
        // Check if it's currently marked for deletion (optional, but good for race conditions)
        console.log(`[ROOM] Failed join attempt for ${roomId} by ${socket.id} (${name}) - Room not found. Active rooms: ${Object.keys(rooms).join(", ")}`);
        callback({ error: "Room not found" });
        return;
      }

      // Clear deletion timeout if exists
      if (roomTimeouts[roomId]) {
        clearTimeout(roomTimeouts[roomId]);
        delete roomTimeouts[roomId];
      }

      rooms[roomId].users.push({ id: socket.id, name, color, avatarUrl });
      socket.join(roomId);

      // Notify others
      socket.to(roomId).emit("user-joined", name);
      callback({ success: true, messages: rooms[roomId].messages });
    });

    socket.on("send-message", ({ roomId, message }: { roomId: string; message: string }) => {
      if (rooms[roomId]) {
        const msg: Message = { id: Math.random().toString(36), sender: "User", text: message };
        // Find sender name
        const user = rooms[roomId].users.find(u => u.id === socket.id);
        if (user) {
          msg.sender = user.name;
          msg.color = user.color;
          msg.avatarUrl = user.avatarUrl;
        }

        rooms[roomId].messages.push(msg);
        io.to(roomId).emit("receive-message", msg);
      }
    });

    socket.on("disconnect", () => {
      // Find room user was in
      for (const roomId in rooms) {
        const room = rooms[roomId];
        const userIndex = room.users.findIndex(u => u.id === socket.id);
        if (userIndex !== -1) {
          const user = room.users[userIndex];
          room.users.splice(userIndex, 1);
          socket.to(roomId).emit("user-left", user.name);

          if (room.users.length === 0) {
            console.log(`[ROOM] ${roomId} is empty. Scheduling deletion in 1 hour...`);
            roomTimeouts[roomId] = setTimeout(() => {
              if (rooms[roomId] && rooms[roomId].users.length === 0) {
                delete rooms[roomId];
                delete roomTimeouts[roomId];
                console.log(`[ROOM] ${roomId} deleted (timeout expired).`);
              }
            }, 3600000); // 1 hour grace period
          }
          break;
        }
      }
    });
  });

  httpServer
    .once("error", (err) => {
      console.error(err);
      process.exit(1);
    })
    .listen(port, () => {
      console.log(`> Ready on http://localhost:${port}`);
      console.log(`> Network access: http://192.168.1.100:${port}`);
    });
});
