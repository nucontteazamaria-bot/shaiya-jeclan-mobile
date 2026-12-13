import { InventoryItem, QuestEntry } from '../types/shaiya';
import { SHAIYA_MAPS as BASE_SHAIYA_MAPS, ShaiyaMapConfig } from './worldCatalogData';
import {
  BLACKSMITH_TYPE_IDS,
  EXTRA_SHAIYA_MAPS,
  GATEKEEPERS_BY_ID,
  GATEKEEPERS_BY_NAME,
  WAREHOUSE_TYPE_IDS,
} from './gatekeeperData';

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  modelUrl: string;
  x: number;
  z: number;
  facing: number;
  scale: number;
  role: 'quest' | 'merchant' | 'guide' | 'blacksmith' | 'warehouse';
  npcType?: number;
  npcTypeId?: number;
  greeting: string;
}

export interface PortalDef {
  id: string;
  name: string;
  region: string;
  levelRange: string;
  x: number;
  z: number;
  destMapId?: number;
  destX?: number;
  destZ?: number;
  description: string;
  isMainGate?: boolean;
}

export interface ShopCatalogItem {
  id: string;
  name: string;
  price: number;
  kind: InventoryItem['kind'];
  description: string;
  accent: string;
  weaponUrl?: string;
  weaponClass?: string;
  shieldUrl?: string;
  armorTier?: '1' | '10' | '20';
  helmetEnabled?: boolean;
  atkBonus?: number;
  defBonus?: number;
  qty?: number;
  spriteSheet?: string;
  spriteCell?: number;
}

