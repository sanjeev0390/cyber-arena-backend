import { randomInt } from "node:crypto";
import { Inventory } from "../../models/Inventory.js";
import { User } from "../../models/User.js";
import { awardMatchProgression } from "../../services/progressionService.js";
import { SOCKET_EVENTS as E } from "../events.js";
import {
  OBSTACLES,
  PLAYER_RADIUS,
  ROUND_SECONDS,
  SCORE_LIMIT,
  SPAWNS,
  WORLD,
  movePlayer,
  segmentHitsCircle,
  segmentHitsRect,
} from "../gameWorld.js";

const MAX_PLAYERS = 4;
const TICK_MS = 1000 / 30;
const SNAPSHOT_MS = 50;
const RESPAWN_MS = 2500;
const MAX_OPEN_ROOMS = 100;
const rooms = new Map();

function findRoomForUser(userId) {
  for (const room of rooms.values()) {
    if (room.phase !== "finished" && room.phase !== "error" && room.players.has(userId)) return room;
  }
  return null;
}

function roomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join("");
}

function ackReply(ack, result) {
  if (typeof ack === "function") ack(result);
}

function requestError(message) {
  const error = new Error(message);
  error.clientSafe = true;
  return error;
}

function emitRoom(io, room, event, payload) {
  io.to(room.id).emit(event, payload);
}

function publicPlayer(player) {
  const now = Date.now();
  return {
    id: player.userId,
    username: player.username,
    x: player.x,
    y: player.y,
    radius: PLAYER_RADIUS,
    angle: player.angle,
    health: player.health,
    maxHealth: player.character.health,
    alive: player.alive,
    connected: player.connected,
    kills: player.kills,
    deaths: player.deaths,
    team: player.team,
    ammo: player.ammo,
    magazineCapacity: player.weapon.magazineCapacity,
    reloading: player.reloadUntil > now,
    invulnerable: Math.max(0, (player.invulnerableUntil - now) / 1000),
    moving: player.moving,
    character: {
      key: player.character.key,
      name: player.character.name,
      health: player.character.health,
      speed: player.character.speed,
      appearance: player.character.appearance,
      specialAbility: player.character.specialAbility,
    },
    weapon: {
      key: player.weapon.key,
      name: player.weapon.name,
      type: player.weapon.type,
      damage: player.weapon.damage,
      fireRate: player.weapon.fireRate,
      reloadSpeed: player.weapon.reloadSpeed,
      magazineCapacity: player.weapon.magazineCapacity,
      bulletSpeed: player.weapon.bulletSpeed,
      projectilesPerShot: player.weapon.projectilesPerShot,
      spreadDegrees: player.weapon.spreadDegrees,
      hue: player.weapon.hue,
    },
    abilityCooldown: Math.max(0, (player.abilityUntil - now) / 1000),
    shieldSeconds: Math.max(0, (player.shieldUntil - now) / 1000),
    invisibilitySeconds: Math.max(0, (player.invisibleUntil - now) / 1000),
    visible: player.invisibleUntil <= now,
  };
}

function roomSnapshot(room) {
  return {
    roomId: room.id,
    mode: room.mode,
    isPrivate: room.isPrivate,
    ownerId: room.ownerId,
    maxPlayers: room.maxPlayers,
    phase: room.phase,
    startsIn: room.phase === "countdown" ? Math.max(0, Math.ceil((room.startAt - Date.now()) / 1000)) : 0,
    elapsed: room.elapsed,
    timeRemaining: Math.max(0, room.timeRemaining),
    scoreLimit: SCORE_LIMIT[room.mode],
    scores: { ...room.scores },
    players: [...room.players.values()].map(publicPlayer),
    bullets: room.bullets.map(({ id, x, y, vx, vy, team, ownerId }) => ({
      id, x, y, vx, vy, team, ownerId, radius: 4, life: 1.35,
      color: team === "blue" ? "#68a7ff" : team === "red" ? "#ff718f" : "#52f4df",
    })),
  };
}

function broadcastState(io, room) {
  emitRoom(io, room, E.ROOM_STATE, roomSnapshot(room));
}

