import { ArmorTier, CharacterPrefix, CostumeId, FactionId, MountId, WingsId } from './shaiya';

export interface PlayerNetState {
  id: string;
  name: string;
  faction: FactionId;
  className: string;
  level: number;
  prefix: CharacterPrefix;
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
  armorTier: ArmorTier;
  helmetEnabled: boolean;
  costumeId?: CostumeId | null;
  wingsId?: WingsId | null;
  mountId?: MountId | null;
  mounted?: boolean;
  dead: boolean;
}

export interface IncomingDuelInvite {
  duelId: string;
  fromId: string;
  fromName: string;
  fromFaction: FactionId;
  fromLevel: number;
  fromClass: string;
  expiresAt: number;
}

export interface ActiveDuelHudState {
  duelId: string;
  p1Id: string;
  p1Name: string;
  p1Faction: FactionId;
  p2Id: string;
  p2Name: string;
  p2Faction: FactionId;
  mapId: number;
  status: 'countdown' | 'active';
  secondsLeft: number;
}

export interface DuelEndSummary {
  duelId: string;
  winnerId: string;
  winnerName: string;
  loserId: string;
  loserName: string;
  reason: 'ko' | 'forfeit' | 'disconnect' | 'map_change';
}

export interface ProjectedRemotePlayerTag {
  id: string;
  name: string;
  faction: FactionId;
  className: string;
  level: number;
  hp: number;
  maxHp: number;
  screenX: number;
  screenY: number;
  dist: number;
  visible: boolean;
  selected: boolean;
  inDuelWithMe: boolean;
  isEnemyFaction: boolean;
  dead: boolean;
}

export type PvpServerMessage =
  | { type: 'room_snapshot'; players: PlayerNetState[]; activeDuels: ActiveDuelHudState[] }
  | { type: 'player_joined'; player: PlayerNetState }
  | { type: 'player_updated'; player: PlayerNetState }
  | {
      type: 'player_moved';
      id: string;
      mapId: number;
      x: number;
      y: number;
      z: number;
      yaw: number;
      anim: PlayerNetState['anim'];
      mounted?: boolean;
    }
  | { type: 'player_left'; id: string }
  | { type: 'player_hp'; id: string; hp: number; maxHp: number; dead: boolean }
  | {
      type: 'pvp_hit';
      attackerId: string;
      attackerName: string;
      targetId: string;
      targetName: string;
      skillId: string;
      skillName: string;
      style: 'melee' | 'arrow' | 'magic';
      damage: number;
      targetHp: number;
      targetMaxHp: number;
      killed: boolean;
      isDuel: boolean;
    }
  | {
      type: 'duel_invited';
      duelId: string;
      fromId: string;
      fromName: string;
      fromFaction: FactionId;
      fromLevel: number;
      fromClass: string;
      expiresAt: number;
    }
  | { type: 'duel_invite_sent'; duelId: string; targetId: string; targetName: string }
  | { type: 'duel_declined'; duelId: string; byId: string; byName: string }
  | {
      type: 'duel_countdown';
      duelId: string;
      p1Id: string;
      p1Name: string;
      p1Faction: FactionId;
      p2Id: string;
      p2Name: string;
      p2Faction: FactionId;
      mapId: number;
      secondsLeft: number;
    }
  | {
      type: 'duel_start';
      duelId: string;
      p1Id: string;
      p1Name: string;
      p1Faction: FactionId;
      p2Id: string;
      p2Name: string;
      p2Faction: FactionId;
      mapId: number;
    }
  | {
      type: 'duel_end';
      duelId: string;
      winnerId: string;
      winnerName: string;
      loserId: string;
      loserName: string;
      reason: 'ko' | 'forfeit' | 'disconnect' | 'map_change';
    }
  | { type: 'pvp_error'; message: string };