export const WORLD_NPCS: NpcDef[] = [
  {
    id: 'npc_ashilry',
    name: 'Comandante Ashilry',
    title: '[Capitana de Guardia]',
    modelUrl: '/shaiya/npc_NPC_Ashilry_001.bin',
    x: -199,
    z: 504,
    facing: 2.6,
    scale: 1.0,
    role: 'quest',
    greeting:
      'Soldado, Bosque Ráfaga está inquieto hoy. Los zorros y monitos están saqueando los suministros de Apulune.',
  },
  {
    id: 'npc_armsm_shop',
    name: 'Mercader Hoss',
    title: '[Armas y Armaduras]',
    modelUrl: '/shaiya/npc_NPC_Armsm_002.bin',
    x: -214,
    z: 504,
    facing: 1.1,
    scale: 1.0,
    role: 'merchant',
    greeting:
      'Tengo acero recién forjado, báculos arcanos, arcos, escudos y conjuntos de armadura para tu clase.',
  },
  {
    id: 'npc_keira',
    name: 'Maestra Keira',
    title: '[Instructora de Caza]',
    modelUrl: '/shaiya/npc_NPC_Armsm_007.bin',
    x: -201,
    z: 521,
    facing: 3.1,
    scale: 1.0,
    role: 'quest',
    greeting:
      'Si quieres demostrar tu valía en combate, limpia los caminos de jabalíes y lobos colmillomochos.',
  },
  {
    id: 'npc_eldon',
    name: 'Sabio Eldon',
    title: '[Cronista de Etain]',
    modelUrl: '/shaiya/npc_MPC_hu_old1.bin',
    x: -196,
    z: 488,
    facing: 0.25,
    scale: 1.0,
    role: 'guide',
    greeting:
      'Las aguas cristalinas de Bosque Ráfaga están justo al sur. También puedes usar el Portal del Santuario para explorar el mapa.',
  },
  {
    id: 'npc_bragi',
    name: 'Bardo Bragi',
    title: '[Vigilante del Río]',
    modelUrl: '/shaiya/npc_NPC_Bragi.bin',
    x: -210,
    z: 412,
    facing: 0.4,
    scale: 1.0,
    role: 'quest',
    greeting:
      'Desde la orilla se oyen los espíritus del agua. ¿Has contemplado ya la gran Cascada Oriental?',
  },
  {
    id: 'npc_cail',
    name: 'Capitán Cail',
    title: '[Guardián del Portal Sur]',
    modelUrl: '/shaiya/npc_NPC_Cail_001.bin',
    x: -101,
    z: -246,
    facing: 0.8,
    scale: 1.0,
    role: 'quest',
    greeting:
      'Más allá de este portal acechan los Orcos Grimaxe y los guerreros Sealakel. Prepárate bien antes de avanzar.',
  },
  {
    id: 'npc_apulune_smith',
    name: 'Herrero Borin',
    title: '[Herrero · Lapis & Encantamiento]',
    modelUrl: '/shaiya/npc_NPC_Armsm_002.bin',
    x: -206,
    z: 500,
    facing: 0.9,
    scale: 1.0,
    role: 'blacksmith',
    npcType: 6,
    npcTypeId: 1,
    greeting:
      'Trae tu equipo, Lapis y Lapisia. Puedo reparar, enlazar, extraer gemas o encantar tu armamento.',
  },
  {
    id: 'npc_apulune_bank',
    name: 'Bodeguero Taren',
    title: '[Almacén · 120 Espacios]',
    modelUrl: '/shaiya/npc_MPC_hu_old1.bin',
    x: -214,
    z: 516,
    facing: 2.1,
    scale: 1.0,
    role: 'warehouse',
    npcType: 3,
    npcTypeId: 1,
    greeting:
      'Tu bóveda personal de 120 ranuras está segura aquí. Deposita y retira objetos cuando quieras.',
  },
  {
    id: 'npc_apulune_gk',
    name: 'Tellonia Druimos',
    title: '[GateKeeper · Mercado Negro]',
    modelUrl: '/shaiya/npc_NPC_Ashilry_001.bin',
    x: -186,
    z: 506,
    facing: 3.5,
    scale: 1.0,
    role: 'guide',
    npcType: 2,
    npcTypeId: 21,
    greeting:
      'Puedo enviarte al Mercado Negro (Casa de Subasta de Gremio · Mapa 42) o al Estadio Subterráneo (Mapa 40).',
  },
  {
    id: 'npc_erina_goddess_gk',
    name: 'Yoanna House',
    title: '[GateKeeper · Jardín de la Diosa]',
    modelUrl: '/shaiya/npc_NPC_Ashilry_001.bin',
    x: -194,
    z: 515,
    facing: 2.9,
    scale: 1.0,
    role: 'guide',
    npcType: 2,
    npcTypeId: 17,
    greeting:
      'La Diosa Etain aguarda. Puedo enviarte al Jardín de la Diosa (Mapa 59) al instante.',
  },
];

