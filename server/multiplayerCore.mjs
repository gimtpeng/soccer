import crypto from 'node:crypto';

/**
 * Zero-Dependency RFC 6455 WebSocket + Real-Time Online Football Lobby & Match Relay Engine (Wave 34)
 *
 * Mounts cleanly onto Vite's HTTP server (`configureServer`) on `/ws-multiplayer` AND standalone Node HTTP server.
 * Supports:
 *  - Live Online Connected Users Presence & Lobby Broadcasts
 *  - Quick Auto-Matchmaking Queue
 *  - 4-Character Room Code Creation / Join / Open Rooms Browser / Pre-Match Locker Room Chat & Settings
 *  - Direct 1:1 Player Challenge Invites
 *  - Low-Latency Host <-> Guest Real-Time Match State & Input Relay
 *  - Heartbeat Ping/Pong + 15-Second Disconnect Reconnect Grace Window & Timeout Recovery
 */

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

class MinimalWsConnection {
  constructor(socket, onMessage, onClose) {
    this.socket = socket;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.buffer = Buffer.alloc(0);
    this.closed = false;
    this.fragBuffers = [];
    this.fragOpcode = 0;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._handleData(chunk));
    socket.on('close', () => this._emitClose());
    socket.on('error', () => this._emitClose());
    socket.on('end', () => this._emitClose());
  }

  sendJson(obj) {
    if (this.closed || this.socket.destroyed || !this.socket.writable) return;
    try {
      const payload = Buffer.from(JSON.stringify(obj), 'utf8');
      this.socket.write(encodeWsFrame(0x1, payload));
    } catch {
      this._emitClose();
    }
  }

  sendPong(payload) {
    if (this.closed || this.socket.destroyed || !this.socket.writable) return;
    try {
      this.socket.write(encodeWsFrame(0xa, payload));
    } catch {
      this._emitClose();
    }
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.write(encodeWsFrame(0x8, Buffer.alloc(0)));
      this.socket.end();
    } catch {
      // ignore
    }
  }

  _emitClose() {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
  }

  _handleData(chunk) {
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);
    // Guard against abusive runaway buffers
    if (this.buffer.length > 2 * 1024 * 1024) {
      this.close();
      return;
    }

    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }

      const maskLen = masked ? 4 : 0;
      const frameLen = offset + maskLen + payloadLen;
      if (this.buffer.length < frameLen) return;

      let maskKey = null;
      if (masked) {
        maskKey = this.buffer.subarray(offset, offset + 4);
        offset += 4;
      }

      const payload = Buffer.allocUnsafe(payloadLen);
      this.buffer.copy(payload, 0, offset, offset + payloadLen);
      if (maskKey) {
        for (let i = 0; i < payloadLen; i++) {
          payload[i] ^= maskKey[i & 3];
        }
      }
      this.buffer = this.buffer.subarray(frameLen);

      if (opcode === 0x8) {
        this._emitClose();
        return;
      }
      if (opcode === 0x9) {
        this.sendPong(payload);
        continue;
      }
      if (opcode === 0xa) {
        continue;
      }

      if (opcode === 0x0) {
        this.fragBuffers.push(payload);
        if (fin && this.fragOpcode === 0x1) {
          const full = Buffer.concat(this.fragBuffers).toString('utf8');
          this.fragBuffers = [];
          this.fragOpcode = 0;
          this._parseText(full);
        }
      } else if (opcode === 0x1) {
        if (fin) {
          this._parseText(payload.toString('utf8'));
        } else {
          this.fragOpcode = 0x1;
          this.fragBuffers = [payload];
        }
      }
    }
  }

  _parseText(text) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        this.onMessage(parsed);
      }
    } catch {
      // ignore malformed JSON
    }
  }
}

function makeRoomCode(existingRooms) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 40; tries++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existingRooms.has(code)) return code;
  }
  return `F${Math.floor(100 + Math.random() * 899)}`;
}

