/**
 * ╔══════════════════════════════════════════╗
 * ║        POKIE TAG — Game Server           ║
 * ║  Pure Node.js · No framework · Free      ║
 * ╚══════════════════════════════════════════╝
 *
 * Run:  node server.js
 * Needs: npm install ws
 */

const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;

// ─────────────────────────────────────────────
// DATA STRUCTURES
// ─────────────────────────────────────────────
//
// rooms[code] = {
//   code, hostId, gameDur, status: 'lobby'|'playing',
//   players: { [peerId]: { peerId, username, avatar, isEmoji } }
// }
// clients[peerId] = { ws, roomCode }
//
const rooms   = {};
const clients = {};

// ─────────────────────────────────────────────
// SERVER BOOT
// ─────────────────────────────────────────────
const wss = new WebSocketServer({ port: PORT });
console.log(`\n🎮  Pokie Tag server  →  ws://localhost:${PORT}\n`);

// ─────────────────────────────────────────────
// CONNECTION HANDLER
// ─────────────────────────────────────────────
wss.on('connection', (ws) => {
  let myId   = null;
  let myRoom = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    switch (msg.type) {

      // ── HOST: Create a room ──────────────────
      case 'CREATE_ROOM': {
        myId   = msg.peerId;
        myRoom = makeCode();

        rooms[myRoom] = {
          code:    myRoom,
          hostId:  myId,
          gameDur: msg.gameDur || 60,
          status:  'lobby',
          players: { [myId]: sanitize(msg.profile, myId) }
        };
        clients[myId] = { ws, roomCode: myRoom };

        send(ws, {
          type:     'ROOM_CREATED',
          roomCode: myRoom,
          gameDur:  rooms[myRoom].gameDur,
          players:  playerList(myRoom)
        });

        log(`Room ${myRoom} created by "${msg.profile?.username}"`);
        break;
      }

      // ── GUEST: Join a room ───────────────────
      case 'JOIN_ROOM': {
        const code = (msg.roomCode || '').toUpperCase().trim();
        const room = rooms[code];

        if (!room) {
          send(ws, { type: 'JOIN_ERROR', reason: '❌ Room not found. Check the code!' });
          return;
        }
        if (room.status === 'playing') {
          send(ws, { type: 'JOIN_ERROR', reason: '❌ Game already in progress!' });
          return;
        }
        if (Object.keys(room.players).length >= 10) {
          send(ws, { type: 'JOIN_ERROR', reason: '❌ Room is full (10/10).' });
          return;
        }

        myId   = msg.peerId;
        myRoom = code;
        room.players[myId] = sanitize(msg.profile, myId);
        clients[myId] = { ws, roomCode: code };

        // Tell the joiner they're in
        send(ws, {
          type:     'JOIN_OK',
          roomCode: code,
          gameDur:  room.gameDur,
          isHost:   false,
          players:  playerList(code)
        });

        // Tell everyone else
        broadcastRoom(code, {
          type:         'LOBBY_UPDATE',
          players:      playerList(code),
          gameDur:      room.gameDur,
          playerJoined: msg.profile?.username
        }, myId);

        log(`"${msg.profile?.username}" joined ${code}  (${Object.keys(room.players).length} players)`);
        break;
      }

      // ── HOST: Start the game ─────────────────
      case 'START_GAME': {
        const room = rooms[msg.roomCode];
        if (!room || room.hostId !== myId) return;
        room.status = 'playing';
        broadcastRoom(msg.roomCode, { type: 'START', gs: msg.gs, obs: msg.obs }, myId);
        log(`Game started in ${msg.roomCode}`);
        break;
      }

      // ── HOST → GUESTS: Game state sync ───────
      case 'STATE': {
        const room = rooms[msg.roomCode];
        if (!room || room.hostId !== myId) return;
        broadcastRoom(msg.roomCode, {
          type: 'STATE', players: msg.players,
          timeLeft: msg.timeLeft, taggerId: msg.taggerId
        }, myId);
        break;
      }

      // ── GUEST → HOST: Player input ───────────
      case 'INPUT': {
        const room = rooms[msg.roomCode];
        if (!room) return;
        const hostClient = clients[room.hostId];
        if (hostClient?.ws.readyState === 1) {
          send(hostClient.ws, { type: 'INPUT', peerId: msg.peerId, input: msg.input });
        }
        break;
      }

      // ── HOST: Tag event ──────────────────────
      case 'TAG': {
        const room = rooms[msg.roomCode];
        if (!room || room.hostId !== myId) return;
        broadcastRoom(msg.roomCode, { type: 'TAG', newId: msg.newId }, myId);
        break;
      }

      // ── HOST: Game over ──────────────────────
      case 'OVER': {
        const room = rooms[msg.roomCode];
        if (!room || room.hostId !== myId) return;
        broadcastRoom(msg.roomCode, { type: 'OVER', results: msg.results }, myId);
        setTimeout(() => { delete rooms[msg.roomCode]; }, 30000);
        log(`Game over in ${msg.roomCode}`);
        break;
      }

      // ── HOST: Lobby resync after play again ──
      case 'LOBBY_SYNC': {
        const room = rooms[msg.roomCode];
        if (!room || room.hostId !== myId) return;
        room.status  = 'lobby';
        room.gameDur = msg.gameDur || room.gameDur;
        room.players = {};
        (msg.players || []).forEach(p => { room.players[p.peerId] = p; });
        broadcastRoom(msg.roomCode, {
          type: 'LOBBY_UPDATE', players: playerList(msg.roomCode), gameDur: room.gameDur
        }, myId);
        break;
      }

      // ── Any player: Leave ────────────────────
      case 'LEAVE_ROOM': {
        handleLeave(myId, myRoom);
        myId = null; myRoom = null;
        break;
      }
    }
  });

  ws.on('close', () => handleLeave(myId, myRoom));
  ws.on('error', () => handleLeave(myId, myRoom));
});