export const INITIAL_QUESTS: QuestEntry[] = [
  {
    id: 'q1',
    npcId: 'npc_ashilry',
    title: 'Amenaza en Bosque Ráfaga',
    zone: 'Alrededores de Apulune (Mapa 1)',
    giver: 'Comandante Ashilry',
    description:
      'Derrota a 4 Monos Ladrones o Zorros cerca de la salida oeste de Apulune y regresa con la Comandante Ashilry.',
    progress: 0,
    goal: 4,
    targetKeywords: ['monito', 'mono', 'zorro'],
    rewardExp: 14000,
    rewardGold: 4500,
    rewardText: '14,000 EXP · 4,500 Oro · Corona/Yelmo Nv.20',
    rewardItem: {
      id: 'q1_reward_helm',
      name: 'Yelmo de Guardia Nv.20',
      kind: 'helmet',
      helmetEnabled: true,
      spriteSheet: '16',
      spriteCell: 6,
      description: 'Recompensa de Ashilry · Toca en Inventario para equipar/quitar casco.',
      accent: '#eab308',
      defBonus: 6,
    },
    status: 'active',
    completed: false,
  },
  {
    id: 'q2',
    npcId: 'npc_keira',
    title: 'Bestias del Camino',
    zone: 'Senderos del Bosque (Mapa 1)',
    giver: 'Maestra Keira',
    description:
      'Caza 4 Jabalíes, Antílopes Escabrosos o Lobos Colmillomochos para asegurar la ruta de los viajeros.',
    progress: 0,
    goal: 4,
    targetKeywords: ['jabal', 'lobo', 'antilope'],
    rewardExp: 24000,
    rewardGold: 8000,
    rewardText: '24,000 EXP · 8,000 Oro · Pociones x15',
    status: 'available',
    completed: false,
  },
  {
    id: 'q3',
    npcId: 'npc_eldon',
    title: 'Las Aguas de Etain',
    zone: 'Río de Bosque Ráfaga',
    giver: 'Sabio Eldon',
    description:
      'Acércate al río al sur de Apulune (-216, 396) y sumérgete en sus aguas cristalinas.',
    progress: 0,
    goal: 1,
    visitCoord: { x: -216, z: 396, radius: 24, label: 'Río de Etain' },
    rewardExp: 16000,
    rewardGold: 5500,
    rewardText: '16,000 EXP · 5,500 Oro',
    status: 'available',
    completed: false,
  },
  {
    id: 'q4',
    npcId: 'npc_bragi',
    title: 'La Cascada Sagrada',
    zone: 'Cascada Oriental (Mapa 1)',
    giver: 'Bardo Bragi',
    description:
      'Viaja hasta la Cascada Oriental (108, 774) usando los senderos o el Portal de Bosque Ráfaga.',
    progress: 0,
    goal: 1,
    visitCoord: { x: 108, z: 774, radius: 34, label: 'Cascada Oriental' },
    rewardExp: 28000,
    rewardGold: 10000,
    rewardText: '28,000 EXP · 10,000 Oro',
    status: 'available',
    completed: false,
  },
  {
    id: 'q5',
    npcId: 'npc_cail',
    title: 'Patrulla de Orcos y Sealakel',
    zone: 'Camino del Castillo / Sur',
    giver: 'Capitán Cail',
    description:
      'Derrota 4 enemigos fuertes (Osos, Orcos Grimaxe, Sealakel o Zombis) en las zonas sur y este.',
    progress: 0,
    goal: 4,
    targetKeywords: ['oso', 'orco', 'sealakel', 'zombi', 'lupers'],
    rewardExp: 45000,
    rewardGold: 15000,
    rewardText: '45,000 EXP · 15,000 Oro',
    status: 'available',
    completed: false,
  },
];