function addPlayer(room, user, socket, loadout) {
  const index = room.players.size;
  const spawn = SPAWNS[index % SPAWNS.length];
  const team = room.mode === "tdm"
    ? [...room.players.values()].filter((player) => player.team === "blue").length <=
      [...room.players.values()].filter((player) => player.team === "red").length
      ? "blue"
      : "red"
    : "free";
  const player = {
    userId: user._id.toString(),
    username: user.username,
    socketId: socket.id,
    connected: true,
    x: spawn.x,
    y: spawn.y,
    angle: 0,
    health: loadout.character.health,
    character: loadout.character,
    weapon: loadout.weapon,
    speed: loadout.character.speed,
    alive: true,
    kills: 0,
    deaths: 0,
    team,
    input: { up: false, down: false, left: false, right: false, firing: false },
    moving: false,
    ammo: loadout.weapon.magazineCapacity,
    reloadUntil: 0,
    fireAt: 0,
    invulnerableUntil: Date.now() + 1250,
    respawnAt: 0,
    lastInputAt: 0,
    abilityUntil: 0,
    speedUntil: 0,
    shieldUntil: 0,
    invisibleUntil: 0,
  };
  room.players.set(player.userId, player);
  socket.data.roomId = room.id;
  socket.join(room.id);
  return player;
}

async function loadPlayerLoadout(userId) {
  const inventory = await Inventory.findOne({ userId })
    .populate("unlockedCharacters")
    .populate("unlockedWeapons")
    .populate("equippedItems.character")
    .populate("equippedItems.weapon")
    .lean();
  const character = inventory?.equippedItems?.character;
  const weapon = inventory?.equippedItems?.weapon;
  if (!character || !weapon) throw requestError("Equip a character and weapon before joining a match.");
  if (!inventory.unlockedCharacters.some((item) => item._id.equals(character._id)) ||
      !inventory.unlockedWeapons.some((item) => item._id.equals(weapon._id))) {
    throw requestError("Your equipped items are not unlocked in your inventory.");
  }
  return { character, weapon };
}

function createRoom(user, socket, mode, loadout, options = {}) {
  let id;
  do id = roomCode(); while (rooms.has(id));
  const now = Date.now();
  const room = {
    id,
    mode,
    isPrivate: options.isPrivate === true,
    ownerId: user._id.toString(),
    maxPlayers: options.maxPlayers ?? MAX_PLAYERS,
    joiningUsers: new Set(),
    tickAccumulator: 0,
    phase: "waiting",
    players: new Map(),
    bullets: [],
    scores: { blue: 0, red: 0 },
    createdAt: now,
    lastTickAt: now,
    lastSnapshotAt: 0,
    elapsed: 0,
    timeRemaining: ROUND_SECONDS,
    startAt: 0,
    countdownSecond: null,
    bulletId: 1,
    ending: false,
    cleanupTimer: null,
  };
  rooms.set(id, room);
  const player = addPlayer(room, user, socket, loadout);
  return { room, player };
}

export function getInviteableRoom(roomId, userId, { requireOwner = true } = {}) {
  const room = rooms.get(roomId);
  if (!room || !room.players.has(userId) || ["finished", "error"].includes(room.phase)) return null;
  if (requireOwner && (room.ownerId !== userId || room.phase !== "waiting")) return null;
  return room;
}

function scheduleStart(io, room) {
  if (!["waiting", "countdown"].includes(room.phase) || room.players.size < 2) return;
  room.phase = "countdown";
  room.startAt = Date.now() + 3000;
  room.countdownSecond = null;
  emitRoom(io, room, E.MATCH_COUNTDOWN, { startsIn: 3, roomId: room.id });
}

function beginMatch(io, room) {
  room.phase = "active";
  room.elapsed = 0;
  room.timeRemaining = ROUND_SECONDS;
  room.lastTickAt = Date.now();
  emitRoom(io, room, E.MATCH_STARTED, roomSnapshot(room));
}

