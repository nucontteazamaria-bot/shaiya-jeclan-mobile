export interface MobDefEntry {
  mobId: number;
  modelName: string;
  level: number;
  displayName: string;
}

export interface MapSpawnPoint {
  uid: number;
  mobId: number;
  modelName: string;
  resolvedBinKey: MobModelKey;
  name: string;
  level: number;
  homeX: number;
  homeZ: number;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  facing: number;
  scale: number;
  tint: [number, number, number];
  groundOffset: number;
}

export type MobModelKey =
  | 'Mob_Ape_01'
  | 'Mob_Wolf_04'
  | 'Mob_Grudge_04'
  | 'Mob_Grudge_06'
  | 'Ctl_Cow_01'
  | 'Ctl_Dog_01'
  | 'pet_fairy'
  | 'pet_dragon'
  | 'pet_phoenix'
  | 'pet_m_1'
  | 'pet_m_2'
  | 'pet_m_5'
  | 'pet_m_7'
  | 'pet_m_8'
  | 'pet_m_9'
  | 'pet_m_10'
  | 'pet_m_11'
  | 'pet_m_13'
  | 'pet_m_14'
  | 'pet_m_15'
  | 'pet_m_16'
  | 'pet_m_20'
  | 'pet_m_21'
  | 'pet_m_22'
  | 'pet_m_24'
  | 'pet_m_25'
  | 'pet_m_27'
  | 'pet_m_47'
  | 'pet_m_48'
  | 'pet_m_52'
  | 'pet_m_54'
  | 'pet_m_65'
  | 'pet_m_67'
  | 'pet_m_68'
  | 'pet_m_69'
  | 'pet_m_75'
  | 'pet_m_77'
  | 'pet_m_78'
  | 'pet_m_84'
  | 'pet_m_85'
  | 'pet_m_87'
  | 'pet_m_88'
  | 'pet_m_90'
  | 'pet_m_98'
  | 'pet_m_102'
  | 'pet_m_108'
  | 'pet_m_114'
  | 'pet_m_115'
  | 'pet_m_118'
  | 'pet_m_121'
  | 'pet_m_122'
  | 'pet_m_123'
  | 'mount_panther'
  | 'mount_v_58'
  | 'mount_v_63'
  | 'mount_v_75';

export const MOB_MODEL_URLS: Record<MobModelKey, string> = {
  Mob_Ape_01: '/shaiya/mob_Mob_Ape_01.bin',
  Mob_Wolf_04: '/shaiya/mob_Mob_Wolf_04.bin',
  Mob_Grudge_04: '/shaiya/mob_Mob_Grudge_04.bin',
  Mob_Grudge_06: '/shaiya/mob_Mob_Grudge_06.bin',
  Ctl_Cow_01: '/shaiya/npc_Ctl_Cow_01.bin',
  Ctl_Dog_01: '/shaiya/npc_Ctl_Dog_01.bin',
  pet_fairy: '/shaiya/pet_fairy.bin',
  pet_dragon: '/shaiya/pet_dragon.bin',
  pet_phoenix: '/shaiya/pet_phoenix.bin',
  pet_m_1: '/shaiya/pet_m_1.bin',
  pet_m_2: '/shaiya/pet_m_2.bin',
  pet_m_5: '/shaiya/pet_m_5.bin',
  pet_m_7: '/shaiya/pet_m_7.bin',
  pet_m_8: '/shaiya/pet_m_8.bin',
  pet_m_9: '/shaiya/pet_m_9.bin',
  pet_m_10: '/shaiya/pet_m_10.bin',
  pet_m_11: '/shaiya/pet_m_11.bin',
  pet_m_13: '/shaiya/pet_m_13.bin',
  pet_m_14: '/shaiya/pet_m_14.bin',
  pet_m_15: '/shaiya/pet_m_15.bin',
  pet_m_16: '/shaiya/pet_m_16.bin',
  pet_m_20: '/shaiya/pet_m_20.bin',
  pet_m_21: '/shaiya/pet_m_21.bin',
  pet_m_22: '/shaiya/pet_m_22.bin',
  pet_m_24: '/shaiya/pet_m_24.bin',
  pet_m_25: '/shaiya/pet_m_25.bin',
  pet_m_27: '/shaiya/pet_m_27.bin',
  pet_m_47: '/shaiya/pet_m_47.bin',
  pet_m_48: '/shaiya/pet_m_48.bin',
  pet_m_52: '/shaiya/pet_m_52.bin',
  pet_m_54: '/shaiya/pet_m_54.bin',
  pet_m_65: '/shaiya/pet_m_65.bin',
  pet_m_67: '/shaiya/pet_m_67.bin',
  pet_m_68: '/shaiya/pet_m_68.bin',
  pet_m_69: '/shaiya/pet_m_69.bin',
  pet_m_75: '/shaiya/pet_m_75.bin',
  pet_m_77: '/shaiya/pet_m_77.bin',
  pet_m_78: '/shaiya/pet_m_78.bin',
  pet_m_84: '/shaiya/pet_m_84.bin',
  pet_m_85: '/shaiya/pet_m_85.bin',
  pet_m_87: '/shaiya/pet_m_87.bin',
  pet_m_88: '/shaiya/pet_m_88.bin',
  pet_m_90: '/shaiya/pet_m_90.bin',
  pet_m_98: '/shaiya/pet_m_98.bin',
  pet_m_102: '/shaiya/pet_m_102.bin',
  pet_m_108: '/shaiya/pet_m_108.bin',
  pet_m_114: '/shaiya/pet_m_114.bin',
  pet_m_115: '/shaiya/pet_m_115.bin',
  pet_m_118: '/shaiya/pet_m_118.bin',
  pet_m_121: '/shaiya/pet_m_121.bin',
  pet_m_122: '/shaiya/pet_m_122.bin',
  pet_m_123: '/shaiya/pet_m_123.bin',
  mount_panther: '/shaiya/mount_panther.bin',
  mount_v_58: '/shaiya/mount_v_58.bin',
  mount_v_63: '/shaiya/mount_v_63.bin',
  mount_v_75: '/shaiya/mount_v_75.bin',
};

