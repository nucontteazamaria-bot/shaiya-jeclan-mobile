import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_SHAIYA_HOST = (process.env.VITE_SHAIYA_HOST || '100.100.143.4').trim();
const DEFAULT_LOGIN_PORT = Number(process.env.VITE_SHAIYA_LOGIN_PORT || 30800);
const DEFAULT_GAME_PORT = Number(process.env.VITE_SHAIYA_GAME_PORT || 30810);

function sanitizeHost(raw: unknown): string {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s || s.length > 255) return DEFAULT_SHAIYA_HOST;
  // Allow IPv4, IPv6, or valid hostnames only
  if (!/^[a-zA-Z0-9.:-]+$/.test(s)) return DEFAULT_SHAIYA_HOST;
  return s;
}

function sanitizePort(raw: unknown, fallback = DEFAULT_LOGIN_PORT): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > 65535) return fallback;
  return n;
}

function probeTcpEndpoint(
  host: string,
  port: number,
  timeoutMs = 2800
): Promise<{ reachable: boolean; latencyMs: number; error?: string; code?: string }> {
  return new Promise((resolve) => {
    const start = Date.now();
    let settled = false;
    const sock = net.createConnection({ host, port });

    const done = (result: { reachable: boolean; latencyMs: number; error?: string; code?: string }) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(result);
    };

    sock.setTimeout(timeoutMs);
    sock.on('connect', () => {
      done({ reachable: true, latencyMs: Date.now() - start });
    });
    sock.on('timeout', () => {
      done({
        reachable: false,
        latencyMs: Date.now() - start,
        error: `Tiempo agotado conectando a ${host}:${port}`,
        code: 'ETIMEDOUT',
      });
    });
    sock.on('error', (err: NodeJS.ErrnoException) => {
      done({
        reachable: false,
        latencyMs: Date.now() - start,
        error: err.message || `Error conectando a ${host}:${port}`,
        code: err.code || 'ECONNERR',
      });
    });
  });
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      defaultHost: DEFAULT_SHAIYA_HOST,
      loginPort: DEFAULT_LOGIN_PORT,
      gamePort: DEFAULT_GAME_PORT,
    });
  });

  app.get('/api/shaiya-probe', async (req, res) => {
    const host = sanitizeHost(req.query.host);
    const loginPort = sanitizePort(req.query.loginPort ?? req.query.port, DEFAULT_LOGIN_PORT);
    const gamePort = sanitizePort(req.query.gamePort, DEFAULT_GAME_PORT);

    const [loginResult, gameResult] = await Promise.all([
      probeTcpEndpoint(host, loginPort, 2600),
      probeTcpEndpoint(host, gamePort, 2600),
    ]);

    res.json({
      host,
      loginPort,
      gamePort,
      login: loginResult,
      game: gameResult,
      reachable: loginResult.reachable || gameResult.reachable,
    });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  const pvpWss = new WebSocketServer({ noServer: true });

  interface ServerPvpPlayer {
    id: string;
    name: string;
    faction: 'luz' | 'furia';
    className: string;
    level: number;
    prefix: string;
    mapId: number;
    x: number;
    y: number;
    z: number;
    yaw: number;
    anim: 'IDLE' | 'RUN_' | 'ATK1' | 'DIE_';
    hp: number;
    maxHp: number;
    atkPower: number;
    defPower: number;
    weaponUrl: string;
    weaponClass: string;
    shieldUrl?: string;
    armorTier: string;
    helmetEnabled: boolean;
    costumeId?: string | null;
    wingsId?: string | null;
    mountId?: string | null;
    mounted?: boolean;
    dead: boolean;
    ws: WebSocket;
    lastAttackAt: number;
    lastSeenAt: number;
  }

  interface ServerPendingInvite {
    duelId: string;
    fromId: string;
    toId: string;
    mapId: number;
    expiresAt: number;
    timer: NodeJS.Timeout;
  }

  interface ServerActiveDuel {
    duelId: string;
    p1Id: string;
    p1Name: string;
    p1Faction: 'luz' | 'furia';
    p2Id: string;
    p2Name: string;
    p2Faction: 'luz' | 'furia';
    mapId: number;
    status: 'countdown' | 'active';
    secondsLeft: number;
    interval: NodeJS.Timeout | null;
  }

  interface ServerParty {
    partyId: string;
    leaderId: string;
    memberIds: string[];
  }

  interface ServerPendingPartyInvite {
    inviteId: string;
    fromId: string;
    toId: string;
    expiresAt: number;
    timer: NodeJS.Timeout;
  }

  const pvpPlayers = new Map<string, ServerPvpPlayer>();
  const socketToPlayerId = new Map<WebSocket, string>();
  const pendingInvites = new Map<string, ServerPendingInvite>();
  const activeDuels = new Map<string, ServerActiveDuel>();
  const parties = new Map<string, ServerParty>();
  const playerPartyId = new Map<string, string>();
  const pendingPartyInvites = new Map<string, ServerPendingPartyInvite>();

  const toPublicPlayer = (p: ServerPvpPlayer) => {
    const { ws: _ws, lastAttackAt: _atk, lastSeenAt: _seen, ...pub } = p;
    return pub;
  };

  const toPublicDuel = (d: ServerActiveDuel) => ({
    duelId: d.duelId,
    p1Id: d.p1Id,
    p1Name: d.p1Name,
    p1Faction: d.p1Faction,
    p2Id: d.p2Id,
    p2Name: d.p2Name,
    p2Faction: d.p2Faction,
    mapId: d.mapId,
    status: d.status,
    secondsLeft: d.secondsLeft,
  });

  const sendJson = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const buildPartyPayload = (party: ServerParty) => ({
    partyId: party.partyId,
    leaderId: party.leaderId,
    members: party.memberIds
      .map((id) => pvpPlayers.get(id))
      .filter((p): p is ServerPvpPlayer => Boolean(p))
      .map((p) => ({
        id: p.id,
        name: p.name,
        faction: p.faction,
        className: p.className,
        level: p.level,
        mapId: p.mapId,
        hp: p.hp,
        maxHp: p.maxHp,
        dead: p.dead,
      })),
  });

  const broadcastPartyState = (party: ServerParty) => {
    const payload = { type: 'party_state', party: buildPartyPayload(party) };
    for (const mid of party.memberIds) {
      const m = pvpPlayers.get(mid);
      if (m) sendJson(m.ws, payload);
    }
  };

  const syncPlayerPartyState = (playerId: string) => {
    const pid = playerPartyId.get(playerId);
    if (!pid) return;
    const party = parties.get(pid);
    if (party) broadcastPartyState(party);
  };

  const removePlayerFromParty = (playerId: string) => {
    const pid = playerPartyId.get(playerId);
    if (!pid) return;
    playerPartyId.delete(playerId);
    const party = parties.get(pid);
    if (!party) return;
    party.memberIds = party.memberIds.filter((id) => id !== playerId);
    const departing = pvpPlayers.get(playerId);
    if (departing) {
      sendJson(departing.ws, { type: 'party_state', party: null });
    }
    if (party.memberIds.length < 2) {
      parties.delete(pid);
      for (const remId of party.memberIds) {
        playerPartyId.delete(remId);
        const rem = pvpPlayers.get(remId);
        if (rem) sendJson(rem.ws, { type: 'party_state', party: null });
      }
      return;
    }
    if (party.leaderId === playerId) {
      party.leaderId = party.memberIds[0];
    }
    broadcastPartyState(party);
  };

  const broadcastMap = (mapId: number, payload: unknown, excludeId?: string) => {
    const raw = JSON.stringify(payload);
    for (const p of pvpPlayers.values()) {
      if (p.mapId === mapId && p.id !== excludeId && p.ws.readyState === p.ws.OPEN) {
        p.ws.send(raw);
      }
    }
  };

  const findActiveDuelForPlayer = (playerId: string): ServerActiveDuel | undefined => {
    for (const d of activeDuels.values()) {
      if (d.p1Id === playerId || d.p2Id === playerId) return d;
    }
    return undefined;
  };

  const findActiveDuelBetween = (aId: string, bId: string): ServerActiveDuel | undefined => {
    for (const d of activeDuels.values()) {
      if ((d.p1Id === aId && d.p2Id === bId) || (d.p1Id === bId && d.p2Id === aId)) {
        return d;
      }
    }
    return undefined;
  };

  const clearPendingInvitesFor = (playerId: string) => {
    for (const [duelId, inv] of pendingInvites.entries()) {
      if (inv.fromId === playerId || inv.toId === playerId) {
        clearTimeout(inv.timer);
        pendingInvites.delete(duelId);
      }
    }
    for (const [inviteId, inv] of pendingPartyInvites.entries()) {
      if (inv.fromId === playerId || inv.toId === playerId) {
        clearTimeout(inv.timer);
        pendingPartyInvites.delete(inviteId);
      }
    }
  };

  const endDuel = (
    duel: ServerActiveDuel,
    winnerId: string,
    loserId: string,
    reason: 'ko' | 'forfeit' | 'disconnect' | 'map_change'
  ) => {
    if (!activeDuels.has(duel.duelId)) return;
    if (duel.interval) {
      clearInterval(duel.interval);
      duel.interval = null;
    }
    activeDuels.delete(duel.duelId);

    const winner = pvpPlayers.get(winnerId);
    const loser = pvpPlayers.get(loserId);
    const winnerName =
      winner?.name ?? (winnerId === duel.p1Id ? duel.p1Name : duel.p2Name);
    const loserName =
      loser?.name ?? (loserId === duel.p1Id ? duel.p1Name : duel.p2Name);

    const endMsg = {
      type: 'duel_end',
      duelId: duel.duelId,
      winnerId,
      winnerName,
      loserId,
      loserName,
      reason,
    };

    if (winner) sendJson(winner.ws, endMsg);
    if (loser) sendJson(loser.ws, endMsg);
    broadcastMap(duel.mapId, endMsg);

    // Restore duelists after a brief pause just like original Shaiya duels
    setTimeout(() => {
      for (const pid of [duel.p1Id, duel.p2Id]) {
        const pl = pvpPlayers.get(pid);
        if (!pl) continue;
        pl.dead = false;
        pl.hp = pl.maxHp;
        pl.anim = 'IDLE';
        broadcastMap(pl.mapId, {
          type: 'player_hp',
          id: pl.id,
          hp: pl.hp,
          maxHp: pl.maxHp,
          dead: false,
        });
        syncPlayerPartyState(pl.id);
      }
    }, 2400);
  };

  const removePvpPlayer = (playerId: string) => {
    const existing = pvpPlayers.get(playerId);
    if (!existing) return;
    clearPendingInvitesFor(playerId);
    removePlayerFromParty(playerId);
    const duel = findActiveDuelForPlayer(playerId);
    if (duel) {
      const winnerId = duel.p1Id === playerId ? duel.p2Id : duel.p1Id;
      endDuel(duel, winnerId, playerId, 'disconnect');
    }
    pvpPlayers.delete(playerId);
    broadcastMap(existing.mapId, { type: 'player_left', id: playerId }, playerId);
  };

  pvpWss.on('connection', (ws: WebSocket) => {
    ws.on('message', (raw: RawData) => {
      let msg: Record<string, unknown>;
      try {
        const text = Array.isArray(raw)
          ? Buffer.concat(raw).toString('utf8')
          : Buffer.isBuffer(raw)
            ? raw.toString('utf8')
            : Buffer.from(raw).toString('utf8');
        msg = JSON.parse(text) as Record<string, unknown>;
      } catch {
        return;
      }

      const kind = typeof msg.type === 'string' ? msg.type : '';
      const now = Date.now();

      if (kind === 'join') {
        const rawP = (msg.player ?? {}) as Record<string, unknown>;
        const id = typeof rawP.id === 'string' ? rawP.id.trim().slice(0, 64) : '';
        if (!id) return;

        const prevId = socketToPlayerId.get(ws);
        if (prevId && prevId !== id) {
          removePvpPlayer(prevId);
        }
        const prevById = pvpPlayers.get(id);
        const prevMapId = prevById?.mapId;
        const mapId = Number(rawP.mapId) || 1;

        if (prevById && prevMapId !== undefined && prevMapId !== mapId) {
          broadcastMap(prevMapId, { type: 'player_left', id }, id);
          const duel = findActiveDuelForPlayer(id);
          if (duel) {
            const winnerId = duel.p1Id === id ? duel.p2Id : duel.p1Id;
            endDuel(duel, winnerId, id, 'map_change');
          }
          clearPendingInvitesFor(id);
        }

        const maxHp = Math.max(100, Number(rawP.maxHp) || 500);
        const incomingY = Number(rawP.y) || 0;
        const resolvedY =
          prevById && prevMapId === mapId && incomingY === 0 && prevById.y !== 0
            ? prevById.y
            : incomingY;
        const playerRecord: ServerPvpPlayer = {
          id,
          name: String(rawP.name || 'Aventurero').slice(0, 32),
          faction: rawP.faction === 'furia' ? 'furia' : 'luz',
          className: String(rawP.className || 'Guerrero').slice(0, 32),
          level: Math.max(1, Number(rawP.level) || 1),
          prefix: String(rawP.prefix || 'hu_ma').slice(0, 16),
          mapId,
          x: Number(rawP.x) || 0,
          y: resolvedY,
          z: Number(rawP.z) || 0,
          yaw: Number(rawP.yaw) || 0,
          anim: (rawP.anim as ServerPvpPlayer['anim']) || 'IDLE',
          hp: prevById ? Math.min(maxHp, prevById.hp) : Math.min(maxHp, Math.max(0, Number(rawP.hp) || maxHp)),
          maxHp,
          atkPower: Math.max(10, Number(rawP.atkPower) || 40),
          defPower: Math.max(0, Number(rawP.defPower) || 15),
          weaponUrl: String(rawP.weaponUrl || '/shaiya/item_01_01111_01111.bin'),
          weaponClass: String(rawP.weaponClass || '01'),
          shieldUrl: typeof rawP.shieldUrl === 'string' ? rawP.shieldUrl : undefined,
          armorTier: String(rawP.armorTier || '1'),
          helmetEnabled: Boolean(rawP.helmetEnabled),
          costumeId: typeof rawP.costumeId === 'string' ? rawP.costumeId : null,
          wingsId: typeof rawP.wingsId === 'string' ? rawP.wingsId : null,
          mountId: typeof rawP.mountId === 'string' ? rawP.mountId : null,
          mounted: Boolean(rawP.mounted),
          dead: prevById ? prevById.dead : Boolean(rawP.dead),
          ws,
          lastAttackAt: prevById?.lastAttackAt ?? 0,
          lastSeenAt: now,
        };

        pvpPlayers.set(id, playerRecord);
        socketToPlayerId.set(ws, id);

        const peers = Array.from(pvpPlayers.values())
          .filter((p) => p.mapId === mapId && p.id !== id)
          .map(toPublicPlayer);
        const mapDuels = Array.from(activeDuels.values())
          .filter((d) => d.mapId === mapId)
          .map(toPublicDuel);
        const curPartyId = playerPartyId.get(id);
        const curParty = curPartyId ? parties.get(curPartyId) : undefined;

        sendJson(ws, {
          type: 'room_snapshot',
          players: peers,
          activeDuels: mapDuels,
          myParty: curParty ? buildPartyPayload(curParty) : null,
        });
        broadcastMap(
          mapId,
          { type: prevById && prevMapId === mapId ? 'player_updated' : 'player_joined', player: toPublicPlayer(playerRecord) },
          id
        );
        syncPlayerPartyState(id);
        return;
      }

      const pid = socketToPlayerId.get(ws);
      if (!pid) return;
      const actor = pvpPlayers.get(pid);
      if (!actor) return;
      actor.lastSeenAt = now;

      if (kind === 'move') {
        const nextMap = Number(msg.mapId) || actor.mapId;
        const mapChanged = nextMap !== actor.mapId;
        if (mapChanged) {
          broadcastMap(actor.mapId, { type: 'player_left', id: actor.id }, actor.id);
          const duel = findActiveDuelForPlayer(actor.id);
          if (duel) {
            const winnerId = duel.p1Id === actor.id ? duel.p2Id : duel.p1Id;
            endDuel(duel, winnerId, actor.id, 'map_change');
          }
          actor.mapId = nextMap;
        }
        actor.x = Number(msg.x) || 0;
        actor.y = Number(msg.y) || 0;
        actor.z = Number(msg.z) || 0;
        actor.yaw = Number(msg.yaw) || 0;
        if (msg.anim === 'IDLE' || msg.anim === 'RUN_' || msg.anim === 'ATK1' || msg.anim === 'DIE_') {
          actor.anim = msg.anim;
        }
        if (typeof msg.mounted === 'boolean') actor.mounted = msg.mounted;
        if (mapChanged) {
          broadcastMap(actor.mapId, { type: 'player_joined', player: toPublicPlayer(actor) }, actor.id);
          syncPlayerPartyState(actor.id);
        } else {
          broadcastMap(
            actor.mapId,
            {
              type: 'player_moved',
              id: actor.id,
              mapId: actor.mapId,
              x: actor.x,
              y: actor.y,
              z: actor.z,
              yaw: actor.yaw,
              anim: actor.anim,
              mounted: actor.mounted,
            },
            actor.id
          );
        }
        return;
      }

      if (kind === 'pvp_heal') {
        const nextHp = Math.min(actor.maxHp, Math.max(0, Number(msg.hp) || actor.hp));
        actor.hp = nextHp;
        if (nextHp > 0) actor.dead = false;
        broadcastMap(actor.mapId, {
          type: 'player_hp',
          id: actor.id,
          hp: actor.hp,
          maxHp: actor.maxHp,
          dead: actor.dead,
        });
        syncPlayerPartyState(actor.id);
        return;
      }

      if (kind === 'ally_heal') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const target = pvpPlayers.get(targetId);
        if (!target || target.mapId !== actor.mapId || target.dead) return;
        const actorParty = playerPartyId.get(actor.id);
        const sameParty = Boolean(actorParty && actorParty === playerPartyId.get(target.id));
        const sameFaction = actor.faction === target.faction;
        if (!sameParty && !sameFaction) {
          sendJson(ws, { type: 'pvp_error', message: 'Solo puedes curar aliados o miembros de tu grupo.' });
          return;
        }
        const rawHeal = Math.max(10, Math.min(2500, Math.round(Number(msg.amount) || 120)));
        const beforeHp = target.hp;
        target.hp = Math.min(target.maxHp, target.hp + rawHeal);
        const healedAmount = Math.max(0, target.hp - beforeHp);
        broadcastMap(actor.mapId, {
          type: 'player_hp',
          id: target.id,
          hp: target.hp,
          maxHp: target.maxHp,
          dead: false,
        });
        const healMsg = {
          type: 'ally_healed',
          healerId: actor.id,
          healerName: actor.name,
          targetId: target.id,
          targetName: target.name,
          amount: healedAmount > 0 ? healedAmount : rawHeal,
          targetHp: target.hp,
          targetMaxHp: target.maxHp,
        };
        sendJson(ws, healMsg);
        if (target.id !== actor.id) sendJson(target.ws, healMsg);
        syncPlayerPartyState(target.id);
        return;
      }

      if (kind === 'pvp_respawn') {
        actor.dead = false;
        actor.hp = actor.maxHp;
        actor.anim = 'IDLE';
        broadcastMap(actor.mapId, {
          type: 'player_hp',
          id: actor.id,
          hp: actor.hp,
          maxHp: actor.maxHp,
          dead: false,
        });
        syncPlayerPartyState(actor.id);
        return;
      }

      if (kind === 'duel_invite') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const target = pvpPlayers.get(targetId);
        if (!target || target.id === actor.id) {
          sendJson(ws, { type: 'pvp_error', message: 'Jugador objetivo no disponible.' });
          return;
        }
        if (target.mapId !== actor.mapId) {
          sendJson(ws, { type: 'pvp_error', message: 'El jugador debe estar en el mismo mapa.' });
          return;
        }
        if (actor.dead || target.dead) {
          sendJson(ws, { type: 'pvp_error', message: 'Ambos combatientes deben estar vivos.' });
          return;
        }
        if (findActiveDuelForPlayer(actor.id) || findActiveDuelForPlayer(target.id)) {
          sendJson(ws, { type: 'pvp_error', message: 'Uno de los jugadores ya está en un duelo.' });
          return;
        }
        for (const inv of pendingInvites.values()) {
          if (
            (inv.fromId === actor.id && inv.toId === target.id) ||
            (inv.toId === target.id) ||
            (inv.fromId === actor.id)
          ) {
            sendJson(ws, { type: 'pvp_error', message: 'Ya hay una invitación de duelo pendiente.' });
            return;
          }
        }

        const duelId = `duel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const expiresAt = now + 30_000;
        const timer = setTimeout(() => {
          pendingInvites.delete(duelId);
        }, 30_000);
        pendingInvites.set(duelId, {
          duelId,
          fromId: actor.id,
          toId: target.id,
          mapId: actor.mapId,
          expiresAt,
          timer,
        });

        sendJson(target.ws, {
          type: 'duel_invited',
          duelId,
          fromId: actor.id,
          fromName: actor.name,
          fromFaction: actor.faction,
          fromLevel: actor.level,
          fromClass: actor.className,
          expiresAt,
        });
        sendJson(ws, {
          type: 'duel_invite_sent',
          duelId,
          targetId: target.id,
          targetName: target.name,
        });
        return;
      }

      if (kind === 'duel_response') {
        const duelId = typeof msg.duelId === 'string' ? msg.duelId : '';
        const accept = Boolean(msg.accept);
        const inv = pendingInvites.get(duelId);
        if (!inv || inv.toId !== actor.id) {
          return;
        }
        clearTimeout(inv.timer);
        pendingInvites.delete(duelId);

        const challenger = pvpPlayers.get(inv.fromId);
        if (!challenger) {
          sendJson(ws, { type: 'pvp_error', message: 'El retador ya no está conectado.' });
          return;
        }
        if (!accept) {
          sendJson(challenger.ws, {
            type: 'duel_declined',
            duelId,
            byId: actor.id,
            byName: actor.name,
          });
          return;
        }
        if (challenger.mapId !== actor.mapId || challenger.dead || actor.dead) {
          sendJson(ws, { type: 'pvp_error', message: 'No se pudo iniciar el duelo en este momento.' });
          sendJson(challenger.ws, { type: 'pvp_error', message: 'No se pudo iniciar el duelo en este momento.' });
          return;
        }

        // Restore HP on duel acceptance so fight starts cleanly after the 20s countdown
        challenger.hp = challenger.maxHp;
        actor.hp = actor.maxHp;
        broadcastMap(actor.mapId, { type: 'player_hp', id: challenger.id, hp: challenger.hp, maxHp: challenger.maxHp, dead: false });
        broadcastMap(actor.mapId, { type: 'player_hp', id: actor.id, hp: actor.hp, maxHp: actor.maxHp, dead: false });

        const duel: ServerActiveDuel = {
          duelId,
          p1Id: challenger.id,
          p1Name: challenger.name,
          p1Faction: challenger.faction,
          p2Id: actor.id,
          p2Name: actor.name,
          p2Faction: actor.faction,
          mapId: actor.mapId,
          status: 'countdown',
          secondsLeft: 5,
          interval: null,
        };
        activeDuels.set(duelId, duel);

        const emitCountdown = () => {
          const payload = {
            type: 'duel_countdown',
            duelId: duel.duelId,
            p1Id: duel.p1Id,
            p1Name: duel.p1Name,
            p1Faction: duel.p1Faction,
            p2Id: duel.p2Id,
            p2Name: duel.p2Name,
            p2Faction: duel.p2Faction,
            mapId: duel.mapId,
            secondsLeft: duel.secondsLeft,
          };
          broadcastMap(duel.mapId, payload);
        };

        emitCountdown();

        duel.interval = setInterval(() => {
          const cur = activeDuels.get(duelId);
          if (!cur) return;
          const p1 = pvpPlayers.get(cur.p1Id);
          const p2 = pvpPlayers.get(cur.p2Id);
          if (!p1 || !p2 || p1.mapId !== cur.mapId || p2.mapId !== cur.mapId) {
            const winId = p1 && p1.mapId === cur.mapId ? cur.p1Id : cur.p2Id;
            const loseId = winId === cur.p1Id ? cur.p2Id : cur.p1Id;
            endDuel(cur, winId, loseId, 'map_change');
            return;
          }

          cur.secondsLeft -= 1;
          if (cur.secondsLeft > 0) {
            emitCountdown();
            return;
          }

          if (cur.interval) {
            clearInterval(cur.interval);
            cur.interval = null;
          }
          cur.secondsLeft = 0;
          cur.status = 'active';
          p1.hp = p1.maxHp;
          p2.hp = p2.maxHp;
          broadcastMap(cur.mapId, { type: 'player_hp', id: p1.id, hp: p1.hp, maxHp: p1.maxHp, dead: false });
          broadcastMap(cur.mapId, { type: 'player_hp', id: p2.id, hp: p2.hp, maxHp: p2.maxHp, dead: false });
          broadcastMap(cur.mapId, {
            type: 'duel_start',
            duelId: cur.duelId,
            p1Id: cur.p1Id,
            p1Name: cur.p1Name,
            p1Faction: cur.p1Faction,
            p2Id: cur.p2Id,
            p2Name: cur.p2Name,
            p2Faction: cur.p2Faction,
            mapId: cur.mapId,
          });
        }, 1000);
        return;
      }

      if (kind === 'duel_forfeit') {
        const duel = findActiveDuelForPlayer(actor.id);
        if (!duel) return;
        const winnerId = duel.p1Id === actor.id ? duel.p2Id : duel.p1Id;
        endDuel(duel, winnerId, actor.id, 'forfeit');
        return;
      }

      if (kind === 'pvp_attack') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const target = pvpPlayers.get(targetId);
        if (!target || target.id === actor.id) return;
        if (target.mapId !== actor.mapId) return;
        if (actor.dead || target.dead) return;
        if (now - actor.lastAttackAt < 420) return;

        const style: 'melee' | 'arrow' | 'magic' =
          msg.style === 'arrow' ? 'arrow' : msg.style === 'magic' ? 'magic' : 'melee';
        const dist = Math.hypot(target.x - actor.x, target.z - actor.z);
        const maxRange = style === 'melee' ? 8.5 : 34.0;
        if (dist > maxRange) {
          sendJson(ws, { type: 'pvp_error', message: 'Objetivo fuera de alcance.' });
          return;
        }

        const duelBetween = findActiveDuelBetween(actor.id, target.id);
        const actorParty = playerPartyId.get(actor.id);
        const sameParty = Boolean(actorParty && actorParty === playerPartyId.get(target.id));
        const isEnemyFaction = actor.faction !== target.faction;
        let isDuelHit = false;

        if (duelBetween) {
          if (duelBetween.status === 'countdown') {
            sendJson(ws, {
              type: 'pvp_error',
              message: `El combate comienza en ${duelBetween.secondsLeft}s.`,
            });
            return;
          }
          isDuelHit = true;
        } else if (sameParty) {
          sendJson(ws, {
            type: 'pvp_error',
            message: 'Ese jugador está en tu grupo. Usa "Invitar a combate" para duelos amistosos.',
          });
          return;
        } else if (!isEnemyFaction) {
          sendJson(ws, {
            type: 'pvp_error',
            message: 'Misma facción: invita al jugador a combate (Duelo) para luchar.',
          });
          return;
        }

        actor.lastAttackAt = now;
        const rawSkillDmg = Math.max(12, Math.min(2500, Number(msg.rawDamage) || actor.atkPower));
        const variance = 0.88 + Math.random() * 0.24;
        const mitigated = Math.max(
          8,
          Math.round((rawSkillDmg + actor.atkPower * 0.35) * variance - target.defPower * 0.28)
        );
        target.hp = Math.max(0, target.hp - mitigated);
        const killed = target.hp <= 0;
        if (killed) {
          target.dead = true;
          target.anim = 'DIE_';
        }

        broadcastMap(actor.mapId, {
          type: 'pvp_hit',
          attackerId: actor.id,
          attackerName: actor.name,
          targetId: target.id,
          targetName: target.name,
          skillId: String(msg.skillId || 'basic'),
          skillName: String(msg.skillName || 'Ataque'),
          style,
          damage: mitigated,
          targetHp: target.hp,
          targetMaxHp: target.maxHp,
          killed,
          isDuel: isDuelHit,
        });
        syncPlayerPartyState(target.id);

        if (killed && duelBetween) {
          endDuel(duelBetween, actor.id, target.id, 'ko');
        }
        return;
      }

      if (kind === 'party_invite') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const target = pvpPlayers.get(targetId);
        if (!target || target.id === actor.id) {
          sendJson(ws, { type: 'pvp_error', message: 'Jugador no disponible para invitar a grupo.' });
          return;
        }
        const actorPid = playerPartyId.get(actor.id);
        if (actorPid) {
          const curParty = parties.get(actorPid);
          if (curParty) {
            if (curParty.leaderId !== actor.id) {
              sendJson(ws, { type: 'pvp_error', message: 'Solo el líder del grupo puede invitar nuevos miembros.' });
              return;
            }
            if (curParty.memberIds.length >= 7) {
              sendJson(ws, { type: 'pvp_error', message: 'El grupo está lleno (máximo 7 jugadores).' });
              return;
            }
            if (curParty.memberIds.includes(target.id)) {
              sendJson(ws, { type: 'pvp_error', message: 'Ese jugador ya está en tu grupo.' });
              return;
            }
          }
        }
        if (playerPartyId.has(target.id)) {
          sendJson(ws, { type: 'pvp_error', message: `${target.name} ya pertenece a otro grupo.` });
          return;
        }
        for (const inv of pendingPartyInvites.values()) {
          if (inv.fromId === actor.id && inv.toId === target.id) {
            sendJson(ws, { type: 'pvp_error', message: `Ya enviaste una invitación de grupo a ${target.name}.` });
            return;
          }
          if (inv.toId === target.id) {
            sendJson(ws, { type: 'pvp_error', message: `${target.name} ya tiene una invitación de grupo pendiente.` });
            return;
          }
        }

        const inviteId = `partyinv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const expiresAt = now + 30_000;
        const timer = setTimeout(() => {
          pendingPartyInvites.delete(inviteId);
        }, 30_000);
        pendingPartyInvites.set(inviteId, {
          inviteId,
          fromId: actor.id,
          toId: target.id,
          expiresAt,
          timer,
        });

        sendJson(target.ws, {
          type: 'party_invited',
          inviteId,
          fromId: actor.id,
          fromName: actor.name,
          fromFaction: actor.faction,
          fromLevel: actor.level,
          fromClass: actor.className,
          expiresAt,
        });
        sendJson(ws, {
          type: 'party_invite_sent',
          inviteId,
          targetId: target.id,
          targetName: target.name,
        });
        return;
      }

      if (kind === 'party_response') {
        const inviteId = typeof msg.inviteId === 'string' ? msg.inviteId : '';
        const accept = Boolean(msg.accept);
        const inv = pendingPartyInvites.get(inviteId);
        if (!inv || inv.toId !== actor.id) return;
        clearTimeout(inv.timer);
        pendingPartyInvites.delete(inviteId);

        const inviter = pvpPlayers.get(inv.fromId);
        if (!inviter) {
          sendJson(ws, { type: 'pvp_error', message: 'El jugador que te invitó ya no está conectado.' });
          return;
        }
        if (!accept) {
          sendJson(inviter.ws, {
            type: 'party_declined',
            inviteId,
            byId: actor.id,
            byName: actor.name,
          });
          return;
        }
        if (playerPartyId.has(actor.id)) {
          sendJson(ws, { type: 'pvp_error', message: 'Ya perteneces a un grupo.' });
          return;
        }

        const existingPid = playerPartyId.get(inviter.id);
        let party = existingPid ? parties.get(existingPid) : undefined;
        if (party) {
          if (party.memberIds.length >= 7) {
            sendJson(ws, { type: 'pvp_error', message: 'El grupo ya alcanzó el máximo de 7 jugadores.' });
            return;
          }
          party.memberIds.push(actor.id);
          playerPartyId.set(actor.id, party.partyId);
        } else {
          const partyId = `party_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          party = {
            partyId,
            leaderId: inviter.id,
            memberIds: [inviter.id, actor.id],
          };
          parties.set(partyId, party);
          playerPartyId.set(inviter.id, partyId);
          playerPartyId.set(actor.id, partyId);
        }
        broadcastPartyState(party);
        return;
      }

      if (kind === 'party_leave') {
        removePlayerFromParty(actor.id);
        return;
      }

      if (kind === 'party_kick') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const pid = playerPartyId.get(actor.id);
        if (!pid) return;
        const party = parties.get(pid);
        if (!party || party.leaderId !== actor.id || targetId === actor.id) return;
        if (!party.memberIds.includes(targetId)) return;
        removePlayerFromParty(targetId);
        return;
      }

      if (kind === 'party_chat') {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 240) : '';
        if (!text) return;
        const pid = playerPartyId.get(actor.id);
        const party = pid ? parties.get(pid) : undefined;
        if (!party) {
          sendJson(ws, { type: 'pvp_error', message: 'No estás en ningún grupo.' });
          return;
        }
        const chatMsg = {
          type: 'party_chat_msg',
          fromId: actor.id,
          fromName: actor.name,
          text,
        };
        for (const mid of party.memberIds) {
          const m = pvpPlayers.get(mid);
          if (m) sendJson(m.ws, chatMsg);
        }
        return;
      }

      if (kind === 'world_chat') {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 240) : '';
        if (!text) return;
        const channel = msg.channel === 'whisper' ? 'whisper' : 'normal';
        if (channel === 'whisper') {
          const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
          const target = pvpPlayers.get(targetId);
          if (!target) {
            sendJson(ws, { type: 'pvp_error', message: 'El destinatario del susurro no está conectado.' });
            return;
          }
          const payload = {
            type: 'world_chat_msg',
            fromId: actor.id,
            fromName: actor.name,
            faction: actor.faction,
            channel: 'whisper',
            targetId: target.id,
            targetName: target.name,
            text,
          };
          sendJson(ws, payload);
          if (target.id !== actor.id) sendJson(target.ws, payload);
        } else {
          broadcastMap(
            actor.mapId,
            {
              type: 'world_chat_msg',
              fromId: actor.id,
              fromName: actor.name,
              faction: actor.faction,
              channel: 'normal',
              text,
            },
            actor.id
          );
        }
        return;
      }

      if (kind === 'player_emote') {
        const emote = typeof msg.emote === 'string' ? msg.emote.slice(0, 24) : '';
        if (!emote) return;
        broadcastMap(
          actor.mapId,
          {
            type: 'player_emote',
            id: actor.id,
            name: actor.name,
            emote,
          },
          actor.id
        );
      }
    });

    ws.on('close', () => {
      const pid = socketToPlayerId.get(ws);
      socketToPlayerId.delete(ws);
      if (pid) {
        const cur = pvpPlayers.get(pid);
        if (cur && cur.ws === ws) {
          removePvpPlayer(pid);
        }
      }
    });
  });

  function attachBridge(
    ws: WebSocket,
    tcpSocket: net.Socket | null,
    earlyChunks: Buffer[],
    connectErrorReason?: string
  ) {
    if (!tcpSocket || connectErrorReason) {
      if (ws.readyState === ws.OPEN) {
        ws.close(4002, (connectErrorReason || 'TCP connect failed').slice(0, 118));
      }
      return;
    }

    while (earlyChunks.length > 0 && ws.readyState === ws.OPEN) {
      const chunk = earlyChunks.shift();
      if (chunk) ws.send(chunk, { binary: true });
    }

    tcpSocket.on('data', (chunk: Buffer) => {
      if (ws.readyState === ws.OPEN) {
        ws.send(chunk, { binary: true });
      }
    });

    tcpSocket.on('error', (err: NodeJS.ErrnoException) => {
      const reason = `${err.code || 'TCP_ERR'}: ${err.message}`.slice(0, 118);
      if (ws.readyState === ws.OPEN) {
        ws.close(4002, reason);
      }
    });

    tcpSocket.on('close', () => {
      if (ws.readyState === ws.OPEN) {
        ws.close(1000, 'TCP closed');
      }
    });

    ws.on('message', (data: RawData) => {
      const buf = Array.isArray(data)
        ? Buffer.concat(data)
        : Buffer.isBuffer(data)
          ? data
          : Buffer.from(data);
      if (!tcpSocket.destroyed) {
        tcpSocket.write(buf);
      }
    });

    ws.on('close', () => {
      tcpSocket.destroy();
    });

    ws.on('error', () => {
      tcpSocket.destroy();
    });
  }

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/api/pvp-ws') {
      pvpWss.handleUpgrade(req, socket, head, (ws) => {
        pvpWss.emit('connection', ws, req);
      });
      return;
    }
    if (pathname !== '/api/shaiya-ws') return;

    const url = new URL(req.url || '/api/shaiya-ws', `http://${req.headers.host || 'localhost'}`);
    const targetHost = sanitizeHost(url.searchParams.get('host'));
    const targetPort = sanitizePort(url.searchParams.get('port'), DEFAULT_LOGIN_PORT);

    const tcpSocket = new net.Socket();
    tcpSocket.setNoDelay(true);
    tcpSocket.setKeepAlive(true, 15000);

    const earlyChunks: Buffer[] = [];
    let upgraded = false;

    const finishUpgrade = (errReason?: string) => {
      if (upgraded) return;
      upgraded = true;
      clearTimeout(connectTimer);
      tcpSocket.removeAllListeners('timeout');
      if (errReason) {
        tcpSocket.destroy();
      }
      if (socket.destroyed) {
        tcpSocket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        attachBridge(ws, errReason ? null : tcpSocket, earlyChunks, errReason);
      });
    };

    const connectTimer = setTimeout(() => {
      finishUpgrade(`ETIMEDOUT: Tiempo agotado conectando a ${targetHost}:${targetPort}`);
    }, 4500);

    tcpSocket.on('data', (chunk: Buffer) => {
      if (!upgraded) earlyChunks.push(chunk);
    });

    tcpSocket.once('connect', () => {
      finishUpgrade();
    });

    tcpSocket.once('error', (err: NodeJS.ErrnoException) => {
      finishUpgrade(`${err.code || 'TCP_ERR'}: ${err.message}`);
    });

    tcpSocket.connect(targetPort, targetHost);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `[Shaiya Server Bridge] http://0.0.0.0:${PORT} -> target ${DEFAULT_SHAIYA_HOST}:${DEFAULT_LOGIN_PORT}/${DEFAULT_GAME_PORT}`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