// ─────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────

function handleLeave(peerId, roomCode) {
  if (!peerId) return;
  delete clients[peerId];
  const room = rooms[roomCode];
  if (!room) return;

  const name = room.players[peerId]?.username || '?';
  delete room.players[peerId];
  log(`"${name}" left ${roomCode}  (${Object.keys(room.players).length} remaining)`);

  if (Object.keys(room.players).length === 0) {
    delete rooms[roomCode];
    log(`Room ${roomCode} deleted (empty)`);
    return;
  }

  // Elect new host if needed
  if (room.hostId === peerId) {
    room.hostId = Object.keys(room.players)[0];
    log(`New host in ${roomCode}: "${room.players[room.hostId]?.username}"`);
  }

  broadcastRoom(roomCode, {
    type: 'LOBBY_UPDATE', players: playerList(roomCode),
    gameDur: room.gameDur, playerLeft: name
  });
}

function broadcastRoom(roomCode, data, exceptId) {
  const room = rooms[roomCode];
  if (!room) return;
  const str = JSON.stringify(data);
  for (const pid of Object.keys(room.players)) {
    if (pid === exceptId) continue;
    const c = clients[pid];
    if (c?.ws.readyState === 1) c.ws.send(str);
  }
}

function send(ws, data) {
  if (ws.readyState === 1) ws.send(JSON.stringify(data));
}

function playerList(roomCode) {
  return Object.values(rooms[roomCode]?.players || {});
}

function sanitize(profile, peerId) {
  return {
    peerId,
    username: String(profile?.username || 'Player').slice(0, 20),
    avatar:   String(profile?.avatar   || '😀').slice(0, 200000),
    isEmoji:  !!profile?.isEmoji
  };
}

function makeCode() {
  const C = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code, tries = 0;
  do {
    code = Array.from({ length: 6 }, () => C[Math.floor(Math.random() * C.length)]).join('');
  } while (rooms[code] && ++tries < 200);
  return code;
}

function log(msg) {
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
}