// Raw maxY heights measured directly from CHR1 vertex bounds on disk
const RAW_MODEL_HEIGHTS: Record<MobModelKey, number> = {
  Mob_Ape_01: 2.13,
  Mob_Wolf_04: 1.13,
  Mob_Grudge_04: 3.10,
  Mob_Grudge_06: 3.10,
  Ctl_Cow_01: 3.50,
  Ctl_Dog_01: 0.49,
  pet_fairy: 2.12,
  pet_dragon: 2.73,
  pet_phoenix: 2.58,
  pet_m_1: 0.56,
  pet_m_2: 1.48,
  pet_m_5: 1.60,
  pet_m_7: 4.61,
  pet_m_8: 4.61,
  pet_m_9: 4.61,
  pet_m_10: 4.61,
  pet_m_11: 2.22,
  pet_m_13: 0.57,
  pet_m_14: 1.64,
  pet_m_15: 0.66,
  pet_m_16: 1.76,
  pet_m_20: 4.71,
  pet_m_21: 1.76,
  pet_m_22: 2.36,
  pet_m_24: 0.13,
  pet_m_25: 2.30,
  pet_m_27: 2.18,
  pet_m_47: 1.95,
  pet_m_48: 2.26,
  pet_m_52: 2.23,
  pet_m_54: 1.06,
  pet_m_65: 1.84,
  pet_m_67: 1.70,
  pet_m_68: 1.79,
  pet_m_69: 1.79,
  pet_m_75: 5.49,
  pet_m_77: 2.21,
  pet_m_78: 5.80,
  pet_m_84: 1.71,
  pet_m_85: 12.64,
  pet_m_87: 5.51,
  pet_m_88: 2.33,
  pet_m_90: 3.65,
  pet_m_98: 2.86,
  pet_m_102: 2.42,
  pet_m_108: 2.26,
  pet_m_114: 1.64,
  pet_m_115: 1.14,
  pet_m_118: 2.12,
  pet_m_121: 1.93,
  pet_m_122: 1.84,
  pet_m_123: 1.52,
  mount_panther: 1.39,
  mount_v_58: 4.80,
  mount_v_63: 1.94,
  mount_v_75: 1.80,
};