function addBullet(io, room, player, now) {
  const spread = player.weapon.spreadDegrees * Math.PI / 180;
  const bullets = Array.from({ length: player.weapon.projectilesPerShot }, () => {
    const angle = player.angle + (Math.random() - 0.5) * spread;
    const bullet = {
      id: room.bulletId++,
      ownerId: player.userId,
      team: player.team,
      x: player.x + Math.cos(angle) * (PLAYER_RADIUS + 9),
      y: player.y + Math.sin(angle) * (PLAYER_RADIUS + 9),
      vx: Math.cos(angle) * player.weapon.bulletSpeed,
      vy: Math.sin(angle) * player.weapon.bulletSpeed,
      damage: player.weapon.damage,
      life: 1.35,
      bornAt: now,
    };
    room.bullets.push(bullet);
    return bullet;
  });

  player.ammo -= 1;
  player.fireAt = now + 1000 / player.weapon.fireRate;
  if (player.ammo === 0) player.reloadUntil = now + player.weapon.reloadSpeed * 1000;
  emitRoom(io, room, E.PLAYER_SHOT, {
    playerId: player.userId,
    bullets: bullets.map(({ id, x, y, vx, vy, team }) => ({ id, x, y, vx, vy, team })),
    ammo: player.ammo,
  });
}

function applyDamage(io, room, target, attacker, now, logger, baseDamage = attacker.weapon.damage) {
  const shielded = target.shieldUntil > now;
  const damage = Math.max(1, Math.ceil(baseDamage * (shielded
    ? 1 - target.character.specialAbility.power
    : 1)));
  target.health = Math.max(0, target.health - damage);
  emitRoom(io, room, E.PLAYER_DAMAGED, {
    playerId: target.userId,
    attackerId: attacker.userId,
    health: target.health,
    damage,
  });
  if (target.health > 0) return;
  target.alive = false;
  target.deaths += 1;
  target.respawnAt = now + RESPAWN_MS;
  attacker.kills += 1;
  if (room.mode === "tdm") room.scores[attacker.team] += 1;
  emitRoom(io, room, E.PLAYER_DIED, {
    playerId: target.userId,
    killerId: attacker.userId,
    respawnIn: RESPAWN_MS,
    kills: attacker.kills,
  });
  if (room.mode === "ffa" && attacker.kills >= SCORE_LIMIT.ffa) {
    void finishMatch(io, room, attacker.userId, "score", null, logger);
  } else if (room.mode === "tdm" && room.scores[attacker.team] >= SCORE_LIMIT.tdm) {
    const winner = [...room.players.values()]
      .filter((player) => player.team === attacker.team)
      .sort((a, b) => b.kills - a.kills)[0];
    void finishMatch(io, room, winner?.userId ?? attacker.userId, "score", attacker.team, logger);
  }
}

function activateAbility(io, room, player, now, logger) {
  const ability = player.character.specialAbility;
  if (!ability || now < player.abilityUntil) return;
  player.abilityUntil = now + ability.cooldownSeconds * 1000;
  if (ability.key === "speed_boost") {
    player.speedUntil = now + ability.durationSeconds * 1000;
  } else if (ability.key === "shield") {
    player.shieldUntil = now + ability.durationSeconds * 1000;
  } else if (ability.key === "invisibility") {
    player.invisibleUntil = now + ability.durationSeconds * 1000;
  } else if (ability.key === "health_recovery") {
    player.health = Math.min(player.character.health, player.health + ability.power);
  } else if (ability.key === "energy_blast") {
    for (const target of room.players.values()) {
      if (!target.connected || !target.alive || target.userId === player.userId ||
          (room.mode === "tdm" && target.team === player.team) ||
          target.invulnerableUntil > now ||
          Math.hypot(target.x - player.x, target.y - player.y) > ability.radius) continue;
      applyDamage(io, room, target, player, now, logger, ability.power);
    }
  }
}