export function attachMultiplayerWebSocketServer(httpServer, wsPath = '/ws-multiplayer') {
  /** @type {Map<string, any>} */
  const clients = new Map();
  /** @type {Map<string, any>} */
  const rooms = new Map();
  /** @type {string[]} */
  const quickQueue = [];

  const serializePlayer = (c) => ({
    clientId: c.clientId,
    nickname: c.nickname,
    clubId: c.clubId,
    status: c.status,
    roomCode: c.roomCode,
    pingMs: c.pingMs,
  });

  const serializeRoom = (r) => ({
    code: r.code,
    isPublic: r.isPublic,
    state: r.state, // 'waiting' | 'in-match' | 'reconnecting'
    host: r.host
      ? {
          clientId: r.host.clientId,
          nickname: r.host.nickname,
          clubId: r.hostClubId,
          formation: r.hostFormation,
          ready: r.hostReady,
          connected: r.hostConnected,
        }
      : null,
    guest: r.guest
      ? {
          clientId: r.guest.clientId,
          nickname: r.guest.nickname,
          clubId: r.guestClubId,
          formation: r.guestFormation,
          ready: r.guestReady,
          connected: r.guestConnected,
        }
      : null,
    settings: r.settings,
    chat: r.chat.slice(-20),
  });

  const broadcastLobby = () => {
    const onlinePlayers = Array.from(clients.values()).map(serializePlayer);
    const openRooms = Array.from(rooms.values())
      .filter((r) => r.isPublic && r.state === 'waiting' && !r.guest)
      .map(serializeRoom);
    const msg = {
      type: 'lobby_state',
      onlineCount: onlinePlayers.length,
      players: onlinePlayers,
      openRooms,
    };
    clients.forEach((c) => c.conn.sendJson(msg));
  };

  const broadcastRoom = (room) => {
    const payload = { type: 'room_update', room: serializeRoom(room) };
    if (room.host && room.hostConnected) room.host.conn.sendJson(payload);
    if (room.guest && room.guestConnected) room.guest.conn.sendJson(payload);
  };

  const removeFromQueue = (clientId) => {
    const idx = quickQueue.indexOf(clientId);
    if (idx >= 0) quickQueue.splice(idx, 1);
  };

  const createRoomForHost = (hostClient, isPublic = true) => {
    leaveCurrentRoom(hostClient, false);
    removeFromQueue(hostClient.clientId);
    const code = makeRoomCode(rooms);
    const room = {
      code,
      isPublic,
      state: 'waiting',
      host: hostClient,
      guest: null,
      hostClubId: hostClient.clubId,
      guestClubId: 'man-city',
      hostFormation: '4-3-3',
      guestFormation: '4-3-3',
      hostReady: true,
      guestReady: false,
      hostRematch: false,
      guestRematch: false,
      hostConnected: true,
      guestConnected: false,
      reconnectTimer: null,
      settings: {
        halfDurationSec: 180,
        tieBreaker: 'extra-time-penalties',
        timeOfDay: 'night',
        weather: 'clear',
      },
      chat: [
        {
          id: `${Date.now()}`,
          sender: 'SYSTEM',
          text: `방 [${code}] 생성 완료! 상대를 기다리는 중...`,
          ts: Date.now(),
        },
      ],
    };
    rooms.set(code, room);
    hostClient.roomCode = code;
    hostClient.status = 'room';
    broadcastRoom(room);
    broadcastLobby();
    return room;
  };

  const joinRoomAsGuest = (guestClient, room) => {
    if (!room || room.state !== 'waiting' || room.guest) return false;
    if (room.host && room.host.clientId === guestClient.clientId) return false;
    leaveCurrentRoom(guestClient, false);
    removeFromQueue(guestClient.clientId);
    room.guest = guestClient;
    room.guestClubId = guestClient.clubId === room.hostClubId ? 'man-city' : guestClient.clubId;
    room.guestReady = false;
    room.guestConnected = true;
    guestClient.roomCode = room.code;
    guestClient.status = 'room';
    room.chat.push({
      id: `${Date.now()}-${Math.random()}`,
      sender: 'SYSTEM',
      text: `${guestClient.nickname}님이 방에 입장했습니다!`,
      ts: Date.now(),
    });
    broadcastRoom(room);
    broadcastLobby();
    return true;
  };

  const leaveCurrentRoom = (client, shouldBroadcast = true) => {
    if (!client.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = null;
    client.status = 'lobby';
    if (!room) return;

    if (room.reconnectTimer) {
      clearTimeout(room.reconnectTimer);
      room.reconnectTimer = null;
    }

    const isHost = room.host && room.host.clientId === client.clientId;
    const isGuest = room.guest && room.guest.clientId === client.clientId;

    if (room.state === 'in-match' || room.state === 'reconnecting') {
      const other = isHost ? room.guest : room.host;
      if (other && (isHost ? room.guestConnected : room.hostConnected)) {
        other.conn.sendJson({
          type: 'match_aborted',
          reason: `${client.nickname}님이 경기에서 퇴장했습니다. (부전승 처리)`,
          forfeitWin: true,
        });
        other.roomCode = null;
        other.status = 'lobby';
      }
      rooms.delete(room.code);
    } else {
      if (isHost) {
        if (room.guest && room.guestConnected) {
          // Promote guest to host cleanly
          room.host = room.guest;
          room.hostClubId = room.guestClubId;
          room.hostFormation = room.guestFormation;
          room.hostReady = true;
          room.hostConnected = true;
          room.guest = null;
          room.guestConnected = false;
          room.guestReady = false;
          room.chat.push({
            id: `${Date.now()}`,
            sender: 'SYSTEM',
            text: `방장이 나가 ${room.host.nickname}님이 새 방장이 되었습니다.`,
            ts: Date.now(),
          });
          broadcastRoom(room);
        } else {
          rooms.delete(room.code);
        }
      } else if (isGuest) {
        room.guest = null;
        room.guestConnected = false;
        room.guestReady = false;
        room.chat.push({
          id: `${Date.now()}`,
          sender: 'SYSTEM',
          text: `${client.nickname}님이 방을 나갔습니다.`,
          ts: Date.now(),
        });
        broadcastRoom(room);
      }
    }

    if (shouldBroadcast) broadcastLobby();
  };

  const handleDisconnect = (client) => {
    removeFromQueue(client.clientId);
    const room = client.roomCode ? rooms.get(client.roomCode) : null;
    clients.delete(client.clientId);

    // If disconnected mid-match, grant a 15-second live reconnect grace window!
    if (room && room.state === 'in-match') {
      const isHost = room.host && room.host.clientId === client.clientId;
      if (isHost) room.hostConnected = false;
      else room.guestConnected = false;

      const peer = isHost ? room.guest : room.host;
      const peerOnline = isHost ? room.guestConnected : room.hostConnected;

      if (peer && peerOnline) {
        room.state = 'reconnecting';
        peer.conn.sendJson({
          type: 'opponent_disconnected',
          nickname: client.nickname,
          graceSec: 15,
        });
        if (room.reconnectTimer) clearTimeout(room.reconnectTimer);
        room.reconnectTimer = setTimeout(() => {
          if (!rooms.has(room.code)) return;
          const stillDown = isHost ? !room.hostConnected : !room.guestConnected;
          if (stillDown) {
            if (peer && clients.has(peer.clientId)) {
              peer.conn.sendJson({
                type: 'match_aborted',
                reason: `${client.nickname}님의 재접속 시간이 초과되어 경기가 종료되었습니다. (부전승 처리)`,
                forfeitWin: true,
              });
              peer.roomCode = null;
              peer.status = 'lobby';
            }
            rooms.delete(room.code);
            broadcastLobby();
          }
        }, 15000);
      } else {
        rooms.delete(room.code);
      }
      broadcastLobby();
      return;
    }

    leaveCurrentRoom(client, true);
  };

  const handleMessage = (client, msg) => {
    const t = msg.type;

    if (t === 'hello') {
      const prevId = client.clientId;
      const requestedId = typeof msg.clientId === 'string' && msg.clientId.length >= 4 ? msg.clientId : prevId;
      if (requestedId !== prevId) {
        const existing = clients.get(requestedId);
        if (existing && msg.rejoinRoomCode) {
          try {
            existing.conn.close();
          } catch {
            // ignore
          }
          clients.delete(requestedId);
        }
        if (!clients.has(requestedId)) {
          clients.delete(prevId);
          client.clientId = requestedId;
          clients.set(requestedId, client);
        }
      }
      if (typeof msg.nickname === 'string' && msg.nickname.trim()) {
        client.nickname = msg.nickname.trim().slice(0, 16);
      }
      if (typeof msg.clubId === 'string' && msg.clubId.trim()) {
        client.clubId = msg.clubId.trim();
      }
      client.conn.sendJson({
        type: 'welcome',
        clientId: client.clientId,
        nickname: client.nickname,
      });

      // Check if this client is reconnecting to an active grace-window room!
      if (typeof msg.rejoinRoomCode === 'string' && rooms.has(msg.rejoinRoomCode)) {
        const room = rooms.get(msg.rejoinRoomCode);
        const isHost = room.host && room.host.clientId === client.clientId;
        const isGuest = room.guest && room.guest.clientId === client.clientId;
        if (room.state === 'reconnecting' && (isHost || isGuest)) {
          if (isHost) {
            room.host = client;
            room.hostConnected = true;
          } else {
            room.guest = client;
            room.guestConnected = true;
          }
          client.roomCode = room.code;
          client.status = 'match';
          room.state = 'in-match';
          if (room.reconnectTimer) {
            clearTimeout(room.reconnectTimer);
            room.reconnectTimer = null;
          }
          const peer = isHost ? room.guest : room.host;
          if (peer) peer.conn.sendJson({ type: 'opponent_reconnected', nickname: client.nickname });
          client.conn.sendJson({
            type: 'rejoin_success',
            role: isHost ? 'host' : 'guest',
            room: serializeRoom(room),
          });
        }
      }

      broadcastLobby();
      return;
    }

    if (t === 'ping') {
      if (typeof msg.lastRtt === 'number') {
        client.pingMs = Math.max(1, Math.min(999, Math.round(msg.lastRtt)));
      }
      client.conn.sendJson({ type: 'pong', ts: msg.ts });
      return;
    }

    if (t === 'update_profile') {
      if (typeof msg.nickname === 'string' && msg.nickname.trim()) {
        client.nickname = msg.nickname.trim().slice(0, 16);
      }
      if (typeof msg.clubId === 'string' && msg.clubId.trim()) {
        client.clubId = msg.clubId.trim();
        const room = client.roomCode ? rooms.get(client.roomCode) : null;
        if (room && room.state === 'waiting') {
          if (room.host?.clientId === client.clientId) room.hostClubId = client.clubId;
          if (room.guest?.clientId === client.clientId) room.guestClubId = client.clubId;
          broadcastRoom(room);
        }
      }
      broadcastLobby();
      return;
    }

    if (t === 'quick_match') {
      leaveCurrentRoom(client, false);
      removeFromQueue(client.clientId);
      // Pair immediately if another live player is waiting in queue!
      while (quickQueue.length > 0) {
        const oppId = quickQueue.shift();
        const opp = clients.get(oppId);
        if (opp && opp.clientId !== client.clientId && opp.status === 'searching') {
          const room = createRoomForHost(opp, false);
          joinRoomAsGuest(client, room);
          room.hostReady = true;
          room.guestReady = true;
          room.chat.push({
            id: `${Date.now()}`,
            sender: 'SYSTEM',
            text: '⚡ 빠른 자동 매칭 성공! 양 팀 구단 확인 후 경기 시작을 눌러주세요.',
            ts: Date.now(),
          });
          broadcastRoom(room);
          broadcastLobby();
          return;
        }
      }
      quickQueue.push(client.clientId);
      client.status = 'searching';
      client.conn.sendJson({ type: 'queue_joined' });
      broadcastLobby();
      return;
    }

    if (t === 'cancel_match') {
      removeFromQueue(client.clientId);
      if (client.status === 'searching') client.status = 'lobby';
      client.conn.sendJson({ type: 'queue_cancelled' });
      broadcastLobby();
      return;
    }

    if (t === 'create_room') {
      createRoomForHost(client, msg.isPublic !== false);
      return;
    }

    if (t === 'join_room') {
      const code = String(msg.code ?? '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        client.conn.sendJson({ type: 'error', message: `방 코드 [${code}]를 찾을 수 없습니다.` });
        return;
      }
      if (room.state !== 'waiting') {
        client.conn.sendJson({ type: 'error', message: `방 [${code}]는 이미 경기가 진행 중입니다.` });
        return;
      }
      if (room.guest) {
        client.conn.sendJson({ type: 'error', message: `방 [${code}]는 이미 만원입니다.` });
        return;
      }
      joinRoomAsGuest(client, room);
      return;
    }

    if (t === 'leave_room') {
      leaveCurrentRoom(client, true);
      client.conn.sendJson({ type: 'room_left' });
      return;
    }

    if (t === 'challenge_send') {
      const target = clients.get(msg.targetClientId);
      if (!target || target.clientId === client.clientId) {
        client.conn.sendJson({ type: 'error', message: '상대방이 현재 오프라인입니다.' });
        return;
      }
      if (target.status === 'match') {
        client.conn.sendJson({ type: 'error', message: `${target.nickname}님은 현재 경기 중입니다.` });
        return;
      }
      target.conn.sendJson({
        type: 'challenge_received',
        fromClientId: client.clientId,
        fromNickname: client.nickname,
        fromClubId: client.clubId,
      });
      client.conn.sendJson({
        type: 'challenge_sent',
        toNickname: target.nickname,
      });
      return;
    }

    if (t === 'challenge_respond') {
      const challenger = clients.get(msg.fromClientId);
      if (!challenger) return;
      if (!msg.accept) {
        challenger.conn.sendJson({
          type: 'error',
          message: `${client.nickname}님이 대전 신청을 거절했습니다.`,
        });
        return;
      }
      const room = createRoomForHost(challenger, false);
      joinRoomAsGuest(client, room);
      room.chat.push({
        id: `${Date.now()}`,
        sender: 'SYSTEM',
        text: `⚔️ ${challenger.nickname} vs ${client.nickname} 1:1 대전 성사!`,
        ts: Date.now(),
      });
      broadcastRoom(room);
      broadcastLobby();
      return;
    }

    if (t === 'update_room_settings') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.state !== 'waiting') return;
      const isHost = room.host?.clientId === client.clientId;
      const isGuest = room.guest?.clientId === client.clientId;
      if (isHost) {
        if (typeof msg.clubId === 'string') room.hostClubId = msg.clubId;
        if (typeof msg.formation === 'string') room.hostFormation = msg.formation;
        if (msg.settings && typeof msg.settings === 'object') {
          room.settings = { ...room.settings, ...msg.settings };
        }
      } else if (isGuest) {
        if (typeof msg.clubId === 'string') room.guestClubId = msg.clubId;
        if (typeof msg.formation === 'string') room.guestFormation = msg.formation;
      }
      broadcastRoom(room);
      return;
    }

    if (t === 'toggle_ready') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.state !== 'waiting') return;
      if (room.host?.clientId === client.clientId) room.hostReady = !room.hostReady;
      if (room.guest?.clientId === client.clientId) room.guestReady = !room.guestReady;
      broadcastRoom(room);
      return;
    }

    if (t === 'room_chat') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room) return;
      const text = String(msg.text ?? '').trim().slice(0, 120);
      if (!text) return;
      room.chat.push({
        id: `${Date.now()}-${Math.random()}`,
        sender: client.nickname,
        text,
        ts: Date.now(),
      });
      if (room.chat.length > 30) room.chat.shift();
      broadcastRoom(room);
      return;
    }

    if (t === 'start_online_match') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.state !== 'waiting' || !room.host || !room.guest) return;
      if (room.host.clientId !== client.clientId) return;
      room.state = 'in-match';
      room.hostRematch = false;
      room.guestRematch = false;
      room.host.status = 'match';
      room.guest.status = 'match';
      const serialized = serializeRoom(room);
      room.host.conn.sendJson({ type: 'match_start', role: 'host', room: serialized });
      room.guest.conn.sendJson({ type: 'match_start', role: 'guest', room: serialized });
      broadcastLobby();
      return;
    }

    if (t === 'rematch_request') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || !room.host || !room.guest || !room.hostConnected || !room.guestConnected) return;
      const isHost = room.host.clientId === client.clientId;
      const isGuest = room.guest.clientId === client.clientId;
      if (!isHost && !isGuest) return;
      if (isHost) room.hostRematch = true;
      if (isGuest) room.guestRematch = true;

      if (room.hostRematch && room.guestRematch) {
        room.state = 'in-match';
        room.hostRematch = false;
        room.guestRematch = false;
        room.host.status = 'match';
        room.guest.status = 'match';
        const serialized = serializeRoom(room);
        room.host.conn.sendJson({ type: 'match_start', role: 'host', room: serialized });
        room.guest.conn.sendJson({ type: 'match_start', role: 'guest', room: serialized });
        broadcastLobby();
      } else {
        const statusMsg = {
          type: 'rematch_status',
          hostReady: room.hostRematch,
          guestReady: room.guestRematch,
          requesterName: client.nickname,
        };
        room.host.conn.sendJson(statusMsg);
        room.guest.conn.sendJson(statusMsg);
      }
      return;
    }

    // =========================================================================
    // LOW-LATENCY REAL-TIME MATCH RELAY (Host Authoritative <-> Guest Inputs)
    // =========================================================================
    if (t === 'guest_input') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.state !== 'in-match' || !room.host || !room.hostConnected) return;
      if (room.guest?.clientId !== client.clientId) return;
      room.host.conn.sendJson(msg);
      return;
    }

    if (t === 'host_state') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.state !== 'in-match' || !room.guest || !room.guestConnected) return;
      if (room.host?.clientId !== client.clientId) return;
      room.guest.conn.sendJson(msg);
      return;
    }

    if (t === 'match_event') {
      const room = client.roomCode ? rooms.get(client.roomCode) : null;
      if (!room || room.state !== 'in-match') return;
      if (room.host?.clientId === client.clientId && room.guest && room.guestConnected) {
        room.guest.conn.sendJson(msg);
      } else if (room.guest?.clientId === client.clientId && room.host && room.hostConnected) {
        room.host.conn.sendJson(msg);
      }
      return;
    }
  };

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const urlPath = (req.url || '').split('?')[0];
      if (urlPath !== wsPath) return;

      const key = req.headers['sec-websocket-key'];
      if (!key || typeof key !== 'string') {
        socket.destroy();
        return;
      }

      const acceptKey = crypto
        .createHash('sha1')
        .update(key + WS_GUID)
        .digest('base64');

      const headers = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
        '\r\n',
      ].join('\r\n');

      socket.write(headers);

      const clientId = `p_${crypto.randomBytes(4).toString('hex')}`;
      const client = {
        clientId,
        nickname: `Player_${clientId.slice(-4).toUpperCase()}`,
        clubId: 'arsenal',
        status: 'lobby',
        roomCode: null,
        pingMs: 12,
        conn: null,
      };

      const conn = new MinimalWsConnection(
        socket,
        (msg) => handleMessage(client, msg),
        () => handleDisconnect(client)
      );
      client.conn = conn;
      clients.set(clientId, client);

      if (head && head.length > 0) {
        conn._handleData(head);
      }
    } catch {
      socket.destroy();
    }
  });

  return {
    getStats: () => ({ online: clients.size, rooms: rooms.size }),
  };
}