export function resolveRealMobModelKey(rawModel: string): MobModelKey {
  const m = rawModel.toLowerCase();

  // Domestic / town animals
  if (m.includes('cow') && !m.includes('newyear')) return 'Ctl_Cow_01';
  if (m.includes('newyearcow')) return 'pet_m_25';
  if (m.includes('dog') && !m.includes('maddog')) return 'Ctl_Dog_01';

  // High-level Ep5/Ep6/Ep8 M_A8B8_* & cryptic dungeon bosses
  if (m.startsWith('m_a8b8_')) {
    if (m.includes('_08') || m.includes('_23')) return 'pet_m_114'; // Megalosaurio
    if (m.includes('_07') || m.includes('_14') || m.includes('_18') || m.includes('_24')) return 'pet_m_16'; // Sirena / Bruja
    if (m.includes('_01') || m.includes('_02') || m.includes('_03') || m.includes('_22') || m.includes('_27') || m.includes('_28') || m.includes('_29')) {
      return m.includes('_02') || m.includes('_22') || m.includes('_29') ? 'pet_m_47' : 'pet_m_102'; // Risen Necro / Fighter
    }
    if (m.includes('_19') || m.includes('_21')) return 'pet_m_52'; // Espíritus / Fantasmas Timareu
    if (m.includes('_05') || m.includes('_04') || m.includes('_26')) return 'pet_m_25'; // Thailant Grancuerno / Triturador
    if (m.includes('_30') || m.includes('_31') || m.includes('_32')) return 'pet_m_87'; // Jefes / Magna
    if (m.includes('_11')) return 'pet_m_68'; // Diosa del infierno
    return 'pet_m_123'; // Tribu Timareu
  }
  if (m.startsWith('m_dr2dun') || m.includes('crypt')) {
    return m.includes('_02') ? 'pet_m_20' : 'pet_m_102';
  }
  if (m.startsWith('m_dab7')) {
    if (m.includes('_04') || m.includes('_05')) return 'pet_m_87'; // Reina Kaizerin / Vanus
    if (m.includes('_03')) return 'mount_v_63'; // Hormigas Servus
    if (m.includes('_09') || m.includes('_10')) return 'pet_m_20';
    return 'pet_m_123';
  }

  // Bosses & Elemental Angels
  if (m.includes('astaroth') || m.includes('rashiel') || m.includes('sphinx')) return 'pet_m_85';
  if (m.includes('apis_queen') || m.includes('queen')) return 'pet_m_87';
  if (m.includes('matem')) return 'pet_m_84';
  if (m.includes('matew')) return 'pet_m_87';
  if (m.includes('ereal') || m.includes('erial')) return 'pet_m_84';
  if (m.includes('phoenx') || m.includes('phoenix')) return 'pet_phoenix';

  // Dragons, Wyverns, Basilisks, Hydras, Vipers, Salamanders
  if (m.includes('wyvern') || m.includes('wywern') || m.includes('firedragon') || m.includes('dragoner') || m.includes('ifrit')) {
    return 'pet_dragon';
  }
  if (m.includes('baslk') || m.includes('hydra') || m.includes('viper') || m.includes('salamd')) {
    return 'pet_m_90';
  }
  if (m.includes('veloc')) return m.includes('02') ? 'pet_m_114' : 'pet_m_5';
  if (m.includes('hatch')) return 'pet_dragon';
  if (m.includes('croc') || m.includes('cro1') || m.includes('cro2') || m.includes('cro3')) return 'pet_m_5';

  // Undead, Skeletons, Zombies, Ghosts, Grudges
  if (m.includes('undead3')) return 'mount_v_58'; // Dragón esquelético / Caballero oscuro
  if (m.includes('undead5') || m.includes('ghost') || m.includes('mare') || m.includes('nig_')) return 'pet_m_52';
  if (m.includes('undead')) return 'pet_m_102';
  if (m.includes('zomb') || m.includes('homun') || m.includes('leak')) return 'pet_m_27';
  if (m.includes('potal_guard') || m.includes('grudge_08')) return 'pet_m_108';
  if (m.includes('grudge_06')) return 'Mob_Grudge_06';
  if (m.includes('grudge')) return 'Mob_Grudge_04';

  // Golems & Elemental Stones
  if (m.includes('golem') || m.includes('loka') || m.includes('gstone') || m.includes('sepulcher')) {
    if (m.includes('golem2') || m.includes('golem9') || m.includes('earth') || m.includes('wind')) return 'pet_m_8';
    if (m.includes('golem10') || m.includes('water') || m.includes('loka')) return 'pet_m_9';
    if (m.includes('golem11') || m.includes('irongolem') || m.includes('sepulcher') || m.includes('_l_')) return 'pet_m_10';
    return 'pet_m_7';
  }

  // Fairies, Pixies, Sylphs, Undines, Forest Plants
  if (m.includes('pexie') || m.includes('pixie') || m.includes('sylph') || m.includes('undine') || m.includes('naiad') || m.includes('arcane')) {
    return 'pet_fairy';
  }
  if (m.includes('shaiyawood') || m.includes('nepen') || m.includes('pret_')) return 'pet_m_115';

  // Succubus, Witches, Harpies, Gargoyles, Beholders
  if (m.includes('witch')) return 'pet_m_21';
  if (m.includes('succubus_09') || m.includes('succubus_10') || m.includes('succubus_11') || m.includes('asmo')) return 'pet_m_77';
  if (m.includes('succubus')) return 'pet_m_47';
  if (m.includes('demonic')) return 'pet_m_48';
  if (m.includes('harpy')) return 'pet_m_1';
  if (m.includes('gargyle') || m.includes('beholder')) return 'pet_m_88';

  // Scorpions, Spiders, Arachnids, Insects, Bees, Turtles
  if (m.includes('scorp') || m.includes('scorb') || m.includes('scor_') || m.includes('spdr') || m.includes('arachne')) {
    return 'pet_m_13';
  }
  if (m.includes('inst') || m.includes('watm') || m.includes('apis') || m.includes('tatoram')) {
    return 'mount_v_63';
  }

  // Canines, Foxes, Hellhounds
  if (m.includes('helltooth') || m.includes('destroyer')) {
    return m.includes('helltooth1') ? 'mount_v_75' : 'pet_m_98';
  }
  if (m.includes('fox')) return 'pet_m_2';
  if (m.includes('wolf_08') || m.includes('wolf_09') || m.includes('wolf_10') || m.includes('wolf_11') || m.includes('demr')) {
    return 'pet_m_54';
  }
  if (m.includes('wolf') || m.includes('elk')) return 'Mob_Wolf_04';

  // Cats, Lions, Panthers, Tigers
  if (m.includes('leopard') || m.includes('jagu_01') || m.includes('jagu_03') || m.includes('jagu_04') || m.includes('jagu_06') || m.includes('jagu_07')) {
    return 'mount_panther';
  }
  if (m.includes('jagu')) return 'pet_m_78';
  if (m.includes('rend') || m.includes('cnmon')) return 'pet_m_11';

  // Bears, Boars, Bulls, Toads, Birds, Mice
  if (m.includes('bear')) return 'pet_m_75';
  if (m.includes('boar')) return m.includes('04') || m.includes('05') || m.includes('06') || m.includes('07') ? 'pet_m_118' : 'pet_m_65';
  if (m.includes('bull') || m.includes('forima')) return 'pet_m_25';
  if (m.includes('toad')) return 'pet_m_15';
  if (m.includes('chick')) return 'pet_m_14';
  if (m.includes('mouse')) return 'pet_m_24';

  // Trolls, Orcs, Dwarves, Gnomes, Goblins, Kobolds, Apes
  if (m.includes('trol') || m.includes('orc') || m.includes('dwarf') || m.includes('gnome')) return 'pet_m_20';
  if (m.includes('ape') || m.includes('kobolt') || m.includes('gbln') || m.includes('pilate')) return 'Mob_Ape_01';

  // Humanoid Raiders, Pirates, Guards, Elves, Vail
  if (m.includes('guard') || m.includes('general') || m.includes('armsm') || m.includes('pirate') || m.includes('humf') || m.includes('humm')) {
    return 'pet_m_22';
  }
  if (m.includes('thiefh') || m.includes('thief_h') || m.includes('huw')) return 'pet_m_121';
  if (m.includes('vimm') || m.includes('viwm') || m.includes('dewf') || m.includes('dewr') || m.includes('demf')) return 'pet_m_122';
  if (m.includes('thiefe') || m.includes('thief_e') || m.includes('elm') || m.includes('elw') || m.includes('vimr') || m.includes('viwr')) {
    return 'pet_m_123';
  }
  if (m.includes('treasurebox')) return 'pet_m_24';

  return 'Mob_Grudge_04';
}

