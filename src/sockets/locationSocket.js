import { Server } from 'socket.io';
import { config } from '../config/env.js';
import { sessionParser } from '../config/session.js';
import { buildLocationEvent } from '../services/locationEvents.js';
import { publishLocationEvent } from '../services/kafka.js';

const connectedUsers = new Map();

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    picture: user.picture,
  };
}

export function attachLocationSocket(server) {
  const io = new Server(server, {
    cors: {
      origin: config.appBaseUrl,
      credentials: true,
    },
  });

  io.engine.use((req, res, next) => {
    sessionParser(req, res, next);
  });

  io.on('connection', (socket) => {
    const user = socket.request.session?.user || null;
    socket.data.user = user;

    if (user) {
      connectedUsers.set(user.id, {
        socketId: socket.id,
        user: publicUser(user),
        connectedAt: new Date().toISOString(),
      });
    }

    socket.emit('socket:ready', {
      socketId: socket.id,
      user: publicUser(user),
      canShareLocation: Boolean(user),
      connectedUsers: connectedUsers.size,
    });

    io.emit('presence:update', {
      connectedUsers: connectedUsers.size,
      users: Array.from(connectedUsers.values()).map((entry) => entry.user),
    });

    socket.on('location:update', async (payload, ack) => {
      if (!socket.data.user) {
        const response = { ok: false, error: 'Login required to share location.' };
        if (typeof ack === 'function') ack(response);
        socket.emit('location:error', response);
        return;
      }

      try {
        const event = buildLocationEvent({
          payload: payload || {},
          user: socket.data.user,
          socketId: socket.id,
        });

        await publishLocationEvent(event);
        if (typeof ack === 'function') ack({ ok: true, eventId: event.eventId });
      } catch (error) {
        const response = { ok: false, error: error.message || 'Invalid location update.' };
        if (typeof ack === 'function') ack(response);
        socket.emit('location:error', response);
      }
    });

    socket.on('disconnect', () => {
      if (socket.data.user) {
        connectedUsers.delete(socket.data.user.id);
      }

      io.emit('presence:update', {
        connectedUsers: connectedUsers.size,
        users: Array.from(connectedUsers.values()).map((entry) => entry.user),
      });
    });
  });

  return io;
}