function updateRoom(io, room, now, delta, logger) {
  if (room.phase === "countdown") {
    const startsIn = Math.ceil((room.startAt - now) / 1000);
    if (startsIn !== room.countdownSecond && startsIn > 0) {
      room.countdownSecond = startsIn;
      emitRoom(io, room, E.MATCH_COUNTDOWN, { startsIn, roomId: room.id });
    }
    if (now >= room.startAt) beginMatch(io, room);
  }
  if (room.phase !== "active") return;

  const dt = Math.min(delta, 0.05);
  room.elapsed += dt;
  room.timeRemaining = Math.max(0, room.timeRemaining - dt);
  for (const player of room.players.values()) {
    if (!player.connected) continue;
    if (!player.alive) {
      if (now >= player.respawnAt) {
        const spawn = SPAWNS[randomInt(SPAWNS.length)];
        player.x = spawn.x;
        player.y = spawn.y;
        player.health = player.character.health;
        player.ammo = player.weapon.magazineCapacity;
        player.alive = true;
        player.invulnerableUntil = now + 1250;
        emitRoom(io, room, E.PLAYER_RESPAWNED, { playerId: player.userId, ...publicPlayer(player) });
      }
      continue;
    }

    if (player.reloadUntil && now >= player.reloadUntil) {
      player.ammo = player.weapon.magazineCapacity;
      player.reloadUntil = 0;
    }
    const moveX = Number(player.input.right) - Number(player.input.left);
    const moveY = Number(player.input.down) - Number(player.input.up);
    const magnitude = Math.hypot(moveX, moveY) || 1;
    player.moving = moveX !== 0 || moveY !== 0;
    const speedMultiplier = player.speedUntil > now
      ? player.character.specialAbility.power
      : 1;
    movePlayer(player, moveX / magnitude * player.speed * speedMultiplier * dt,
      moveY / magnitude * player.speed * speedMultiplier * dt);
    if (player.input.firing && now >= player.fireAt && now >= player.reloadUntil && player.ammo > 0) {
      addBullet(io, room, player, now);
    }
  }

  for (let index = room.bullets.length - 1; index >= 0; index -= 1) {
    const bullet = room.bullets[index];
    const previousX = bullet.x;
    const previousY = bullet.y;
    bullet.life -= dt;
    bullet.x += bullet.vx * dt;
    bullet.y += bullet.vy * dt;
    let remove = bullet.life <= 0 ||
      bullet.x < 0 || bullet.y < 0 || bullet.x > WORLD.width || bullet.y > WORLD.height ||
      OBSTACLES.some((obstacle) => segmentHitsRect(previousX, previousY, bullet.x, bullet.y, obstacle));
    const attacker = room.players.get(bullet.ownerId);
    if (!remove && attacker?.connected) {
      for (const target of room.players.values()) {
        if (!target.connected || !target.alive || target.userId === attacker.userId) continue;
        if (room.mode === "tdm" && target.team === attacker.team) continue;
        if (target.invulnerableUntil > now) continue;
        if (segmentHitsCircle(previousX, previousY, bullet.x, bullet.y, target.x, target.y, PLAYER_RADIUS + 4)) {
          applyDamage(io, room, target, attacker, now, logger);
          remove = true;
          break;
        }
      }
    }
    if (remove) room.bullets.splice(index, 1);
  }

  if (room.timeRemaining <= 0) {
    let winnerId = null;
    let winningTeam = null;
    if (room.mode === "ffa") {
      const ranked = [...room.players.values()].filter((player) => player.connected).sort((a, b) => b.kills - a.kills);
      if (ranked.length && (ranked.length === 1 || ranked[0].kills > ranked[1].kills)) winnerId = ranked[0].userId;
    } else if (room.scores.blue !== room.scores.red) {
      winningTeam = room.scores.blue > room.scores.red ? "blue" : "red";
      winnerId = [...room.players.values()].filter((player) => player.team === winningTeam)
        .sort((a, b) => b.kills - a.kills)[0]?.userId ?? null;
    }
    void finishMatch(io, room, winnerId, "time", winningTeam, logger);
  }
  if (room.phase === "active" && now - room.lastSnapshotAt >= SNAPSHOT_MS) {
    room.lastSnapshotAt = now;
    broadcastState(io, room);
  }
}