function getMobVisualSpec(
  rawModel: string,
  displayName: string,
  level: number,
  resolvedKey: MobModelKey
): { scale: number; tint: [number, number, number]; groundOffset: number } {
  const m = rawModel.toLowerCase();
  const n = displayName.toLowerCase();
  const rawH = RAW_MODEL_HEIGHTS[resolvedKey] || 2.0;

  // Target in-world height in meters -> divide by raw CHR1 maxY
  let targetH = 1.85;
  let tint: [number, number, number] = [1, 1, 1];
  let groundOffset = 0;

  switch (resolvedKey) {
    case 'Ctl_Cow_01':
      targetH = 1.44;
      break;
    case 'Ctl_Dog_01':
      targetH = 0.86;
      break;
    case 'Mob_Ape_01':
      targetH = n.includes('monito') || level <= 1 ? 1.06 : level <= 5 ? 1.38 : level >= 55 ? 2.15 : 1.75;
      if (m.includes('gbln')) tint = [0.76, 1.08, 0.72]; // duendes verdosos
      else if (m.includes('kobolt')) tint = [0.88, 0.92, 1.15]; // kobolds azulados
      else if (m.includes('pilate')) tint = [1.14, 0.82, 0.78]; // enanos/piratas rojizos
      break;
    case 'Mob_Wolf_04':
      targetH = m.includes('elk') || n.includes('antilope') ? 1.38 : level >= 35 ? 1.22 : 0.96;
      if (m.includes('elk') || n.includes('antilope')) tint = [1.22, 0.96, 0.72];
      break;
    case 'pet_m_54':
      targetH = level >= 45 ? 1.48 : 1.24;
      if (m.includes('demr')) tint = [1.25, 0.75, 0.75];
      break;
    case 'pet_m_2':
      targetH = 0.88;
      break;
    case 'mount_v_75':
      targetH = 1.55;
      break;
    case 'pet_m_98':
      targetH = level >= 60 ? 2.35 : 1.9;
      break;
    case 'pet_m_65':
    case 'pet_m_118':
      targetH = level >= 25 ? 1.25 : 0.95;
      break;
    case 'pet_m_75':
      targetH = level >= 40 ? 2.35 : 1.85;
      break;
    case 'pet_m_25':
      targetH = m.includes('forima') || level >= 60 ? 2.55 : 1.9;
      if (m.includes('forima')) tint = [1.15, 0.82, 0.76];
      break;
    case 'pet_m_11':
      targetH = 1.65;
      if (m.includes('rend')) tint = [0.78, 0.95, 0.72];
      break;
    case 'mount_panther':
      targetH = m.includes('leopard') ? 1.22 : 1.35;
      if (m.includes('jagu')) tint = [1.12, 0.92, 0.76];
      break;
    case 'pet_m_78':
      targetH = 1.85;
      break;
    case 'pet_m_15':
      targetH = level >= 30 ? 1.15 : 0.85;
      break;
    case 'pet_m_14':
      targetH = 0.82;
      break;
    case 'pet_m_24':
      targetH = 0.55;
      break;
    case 'pet_m_13':
      if (m.includes('spdr') || m.includes('arachne') || n.includes('ara')) {
        targetH = level >= 40 ? 1.45 : 1.05;
        tint = m.includes('arachne') ? [0.72, 0.65, 1.18] : [0.65, 0.68, 0.75];
      } else {
        targetH = level >= 45 ? 1.38 : 1.05;
        if (m.includes('water')) tint = [0.55, 0.95, 1.3];
        else if (m.includes('air')) tint = [0.95, 1.15, 1.25];
        else if (m.includes('earth')) tint = [0.95, 0.92, 0.65];
      }
      break;
    case 'mount_v_63':
      targetH = m.includes('tatoram') ? 1.75 : level >= 40 ? 1.45 : 1.12;
      if (m.includes('apis')) tint = [1.22, 1.04, 0.55];
      else if (m.includes('watm')) tint = [0.65, 1.05, 1.22];
      else if (m.includes('inst')) tint = [0.85, 1.12, 0.68];
      break;
    case 'pet_m_5':
    case 'pet_m_114':
      targetH = m.includes('croc') ? 1.25 : 1.85;
      if (m.includes('croc')) tint = [0.72, 1.08, 0.72];
      break;
    case 'pet_fairy':
      targetH = 1.65;
      groundOffset = 0.35;
      if (m.includes('undine') || m.includes('naiad')) tint = [0.62, 1.02, 1.32];
      else if (m.includes('sylph') || m.includes('arcane')) tint = [0.72, 1.22, 0.78];
      else if (m.includes('pexie_04') || m.includes('pexie_07')) tint = [1.18, 0.82, 1.18];
      break;
    case 'pet_m_115':
      targetH = level >= 45 ? 1.65 : 1.25;
      if (m.includes('nepen')) tint = [0.88, 1.14, 0.74];
      break;
    case 'pet_m_1':
      targetH = 1.45;
      groundOffset = 0.45;
      break;
    case 'pet_m_88':
      targetH = 1.75;
      groundOffset = 0.28;
      if (m.includes('beholder')) tint = [0.92, 0.68, 1.22];
      break;
    case 'pet_dragon':
      targetH = level >= 55 ? 2.85 : 2.35;
      if (m.includes('firedragon') || m.includes('ifrit')) tint = [1.28, 0.72, 0.58];
      else if (m.includes('hatch')) targetH = 1.65;
      break;
    case 'pet_m_90':
      targetH = level >= 60 ? 2.75 : 2.25;
      groundOffset = -0.06;
      if (m.includes('viper')) tint = [1.18, 0.85, 0.72];
      else if (m.includes('hydra')) tint = [0.68, 1.12, 0.92];
      break;
    case 'pet_phoenix':
      targetH = 1.95;
      groundOffset = -0.45; // pet_phoenix minY=0.97 -> lower slightly so it hovers ~0.45m off floor
      break;
    case 'mount_v_58':
      targetH = 2.65;
      groundOffset = -0.24; // minY=0.48 -> touches ground cleanly
      break;
    case 'pet_m_7':
    case 'pet_m_8':
    case 'pet_m_9':
    case 'pet_m_10':
      targetH = level >= 60 ? 2.95 : 2.45;
      break;
    case 'pet_m_20':
      targetH = m.includes('dwarf') || m.includes('gnome') ? 1.45 : level >= 45 ? 2.45 : 2.05;
      if (m.includes('orc')) tint = [0.82, 1.06, 0.76];
      break;
    case 'pet_m_27':
      targetH = 1.85;
      if (m.includes('homun')) tint = [0.82, 0.94, 1.12];
      break;
    case 'pet_m_102':
      targetH = level >= 65 ? 2.15 : 1.9;
      break;
    case 'pet_m_52':
      targetH = 1.95;
      groundOffset = 0.12;
      if (m.includes('mare')) tint = [0.95, 0.72, 1.25];
      break;
    case 'pet_m_108':
    case 'Mob_Grudge_04':
    case 'Mob_Grudge_06':
      targetH = level >= 55 ? 2.55 : 2.2;
      break;
    case 'pet_m_16':
    case 'pet_m_21':
    case 'pet_m_47':
    case 'pet_m_48':
    case 'pet_m_67':
    case 'pet_m_77':
      targetH = 1.85;
      break;
    case 'pet_m_68':
    case 'pet_m_69':
    case 'pet_m_84':
      targetH = 2.15;
      break;
    case 'pet_m_87':
      targetH = 3.25;
      break;
    case 'pet_m_85':
      targetH = 3.75;
      break;
    case 'pet_m_22':
    case 'pet_m_121':
    case 'pet_m_122':
    case 'pet_m_123':
      targetH = 1.85;
      if (m.includes('pirate')) tint = [1.08, 0.88, 0.82];
      else if (m.includes('demf') || m.includes('vimm')) tint = [0.92, 0.82, 1.15];
      break;
  }

  return {
    scale: Math.max(0.22, Math.min(4.2, targetH / rawH)),
    tint,
    groundOffset,
  };
}