export const SHOP_CATALOG: ShopCatalogItem[] = [
  {
    id: 'shop_hp_pot',
    name: 'Poción de Salud Superior (x10)',
    price: 1200,
    kind: 'potion_hp',
    qty: 10,
    spriteSheet: 'icon_somo',
    spriteCell: 29,
    description: 'Recupera +140 HP al instante (Acceso rápido Z).',
    accent: '#e04848',
  },
  {
    id: 'shop_mp_pot',
    name: 'Poción de Maná Arcano (x10)',
    price: 1200,
    kind: 'potion_mp',
    qty: 10,
    spriteSheet: 'icon_somo',
    spriteCell: 35,
    description: 'Recupera +160 MP y +60 SP (Acceso rápido X).',
    accent: '#3b82f6',
  },
  {
    id: 'shop_wpn_01',
    name: 'Espada Bastión (1M)',
    price: 4500,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_01_01111_01111.bin',
    weaponClass: '01',
    spriteSheet: '01',
    spriteCell: 1,
    atkBonus: 22,
    description: 'Espada de una mano (Clase 01). Ideal junto con escudo.',
    accent: '#f59e0b',
  },
  {
    id: 'shop_shd_19',
    name: 'Escudo Real de Apulune',
    price: 4200,
    kind: 'shield',
    shieldUrl: '/shaiya/item_19_19001_19001.bin',
    spriteSheet: '19',
    spriteCell: 0,
    defBonus: 16,
    description: 'Escudo de mano izquierda (Clase 19).',
    accent: '#38bdf8',
  },
  {
    id: 'shop_wpn_02',
    name: 'Mandoble de Luz (2M)',
    price: 5800,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_02_02001_02001.bin',
    weaponClass: '02',
    spriteSheet: '02',
    spriteCell: 0,
    atkBonus: 34,
    description: 'Espada pesada a dos manos (Clase 02).',
    accent: '#ef4444',
  },
  {
    id: 'shop_wpn_05',
    name: 'Hachas / Filo Ligero (05)',
    price: 5200,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_05_01101_01101.bin',
    weaponClass: '05',
    spriteSheet: '05',
    spriteCell: 0,
    atkBonus: 26,
    description: 'Arma ágil de combate cercano (Clase 05).',
    accent: '#fb923c',
  },
  {
    id: 'shop_wpn_06',
    name: 'Lanza de Guerra (06)',
    price: 5400,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_06_06001_06001.bin',
    weaponClass: '06',
    spriteSheet: '06',
    spriteCell: 0,
    atkBonus: 30,
    description: 'Lanza larga de gran alcance (Clase 06).',
    accent: '#facc15',
  },
  {
    id: 'shop_wpn_07',
    name: 'Mazo Sagrado (07)',
    price: 4800,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_07_07001_07001.bin',
    weaponClass: '07',
    spriteSheet: '07',
    spriteCell: 0,
    atkBonus: 24,
    description: 'Martillo de guerra (Clase 07).',
    accent: '#a78bfa',
  },
  {
    id: 'shop_wpn_09',
    name: 'Daga Sombra (09)',
    price: 4600,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_09_09001_09001.bin',
    weaponClass: '09',
    spriteSheet: '09',
    spriteCell: 0,
    atkBonus: 25,
    description: 'Daga rápida de cazador/asesino (Clase 09).',
    accent: '#34d399',
  },
  {
    id: 'shop_wpn_12a',
    name: 'Báculo de Etain (12)',
    price: 5200,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_12_12001_12001.bin',
    weaponClass: '12',
    spriteSheet: '12',
    spriteCell: 0,
    atkBonus: 30,
    description: 'Báculo arcano de mago y oráculo (Clase 12).',
    accent: '#c084fc',
  },
  {
    id: 'shop_wpn_12b',
    name: 'Báculo Sagrado H003 (12)',
    price: 6200,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_12_st_h003_st_h003.bin',
    weaponClass: '12',
    spriteSheet: '12',
    spriteCell: 7,
    atkBonus: 36,
    description: 'Báculo ceremonial dorado de sacerdote y pagano (Clase 12).',
    accent: '#fde047',
  },
  {
    id: 'shop_wpn_13',
    name: 'Arco Compuesto (13)',
    price: 5500,
    kind: 'weapon',
    weaponUrl: '/shaiya/item_13_13001_13001.bin',
    weaponClass: '13',
    spriteSheet: '13',
    spriteCell: 0,
    atkBonus: 31,
    description: 'Arco largo de cazador (Clase 13).',
    accent: '#4ade80',
  },
  {
    id: 'shop_arm_20',
    name: 'Armadura de Élite Nv.20',
    price: 6500,
    kind: 'armor',
    armorTier: '20',
    spriteSheet: '17',
    spriteCell: 3,
    defBonus: 18,
    description: 'Conjunto completo Nv.20 adaptado automáticamente a tu clase.',
    accent: '#cbd5e1',
  },
  {
    id: 'shop_arm_10',
    name: 'Armadura Veterana Nv.10',
    price: 3000,
    kind: 'armor',
    armorTier: '10',
    spriteSheet: '17',
    spriteCell: 1,
    defBonus: 10,
    description: 'Conjunto intermedio Nv.10 adaptado a tu clase.',
    accent: '#94a3b8',
  },
  {
    id: 'shop_helm_20',
    name: 'Casco / Corona Nv.20',
    price: 2800,
    kind: 'helmet',
    helmetEnabled: true,
    spriteSheet: '16',
    spriteCell: 6,
    defBonus: 8,
    description: 'Casco o corona de nivel 20 para tu raza y clase.',
    accent: '#fbbf24',
  },
];