async function finishMatch(io, room, winnerId, reason, winningTeam = null, logger) {
  if (room.ending || room.phase === "finished") return;
  room.ending = true;
  room.phase = "finished";
  const players = [...room.players.values()];
  const winner = players.find((player) => player.userId === winnerId) ?? null;
  const result = {
    roomId: room.id,
    mode: room.mode,
    players: players.map((player) => ({
      userId: player.userId,
      kills: player.kills,
      deaths: player.deaths,
      score: player.kills,
      team: player.team,
    })),
    winner: winner?.userId ?? null,
    winningTeam,
    matchDuration: Math.floor(room.elapsed),
    totalKills: players.reduce((sum, player) => sum + player.kills, 0),
    reason,
  };
  try {
    const progression = await awardMatchProgression({
      roomId: room.id,
      mode: room.mode,
      players: result.players.map((player) => ({ ...player, userId: player.userId })),
      winner: result.winner,
      winningTeam,
      matchDuration: result.matchDuration,
      totalKills: result.totalKills,
      endReason: reason,
    });
    if (progression.duplicate) {
      logger.warn({ roomId: room.id }, "Duplicate match result ignored");
      return;
    }
    const rewards = new Map(progression.match.players.map((player) => [
      player.userId.toString(),
      { xpAwarded: player.xpAwarded, coinsAwarded: player.coinsAwarded },
    ]));
    result.players = result.players.map((player) => ({
      ...player,
      ...(rewards.get(player.userId) ?? { xpAwarded: 0, coinsAwarded: 0 }),
    }));
    emitRoom(io, room, E.MATCH_ENDED, result);
  } catch (error) {
    room.phase = "error";
    io.to(room.id).emit(E.ERROR, { message: "Match ended, but results could not be saved. Please contact support." });
    logger.error({ err: error, roomId: room.id }, "Failed to persist authoritative match result");
  } finally {
    if (room.phase === "finished" || room.phase === "error") {
      room.cleanupTimer = setTimeout(() => {
        for (const player of room.players.values()) {
          io.sockets.sockets.get(player.socketId)?.leave(room.id);
        }
        rooms.delete(room.id);
      }, 30_000);
      room.cleanupTimer.unref?.();
    }
  }
}

function leaveRoom(io, socket, reason = "left", logger) {
  const room = rooms.get(socket.data.roomId);
  if (!room) return;
  const player = [...room.players.values()].find((candidate) => candidate.socketId === socket.id);
  socket.leave(room.id);
  delete socket.data.roomId;
  if (!player) return;
  player.connected = false;
  player.input.firing = false;
  player.input.up = player.input.down = player.input.left = player.input.right = false;
  emitRoom(io, room, E.PLAYER_LEFT, { playerId: player.userId, reason });

  if (room.phase === "waiting" || room.phase === "countdown") {
    room.players.delete(player.userId);
    if (room.ownerId === player.userId && room.players.size > 0) {
      room.ownerId = room.players.keys().next().value;
    }
    if (room.players.size === 0) {
      clearTimeout(room.cleanupTimer);
      rooms.delete(room.id);
    } else if (room.phase === "countdown" && room.players.size < 2) {
      room.phase = "waiting";
      room.startAt = 0;
    }
    if (room.players.size > 0) broadcastState(io, room);
    return;
  }
  if (room.phase === "active") {
    player.alive = false;
    const remaining = [...room.players.values()].filter((candidate) => candidate.connected);
    if (remaining.length <= 1) {
      void finishMatch(io, room, remaining[0]?.userId ?? null, "disconnect",
        room.mode === "tdm" ? remaining[0]?.team ?? null : null, logger);
    } else {
      broadcastState(io, room);
    }
  }
}