export function getRealMobScale(
  rawModel: string,
  displayName: string,
  level: number,
  resolvedKey: MobModelKey
): number {
  return getMobVisualSpec(rawModel, displayName, level, resolvedKey).scale;
}

export interface MapSpawnsIndex {
  spawns: MapSpawnPoint[];
  queryNear: (x: number, z: number, radius: number, limit?: number) => MapSpawnPoint[];
}

// Cities, trade hubs, guild rooms & PvP arenas where mob_spawns_X.txt is intentionally empty
const SAFE_NO_MOB_MAPS = new Set([35, 36, 39, 40, 41, 42, 51, 52, 53, 54, 60, 108, 203]);

const CURATED_BIOME_POOLS: Record<number, MobDefEntry[]> = {
  // Jardín de la Diosa (Etain / Luz / Furia) - Bosque sagrado y guardianes celestiales
  34: [
    { mobId: 9001, modelName: 'Mob_Pexie_04', level: 48, displayName: 'Pixie del Jardín' },
    { mobId: 9002, modelName: 'Mob_Sylph', level: 52, displayName: 'Sílfide Sagrada' },
    { mobId: 9003, modelName: 'Mob_Undine', level: 54, displayName: 'Ondina del Manantial' },
    { mobId: 9004, modelName: 'Mob_Shaiyawood_01', level: 56, displayName: 'Espíritu del Bosque' },
    { mobId: 9005, modelName: 'Mob_matem_01', level: 60, displayName: 'Serafín Guardián' },
    { mobId: 9006, modelName: 'Mob_Golem11', level: 64, displayName: 'Gólem Dorado de Etain' },
  ],
  59: [
    { mobId: 9011, modelName: 'Mob_Pexie_03', level: 45, displayName: 'Hada de la Luz' },
    { mobId: 9012, modelName: 'Mob_Sylph', level: 50, displayName: 'Custodia Sílfide' },
    { mobId: 9013, modelName: 'Mob_Shaiyawood_02', level: 53, displayName: 'Guardián de Savia' },
    { mobId: 9014, modelName: 'Mob_matem_01', level: 58, displayName: 'Mensajero de Etain' },
    { mobId: 9015, modelName: 'Mob_matew_01', level: 65, displayName: 'Guardiana Celestial' },
  ],
  61: [
    { mobId: 9021, modelName: 'Mob_Pexie_07', level: 45, displayName: 'Pixie Carmesí' },
    { mobId: 9022, modelName: 'Mob_Undine', level: 50, displayName: 'Ondina Abisal' },
    { mobId: 9023, modelName: 'Mob_Shaiyawood_03', level: 54, displayName: 'Espíritu Sombrío' },
    { mobId: 9024, modelName: 'Mob_Succubus_09', level: 59, displayName: 'Centinela de la Furia' },
    { mobId: 9025, modelName: 'Mob_matew_01', level: 65, displayName: 'Guardiana de la Diosa' },
  ],
  // Santuario de Jqwust (Crypt / High-level dungeon)
  73: [
    { mobId: 9031, modelName: 'Mob_Undead3_01', level: 70, displayName: 'Dragón Óseo de Jqwust' },
    { mobId: 9032, modelName: 'Mob_Undead7_01', level: 68, displayName: 'Espectro de la Cripta' },
    { mobId: 9033, modelName: 'Mob_Ghost', level: 69, displayName: 'Ánima del Santuario' },
    { mobId: 9034, modelName: 'Mob_astaroth_01', level: 75, displayName: 'Archiguardián Jqwust' },
  ],
  // Mansión Secreta
  90: [
    { mobId: 9041, modelName: 'Mob_Succubus_05', level: 58, displayName: 'Dama de la Mansión' },
    { mobId: 9042, modelName: 'Mob_Ghost_01', level: 56, displayName: 'Espectro Noble' },
    { mobId: 9043, modelName: 'Mob_Wolf_10', level: 55, displayName: 'Sabueso Fantasmal' },
    { mobId: 9044, modelName: 'Mob_Guard03', level: 60, displayName: 'Caballero Maldito' },
  ],
};