export const WORLD_PORTALS: PortalDef[] = [];

export const SHAIYA_MAPS: ShaiyaMapConfig[] = (() => {
  const byId = new Map<number, ShaiyaMapConfig>();
  for (const m of BASE_SHAIYA_MAPS) {
    byId.set(m.id, m);
  }
  for (const m of EXTRA_SHAIYA_MAPS) {
    if (!byId.has(m.id)) {
      byId.set(m.id, m);
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
})();

export const SHAIYA_MAPS_BY_ID: Record<number, ShaiyaMapConfig> = Object.fromEntries(
  SHAIYA_MAPS.map((m) => [m.id, m])
);

export type { ShaiyaMapConfig };

const BLACKSMITH_ID_SET = new Set<number>(BLACKSMITH_TYPE_IDS);
const WAREHOUSE_ID_SET = new Set<number>(WAREHOUSE_TYPE_IDS);

function enrichNpc(n: NpcDef): NpcDef {
  if (/vormica ern|formica ern/i.test(n.name)) {
    return {
      ...n,
      name: 'Formica Ern',
      role: 'guide',
      title: '[GateKeeper · Jardín de la Diosa]',
      npcType: 2,
      npcTypeId: 13,
      greeting: '¿Quieres viajar al Jardín de la Diosa (Mapa 61) o a Gliter? Puedo enviarte ahora.',
    };
  }
  if (/yoanna house/i.test(n.name)) {
    return {
      ...n,
      role: 'guide',
      title: '[GateKeeper · Jardín de la Diosa]',
      npcType: 2,
      npcTypeId: 17,
    };
  }
  if (n.role === 'blacksmith' || n.role === 'warehouse') return n;
  if (n.npcType === 6 || (n.npcTypeId !== undefined && BLACKSMITH_ID_SET.has(n.npcTypeId) && /herrero|smith|forge/i.test(n.name + n.title))) {
    return { ...n, role: 'blacksmith' };
  }
  if (n.npcType === 3 || (n.npcTypeId !== undefined && WAREHOUSE_ID_SET.has(n.npcTypeId) && /almac|bodeg|ware|bank/i.test(n.name + n.title))) {
    return { ...n, role: 'warehouse' };
  }
  if (/herrero|blacksmith|forja/i.test(n.title) || /herrero|blacksmith/i.test(n.name)) {
    return { ...n, role: 'blacksmith' };
  }
  if (/almac[eé]n|bodeguero|warehouse|b[oó]veda/i.test(n.title) || /almac[eé]n|bodeguero|warehouse/i.test(n.name)) {
    return { ...n, role: 'warehouse' };
  }
  return n;
}

export function getMapConfig(mapId: number): ShaiyaMapConfig {
  return SHAIYA_MAPS_BY_ID[mapId] ?? SHAIYA_MAPS_BY_ID[1];
}

export const FREE_PVP_ARENA_MAPS = new Set<number>([25, 39, 40, 50, 60]);

export function isFreePvpArenaMap(mapId: number): boolean {
  return FREE_PVP_ARENA_MAPS.has(mapId);
}

/**
 * Converts Shaiya server field coordinates [0 .. 2*hHalf] into centered Three.js canvas coordinates [-hHalf .. +hHalf].
 * Dungeons use centered coordinates directly.
 */
export function serverCoordsToCentered(
  mapId: number,
  rawX: number,
  rawZ: number
): { x: number; z: number } {
  const cfg = getMapConfig(mapId);
  if (cfg.kind !== 'field') {
    return { x: rawX, z: rawZ };
  }
  const h = cfg.hHalf || 1024;
  return {
    x: Math.max(-h + 8, Math.min(h - 8, rawX - h)),
    z: Math.max(-h + 8, Math.min(h - 8, rawZ - h)),
  };
}

/**
 * Converts centered Three.js canvas coordinates [-hHalf .. +hHalf] back to Shaiya ps_game server coordinates.
 */
export function centeredCoordsToServer(
  mapId: number,
  centeredX: number,
  centeredZ: number
): { x: number; z: number } {
  const cfg = getMapConfig(mapId);
  if (cfg.kind !== 'field') {
    return { x: centeredX, z: centeredZ };
  }
  const h = cfg.hHalf || 1024;
  return {
    x: centeredX + h,
    z: centeredZ + h,
  };
}

export function getNpcsForMap(mapId: number): NpcDef[] {
  const baseList = (mapId === 1 ? WORLD_NPCS : SHAIYA_MAPS_BY_ID[mapId]?.npcs ?? []).map(enrichNpc);
  const cfg = SHAIYA_MAPS_BY_ID[mapId];
  if (!cfg || mapId === 1) return baseList;

  // Ensure major capitals / markets expose Blacksmith, Warehouse & GateKeeper NPCs (Apulune 35, Iris 36, Mercado Negro 42, Gliter 2)
  const out = [...baseList];
  const cx = cfg.spawnX;
  const cz = cfg.spawnZ;
  const hasRole = (r: NpcDef['role']) => out.some((n) => n.role === r);
  const hasGk = out.some(
    (n) =>
      n.role === 'guide' &&
      ((n.npcTypeId !== undefined && Boolean(GATEKEEPERS_BY_ID[n.npcTypeId])) ||
        Boolean(GATEKEEPERS_BY_NAME[n.name.trim().toLowerCase()]))
  );

  if (mapId === 35 && !out.some((n) => n.npcTypeId === 17)) {
    out.push({
      id: 'm35_yoanna_gk',
      name: 'Yoanna House',
      title: '[GateKeeper · Jardín de la Diosa]',
      modelUrl: '/shaiya/npc_NPC_Ashilry_001.bin',
      x: cx + 10,
      z: cz - 4,
      facing: 2.3,
      scale: 1.0,
      role: 'guide',
      npcType: 2,
      npcTypeId: 17,
      greeting: 'Puedo enviarte al Jardín de la Diosa (Mapa 59) cuando lo desees.',
    });
  }
  if (mapId === 2 && !out.some((n) => n.npcTypeId === 13)) {
    out.push({
      id: 'm2_formica_gk',
      name: 'Formica Ern',
      title: '[GateKeeper · Jardín de la Diosa]',
      modelUrl: '/shaiya/npc_MPC_hu_old1.bin',
      x: cx + 9,
      z: cz - 5,
      facing: 2.6,
      scale: 1.0,
      role: 'guide',
      npcType: 2,
      npcTypeId: 13,
      greeting: 'Puedo enviarte al Jardín de la Diosa (Mapa 61) cuando lo desees.',
    });
  }

  if ([2, 19, 20, 28, 29, 35, 36, 42, 68, 69].includes(mapId)) {
    if (!hasRole('blacksmith')) {
      out.push({
        id: `m${mapId}_smith`,
        name: 'Herrero de Ciudadela',
        title: '[Herrero · Lapis & Encantamiento]',
        modelUrl: '/shaiya/npc_NPC_Armsm_002.bin',
        x: cx - 7,
        z: cz - 5,
        facing: 0.7,
        scale: 1.0,
        role: 'blacksmith',
        npcType: 6,
        npcTypeId: 1,
        greeting: 'Trae tu equipo, Lapis y Lapisia para reparar, enlazar o encantar.',
      });
    }
    if (!hasRole('warehouse')) {
      out.push({
        id: `m${mapId}_warehouse`,
        name: 'Bodeguero de Bóveda',
        title: '[Almacén · 120 Espacios]',
        modelUrl: '/shaiya/npc_MPC_hu_old1.bin',
        x: cx + 7,
        z: cz - 5,
        facing: 5.5,
        scale: 1.0,
        role: 'warehouse',
        npcType: 3,
        npcTypeId: 1,
        greeting: 'Guarda y retira objetos de tu almacén de 120 espacios.',
      });
    }
    if (!hasGk) {
      const isFury = cfg.faction === 'fury';
      const gkId = mapId === 36 || isFury ? (mapId === 36 ? 22 : 42) : 21;
      const gkName = gkId === 22 ? 'Apis Desitil' : gkId === 42 ? 'Lence merdoc' : 'Tellonia Druimos';
      out.push({
        id: `m${mapId}_gk`,
        name: gkName,
        title: '[GateKeeper · Viajes y Mercado Negro]',
        modelUrl: '/shaiya/npc_NPC_Ashilry_001.bin',
        x: cx + 5,
        z: cz + 6,
        facing: 3.1,
        scale: 1.0,
        role: 'guide',
        npcType: 2,
        npcTypeId: gkId,
        greeting: '¿Deseas viajar al Mercado Negro (Mapa 42) o regresar a la capital?',
      });
    }
  }
  return out;
}

export function getPortalsForMap(mapId: number): PortalDef[] {
  const base = [...(SHAIYA_MAPS_BY_ID[mapId]?.portals ?? [])];
  if (mapId === 1 && !base.some((p) => p.destMapId === 59)) {
    base.push({
      id: 'p_1_to_59_goddess',
      name: 'Portal al Jardín de la Diosa (Luz)',
      region: 'Jardín de la Diosa · Mapa 59',
      levelRange: '15 – 70',
      x: -182,
      z: 500,
      destMapId: 59,
      destX: 0,
      destZ: -32,
      description: 'Portal sagrado hacia el Jardín de la Diosa de la Alianza de la Luz.',
    });
  } else if (mapId === 35 && !base.some((p) => p.destMapId === 59)) {
    base.push({
      id: 'p_35_to_59_goddess',
      name: 'Portal al Jardín de la Diosa (Luz)',
      region: 'Jardín de la Diosa · Mapa 59',
      levelRange: '15 – 70',
      x: 96,
      z: -252,
      destMapId: 59,
      destX: 0,
      destZ: -32,
      description: 'Portal directo desde Apulune al Jardín de la Diosa (Mapa 59).',
    });
  } else if (mapId === 2 && !base.some((p) => p.destMapId === 61)) {
    base.push({
      id: 'p_2_to_61_goddess',
      name: 'Portal al Jardín de la Diosa (Furia)',
      region: 'Jardín de la Diosa · Mapa 61',
      levelRange: '15 – 70',
      x: 82,
      z: 24,
      destMapId: 61,
      destX: 0,
      destZ: -32,
      description: 'Portal sagrado hacia el Jardín de la Diosa de la Unión de la Furia.',
    });
  } else if (mapId === 36 && !base.some((p) => p.destMapId === 61)) {
    base.push({
      id: 'p_36_to_61_goddess',
      name: 'Portal al Jardín de la Diosa (Furia)',
      region: 'Jardín de la Diosa · Mapa 61',
      levelRange: '15 – 70',
      x: 42,
      z: -182,
      destMapId: 61,
      destX: 0,
      destZ: -32,
      description: 'Portal directo desde Iris al Jardín de la Diosa (Mapa 61).',
    });
  } else if (mapId === 42 && !base.some((p) => p.destMapId === 34)) {
    base.push({
      id: 'p_42_to_34_goddess',
      name: 'Portal a Jardín de la Diosa (Etain PvP)',
      region: 'Santuario Celestial · Mapa 34',
      levelRange: '55 – 70',
      x: -14,
      z: 18,
      destMapId: 34,
      destX: 0,
      destZ: -22.7,
      description: 'Portal neutral hacia Jardín de la Diosa (Etain · Mapa 34).',
    });
  }
  return base;
}