export function registerGameRoomHandlers(io, logger) {
  const timer = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.phase === "waiting" && now - room.createdAt > 5 * 60_000) {
        emitRoom(io, room, E.ERROR, { message: "This room expired because no match was started." });
        for (const player of room.players.values()) {
          io.sockets.sockets.get(player.socketId)?.leave(room.id);
        }
        rooms.delete(room.id);
        continue;
      }
      const elapsedMs = Math.max(0, now - room.lastTickAt);
      room.lastTickAt = now;
      if (room.phase === "countdown") {
        try {
          updateRoom(io, room, now, 0, logger);
        } catch (error) {
          logger.error({ err: error, roomId: room.id }, "Authoritative game tick failed");
        }
      }
      if (room.phase !== "active") continue;
      room.tickAccumulator += Math.min(elapsedMs, 250) / 1000;
      let steps = 0;
      while (room.tickAccumulator >= 1 / 30 && steps < 5 && room.phase === "active") {
        room.tickAccumulator -= 1 / 30;
        steps += 1;
        try {
          updateRoom(io, room, now, 1 / 30, logger);
        } catch (error) {
          logger.error({ err: error, roomId: room.id }, "Authoritative game tick failed");
          break;
        }
      }
      if (steps === 5 && room.tickAccumulator >= 1 / 30) room.tickAccumulator = 0;
    }
  }, TICK_MS);
  timer.unref?.();

  io.on(E.CONNECTION, (socket) => {
    socket.on(E.ROOM_CREATE, async (payload = {}, ack) => {
      try {
        if (!["ffa", "tdm"].includes(payload.mode)) throw requestError("Choose FFA or TDM to create a room.");
        if (socket.data.roomId || socket.data.creatingRoom) throw requestError("Leave your current room before creating another.");
        if (findRoomForUser(socket.data.userId)) throw requestError("You are already in an online match.");
        if (rooms.size >= MAX_OPEN_ROOMS) throw requestError("The room service is busy. Please try again later.");
        socket.data.creatingRoom = true;
        const user = await User.findById(socket.data.userId).select("username");
        if (!user) throw requestError("Player account no longer exists.");
        const loadout = await loadPlayerLoadout(socket.data.userId);
        if (socket.data.roomId || findRoomForUser(socket.data.userId)) throw requestError("You are already in an online match.");
        const isPrivate = payload.isPrivate === true;
        const maxPlayers = Number.isInteger(payload.maxPlayers) && payload.maxPlayers >= 2 && payload.maxPlayers <= MAX_PLAYERS
          ? payload.maxPlayers
          : MAX_PLAYERS;
        const { room, player } = createRoom(user, socket, payload.mode, loadout, { isPrivate, maxPlayers });
        ackReply(ack, {
          ok: true, roomId: room.id, mode: room.mode, playerId: player.userId,
          phase: room.phase, isPrivate: room.isPrivate, ownerId: room.ownerId,
          maxPlayers: room.maxPlayers,
        });
        broadcastState(io, room);
        logger.info({ roomId: room.id, userId: player.userId, mode: room.mode }, "Game room created");
      } catch (error) {
        if (!error.clientSafe) logger.error({ err: error, userId: socket.data.userId }, "Failed to create game room");
        ackReply(ack, { ok: false, error: error.clientSafe ? error.message : "Unable to create a room right now." });
      } finally {
        delete socket.data.creatingRoom;
      }
    });

    socket.on(E.ROOM_JOIN, async (payload = {}, ack) => {
      try {
        const id = typeof payload.roomId === "string" ? payload.roomId.trim().toUpperCase() : "";
        const room = rooms.get(id);
        if (!room) throw requestError("Room not found. Check the room code and try again.");
        if (!["waiting", "countdown"].includes(room.phase)) throw requestError("This match has already started.");
        if (room.players.size + room.joiningUsers.size >= room.maxPlayers) {
          throw requestError(`This room is full (maximum ${room.maxPlayers} players).`);
        }
        if (room.players.has(socket.data.userId) || findRoomForUser(socket.data.userId)) throw requestError("You are already in an online match.");
        if (socket.data.roomId) throw requestError("Leave your current room before joining another.");
        const user = await User.findById(socket.data.userId).select("username");
        if (!user) throw requestError("Player account no longer exists.");
        if (!["waiting", "countdown"].includes(room.phase) ||
            room.players.size + room.joiningUsers.size >= room.maxPlayers) {
          throw requestError("This room is no longer available.");
        }
        if (room.players.has(socket.data.userId) || socket.data.roomId || findRoomForUser(socket.data.userId)) throw requestError("You are already in an online match.");
        room.joiningUsers.add(socket.data.userId);
        try {
          const loadout = await loadPlayerLoadout(socket.data.userId);
          if (rooms.get(id) !== room || !["waiting", "countdown"].includes(room.phase) ||
              room.players.size >= room.maxPlayers) throw requestError("This room is no longer available.");
          if (room.players.has(socket.data.userId) || socket.data.roomId || findRoomForUser(socket.data.userId)) {
            throw requestError("You are already in an online match.");
          }
          const player = addPlayer(room, user, socket, loadout);
          ackReply(ack, {
            ok: true, roomId: room.id, mode: room.mode, playerId: player.userId,
            phase: room.phase, isPrivate: room.isPrivate, ownerId: room.ownerId,
          });
          emitRoom(io, room, E.PLAYER_JOINED, { player: publicPlayer(player) });
          if (!room.isPrivate) scheduleStart(io, room);
          broadcastState(io, room);
        } finally {
          room.joiningUsers.delete(socket.data.userId);
        }
      } catch (error) {
        if (!error.clientSafe) logger.error({ err: error, userId: socket.data.userId }, "Failed to join game room");
        ackReply(ack, { ok: false, error: error.clientSafe ? error.message : "Unable to join that room right now." });
      }
    });

    socket.on(E.ROOM_START, (ack) => {
      const room = rooms.get(socket.data.roomId);
      if (!room || !room.isPrivate || room.ownerId !== socket.data.userId) {
        ackReply(ack, { ok: false, error: "Only the private room owner can start this match." });
        return;
      }
      if (room.phase !== "waiting" || room.players.size < 2) {
        ackReply(ack, { ok: false, error: "At least two players must be ready before starting." });
        return;
      }
      scheduleStart(io, room);
      ackReply(ack, { ok: true });
    });

    socket.on(E.PLAYER_INPUT, (payload = {}) => {
      const room = rooms.get(socket.data.roomId);
      const player = room?.players.get(socket.data.userId);
      const now = Date.now();
      if (!room || room.phase !== "active" || !player?.connected || !player.alive) return;
      if (now - player.lastInputAt < 20) return;
      player.lastInputAt = now;
      const angle = payload.angle;
      if (!Number.isFinite(angle) || angle < -Math.PI || angle > Math.PI) return;
      player.angle = angle;
      for (const control of ["up", "down", "left", "right", "firing"]) {
        if (typeof payload[control] !== "boolean") return;
      }
      player.input = {
        up: payload.up,
        down: payload.down,
        left: payload.left,
        right: payload.right,
        firing: payload.firing,
      };
    });

    socket.on(E.PLAYER_RELOAD, () => {
      const room = rooms.get(socket.data.roomId);
      const player = room?.players.get(socket.data.userId);
      if (room?.phase !== "active" || !player?.alive ||
          player.ammo === player.weapon.magazineCapacity || player.reloadUntil > Date.now()) return;
      player.reloadUntil = Date.now() + player.weapon.reloadSpeed * 1000;
    });

    socket.on(E.PLAYER_ABILITY, () => {
      const room = rooms.get(socket.data.roomId);
      const player = room?.players.get(socket.data.userId);
      const now = Date.now();
      if (room?.phase !== "active" || !player?.connected || !player.alive || now < player.abilityUntil) return;
      activateAbility(io, room, player, now, logger);
      broadcastState(io, room);
    });

    socket.on(E.ROOM_LEAVE, () => leaveRoom(io, socket, "left", logger));
    socket.on(E.DISCONNECT, (reason) => {
      logger.info({ socketId: socket.id, userId: socket.data.userId, reason }, "Socket disconnected");
      leaveRoom(io, socket, "disconnected", logger);
    });
  });

  return { close: () => clearInterval(timer) };
}