function isValidFallbackMob(d: MobDefEntry): boolean {
  if (d.level <= 0) return false;
  const m = d.modelName.toLowerCase();
  if (
    m.includes('cow') ||
    m.includes('dog') ||
    m.includes('gstone') ||
    m.includes('sepulcher') ||
    m.includes('treasurebox') ||
    m.startsWith('pet_') ||
    m.startsWith('chi') ||
    m.startsWith('tyro') ||
    m.startsWith('wing_') ||
    m.includes('ev_13') ||
    m.includes('vlmf')
  ) {
    return false;
  }
  return true;
}

export async function loadMapSpawns(hHalf: number, mapId = 1): Promise<MapSpawnsIndex> {
  const [tableRes, spawnsRes] = await Promise.all([
    fetch('/shaiya/mob_table.txt'),
    fetch(`/shaiya/mob_spawns_${mapId}.txt`).then((r) =>
      r.ok || mapId !== 1 ? r : fetch('/shaiya/mob_spawns.txt')
    ),
  ]);

  const mobDefs = new Map<number, MobDefEntry>();
  const tableType = tableRes.headers.get('content-type')?.toLowerCase() ?? '';
  if (tableRes.ok && !tableType.includes('text/html')) {
    const text = await tableRes.text();
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const parts = line.split('|');
      if (parts.length < 4) continue;
      const mobId = Number.parseInt(parts[0].trim(), 10);
      const level = Number.parseInt(parts[2].trim(), 10);
      if (!Number.isFinite(mobId)) continue;
      mobDefs.set(mobId, {
        mobId,
        modelName: parts[1].trim(),
        level: Number.isFinite(level) ? level : 1,
        displayName: parts[3].trim(),
      });
    }
  }

  const spawns: MapSpawnPoint[] = [];
  const spawnsType = spawnsRes.headers.get('content-type')?.toLowerCase() ?? '';
  if (spawnsRes.ok && !spawnsType.includes('text/html')) {
    const text = await spawnsRes.text();
    const lines = text.split(/\r?\n/);
    let uid = 1;
    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li].trim();
      if (!ln || ln.startsWith('#')) continue;
      const f = ln.split('|');
      if (f.length < 6) continue;
      const mobId = Number.parseInt(f[0], 10);
      const count = Math.min(4, Math.max(1, Number.parseInt(f[1], 10) || 1));
      const x1 = Number.parseFloat(f[2]) - hHalf;
      const z1 = Number.parseFloat(f[3]) - hHalf;
      const x2 = Number.parseFloat(f[4]) - hHalf;
      const z2 = Number.parseFloat(f[5]) - hHalf;
      if (!Number.isFinite(mobId) || !Number.isFinite(x1) || !Number.isFinite(z1)) continue;

      const def = mobDefs.get(mobId);
      const modelName = def?.modelName ?? 'Mob_Wolf_04';
      const name = def?.displayName ?? 'Bestia del Bosque';
      const level = def?.level ?? 2;
      const resolvedBinKey = resolveRealMobModelKey(modelName);
      const spec = getMobVisualSpec(modelName, name, level, resolvedBinKey);

      for (let k = 0; k < count; k++) {
        let sd = ((li * 2654435761 + k * 40503 + 12345) >>> 0);
        sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff;
        const u = sd / 2147483648;
        sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff;
        const v = sd / 2147483648;
        sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff;
        const w = sd / 2147483648;

        spawns.push({
          uid: uid++,
          mobId,
          modelName,
          resolvedBinKey,
          name,
          level,
          homeX: x1 + (x2 - x1) * u,
          homeZ: z1 + (z2 - z1) * v,
          x1,
          z1,
          x2,
          z2,
          facing: w * Math.PI * 2,
          scale: spec.scale,
          tint: spec.tint,
          groundOffset: spec.groundOffset,
        });
      }
    }
  }

  // Fallback deterministic spawns ONLY for combat maps without static spawn files
  if (spawns.length === 0 && !SAFE_NO_MOB_MAPS.has(mapId)) {
    const curated = CURATED_BIOME_POOLS[mapId];
    let fallbackPool: MobDefEntry[] = curated ?? [];
    if (fallbackPool.length === 0) {
      // Pick a distinct 6-species biome theme deterministic per mapId & level range
      const valid = Array.from(mobDefs.values()).filter(isValidFallbackMob);
      const targetMinLv = Math.max(5, Math.min(72, Math.round(mapId * 0.6)));
      const levelBand = valid.filter((d) => d.level >= targetMinLv - 10 && d.level <= targetMinLv + 18);
      const source = levelBand.length >= 12 ? levelBand : valid;
      const byBin = new Map<MobModelKey, MobDefEntry[]>();
      for (const d of source) {
        const k = resolveRealMobModelKey(d.modelName);
        if (!byBin.has(k)) byBin.set(k, []);
        byBin.get(k)!.push(d);
      }
      const distinctGroups = Array.from(byBin.values());
      if (distinctGroups.length > 0) {
        const picked: MobDefEntry[] = [];
        for (let g = 0; g < Math.min(6, distinctGroups.length); g++) {
          const gi = ((mapId * 7 + g * 5) >>> 0) % distinctGroups.length;
          const group = distinctGroups[gi];
          const di = ((mapId * 13 + g) >>> 0) % group.length;
          picked.push(group[di]);
        }
        fallbackPool = picked;
      } else {
        fallbackPool = [
          { mobId: 101, modelName: 'Mob_Wolf_04', level: 12, displayName: 'Lobo Salvaje' },
          { mobId: 102, modelName: 'Mob_Ape_01', level: 16, displayName: 'Guerrero Duende' },
          { mobId: 103, modelName: 'Mob_Pexie_04', level: 24, displayName: 'Hada Guardiana' },
          { mobId: 104, modelName: 'Mob_Golem10', level: 32, displayName: 'Gólem Elemental' },
        ];
      }
    }

    const isGarden = mapId === 34 || mapId === 59 || mapId === 61;
    const minDist = isGarden ? 20 : 26;
    const span = isGarden ? 38 : Math.max(48, Math.min(hHalf * 0.42, 220));
    const totalMobs = isGarden ? 18 : 26;
    for (let i = 0; i < totalMobs; i++) {
      let sd = (((mapId + 17) * 2654435761 + i * 747796405) >>> 0);
      sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff;
      const ang = (sd / 2147483648) * Math.PI * 2;
      sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff;
      const dist = minDist + (sd / 2147483648) * span;
      sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff;
      const pick = fallbackPool[sd % fallbackPool.length];
      sd = (Math.imul(sd, 1103515245) + 12345) & 0x7fffffff;
      const facing = (sd / 2147483648) * Math.PI * 2;

      const resolvedBinKey = resolveRealMobModelKey(pick.modelName);
      const level = Math.max(pick.level, Math.min(78, Math.max(5, Math.round(mapId * 0.65 + (i % 6)))));
      const spec = getMobVisualSpec(pick.modelName, pick.displayName, level, resolvedBinKey);
      const hx = Math.cos(ang) * dist;
      const hz = Math.sin(ang) * dist;
      spawns.push({
        uid: i + 1,
        mobId: pick.mobId,
        modelName: pick.modelName,
        resolvedBinKey,
        name: pick.displayName,
        level,
        homeX: hx,
        homeZ: hz,
        x1: hx - 10,
        z1: hz - 10,
        x2: hx + 10,
        z2: hz + 10,
        facing,
        scale: spec.scale,
        tint: spec.tint,
        groundOffset: spec.groundOffset,
      });
    }
  }

  return {
    spawns,
    queryNear: (x: number, z: number, radius: number, limit = 24) => {
      const r2 = radius * radius;
      const out: { d2: number; sp: MapSpawnPoint }[] = [];
      for (const sp of spawns) {
        const dx = sp.homeX - x;
        const dz = sp.homeZ - z;
        const d2 = dx * dx + dz * dz;
        if (d2 <= r2) {
          out.push({ d2, sp });
        }
      }
      out.sort((a, b) => a.d2 - b.d2);
      return out.slice(0, limit).map((o) => o.sp);
    },
  };
}
