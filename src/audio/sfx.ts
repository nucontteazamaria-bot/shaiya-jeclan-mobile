const AUDIO_SETTINGS_KEY = 'shaiya_audio_settings_v1';

interface StoredAudioSettings {
  musicVolume: number;
  ambientVolume: number;
  sfxVolume: number;
}

function loadAudioSettings(): StoredAudioSettings {
  if (typeof window === 'undefined') {
    return { musicVolume: 0.8, ambientVolume: 0.75, sfxVolume: 0.85 };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredAudioSettings>;
      return {
        musicVolume: typeof parsed.musicVolume === 'number' ? Math.max(0, Math.min(1, parsed.musicVolume)) : 0.8,
        ambientVolume: typeof parsed.ambientVolume === 'number' ? Math.max(0, Math.min(1, parsed.ambientVolume)) : 0.75,
        sfxVolume: typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : 0.85,
      };
    }
  } catch {
    // ignore storage errors
  }
  return { musicVolume: 0.8, ambientVolume: 0.75, sfxVolume: 0.85 };
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bufferCache = new Map<string, Promise<AudioBuffer | null>>();
  private bgmAudio: HTMLAudioElement | null = null;
  private ambWind: HTMLAudioElement | null = null;
  private ambBird: HTMLAudioElement | null = null;
  private ambWaterfall: HTMLAudioElement | null = null;
  private ambStream: HTMLAudioElement | null = null;
  private ambFire: HTMLAudioElement | null = null;
  private currentBgm = '';
  private _muted = false;
  private _musicVolume = 0.8;
  private _ambientVolume = 0.75;
  private _sfxVolume = 0.85;
  private worldStarted = false;
  private menuStarted = false;
  private worldKind: 'field' | 'dungeon' = 'field';

  private waterfallVol = 0;
  private streamVol = 0;
  private fireVol = 0;
  private birdTimer = 4;
  private frogTimer = 6;
  private lastSwimStrokeAt = 0;

  constructor() {
    const saved = loadAudioSettings();
    this._musicVolume = saved.musicVolume;
    this._ambientVolume = saved.ambientVolume;
    this._sfxVolume = saved.sfxVolume;
  }

  private persistAudioSettings() {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        AUDIO_SETTINGS_KEY,
        JSON.stringify({
          musicVolume: this._musicVolume,
          ambientVolume: this._ambientVolume,
          sfxVolume: this._sfxVolume,
        })
      );
    } catch {
      // ignore storage errors
    }
  }

  get muted(): boolean {
    return this._muted;
  }

  set muted(val: boolean) {
    this._muted = val;
    if (val) {
      this.bgmAudio?.pause();
      this.ambWind?.pause();
      this.ambBird?.pause();
      this.ambWaterfall?.pause();
      this.ambStream?.pause();
      this.ambFire?.pause();
    } else {
      this.applyMusicVolume();
      this.applyAmbientBaseVolumes();
      if (this.bgmAudio && (this.worldStarted || this.menuStarted) && this._musicVolume > 0.01) {
        this.bgmAudio.play().catch(() => {});
      }
      if (this.worldStarted && this.worldKind === 'field' && this._ambientVolume > 0.01) {
        this.ambWind?.play().catch(() => {});
        this.ambBird?.play().catch(() => {});
      }
    }
  }

  get musicVolume(): number {
    return this._musicVolume;
  }

  set musicVolume(val: number) {
    this._musicVolume = Math.max(0, Math.min(1, val));
    this.applyMusicVolume();
    if (!this._muted && this.bgmAudio && (this.worldStarted || this.menuStarted)) {
      if (this._musicVolume <= 0.01) {
        this.bgmAudio.pause();
      } else if (this.bgmAudio.paused) {
        this.bgmAudio.play().catch(() => {});
      }
    }
    this.persistAudioSettings();
  }

  get ambientVolume(): number {
    return this._ambientVolume;
  }

  set ambientVolume(val: number) {
    this._ambientVolume = Math.max(0, Math.min(1, val));
    this.applyAmbientBaseVolumes();
    if (!this._muted && this.worldStarted) {
      if (this._ambientVolume <= 0.01 || this.worldKind === 'dungeon') {
        this.ambWind?.pause();
        this.ambBird?.pause();
        if (this._ambientVolume <= 0.01) {
          this.ambWaterfall?.pause();
          this.ambStream?.pause();
          this.ambFire?.pause();
        }
      } else {
        this.ambWind?.play().catch(() => {});
        this.ambBird?.play().catch(() => {});
      }
    }
    this.persistAudioSettings();
  }

  get sfxVolume(): number {
    return this._sfxVolume;
  }

  set sfxVolume(val: number) {
    this._sfxVolume = Math.max(0, Math.min(1, val));
    this.persistAudioSettings();
  }

  private applyMusicVolume() {
    if (!this.bgmAudio) return;
    const base =
      this.currentBgm.startsWith('bgm_login') || this.currentBgm.startsWith('bgm_select')
        ? 0.44
        : 0.38;
    this.bgmAudio.volume = Math.max(0, Math.min(1, base * this._musicVolume));
  }

  private applyAmbientBaseVolumes() {
    if (this.ambWind) {
      this.ambWind.volume = Math.max(0, Math.min(1, 0.22 * this._ambientVolume));
    }
    if (this.ambBird) {
      this.ambBird.volume = Math.max(0, Math.min(1, 0.2 * this._ambientVolume));
    }
    if (this.ambWaterfall) {
      this.ambWaterfall.volume = Math.max(0, Math.min(1, this.waterfallVol * this._ambientVolume));
    }
    if (this.ambStream) {
      this.ambStream.volume = Math.max(0, Math.min(1, this.streamVol * this._ambientVolume));
    }
    if (this.ambFire) {
      this.ambFire.volume = Math.max(0, Math.min(1, this.fireVol * this._ambientVolume));
    }
  }

  private ensureCtx(): AudioContext | null {
    if (this._muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private loadOgg(path: string): Promise<AudioBuffer | null> {
    const existing = this.bufferCache.get(path);
    if (existing) return existing;
    const ctx = this.ensureCtx();
    if (!ctx) return Promise.resolve(null);

    const promise = fetch(path)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
      .catch(() => null);
    this.bufferCache.set(path, promise);
    return promise;
  }

  private playOgg(
    path: string,
    volume = 0.6,
    fallback?: () => void,
    channel: 'sfx' | 'ambient' = 'sfx'
  ) {
    const chanVol = channel === 'ambient' ? this._ambientVolume : this._sfxVolume;
    if (this._muted || chanVol <= 0.01) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;

    this.loadOgg(path).then((audioBuf) => {
      if (this._muted) return;
      const effectiveVol = Math.max(0, Math.min(1, volume * (channel === 'ambient' ? this._ambientVolume : this._sfxVolume)));
      if (effectiveVol <= 0.005) return;
      if (audioBuf) {
        try {
          const src = ctx.createBufferSource();
          const gain = ctx.createGain();
          src.buffer = audioBuf;
          gain.gain.value = effectiveVol;
          src.connect(gain);
          gain.connect(ctx.destination);
          src.start();
          return;
        } catch {
          // fallback below
        }
      }
      fallback?.();
    });
  }

  public startMenuMusic(track: 'bgm_login001' | 'bgm_select01') {
    this.menuStarted = true;
    this.worldStarted = false;
    this.ambWind?.pause();
    this.ambBird?.pause();
    this.ambWaterfall?.pause();
    this.ambStream?.pause();
    this.ambFire?.pause();
    this.ensureCtx();
    this.playMusic(track, true);
  }

  public setEnvironmentKind(kind: 'field' | 'dungeon') {
    this.worldKind = kind;
    if (kind === 'dungeon') {
      this.ambWind?.pause();
      this.ambBird?.pause();
    } else if (this.worldStarted && !this._muted && this._ambientVolume > 0.01) {
      this.ambWind?.play().catch(() => {});
      this.ambBird?.play().catch(() => {});
    }
  }

  public getTrackForMap(
    mapId: number,
    bgm?: string,
    faction?: string,
    x = 0,
    z = 0
  ): string {
    if (mapId === 59 || mapId === 61 || bgm === 'wedding') return 'bgm_wedding';
    if (mapId === 35) return 'bgm_town01';
    if (mapId === 36) return 'bgm_town08';
    if (mapId === 42) return 'bgm_town02';
    if (mapId === 34) return 'bgm_goddess01';
    if (mapId === 75) return 'bgm_pantanassa';
    if (mapId === 76) return 'bgm_Theodores';
    if (mapId === 82) return 'BGM_WorldCupEvent';
    if (mapId === 68) return 'Caelumchakra_1F';
    if (mapId === 69) return 'Caelumchakra_2F';

    if (mapId === 1) {
      const dCastle = Math.hypot(x - 481, z + 247);
      const dTown = Math.hypot(x + 205, z - 530);
      return dCastle < 120 || dTown < 65 ? 'bgm_town01' : 'bgm_forest01';
    }
    if (mapId === 2) {
      const dTown = Math.hypot(x - 64, z - 19);
      return dTown < 95 ? 'bgm_town03' : 'bgm_begin01';
    }
    if (bgm === 'city') {
      return faction === 'fury' ? 'BGM_deatheatertown' : 'bgm_town04';
    }
    if (bgm === 'pvp') {
      if (mapId === 18 || mapId === 102) return 'bgm_frt01';
      if (mapId === 30 || mapId === 103) return 'bgm_frt02';
      return 'bgm_battle02';
    }
    if (bgm === 'desert') return 'bgm_battle03';
    if (bgm === 'dungeon') {
      if (mapId % 3 === 0) return 'bgm_dung03';
      if (mapId % 2 === 0) return 'bgm_dung02';
      return 'bgm_dung01';
    }
    if (bgm === 'fury') return 'bgm_begin01';
    return 'bgm_forest01';
  }

  public startWorldAudio(
    mapId = 1,
    bgm?: string,
    faction?: string,
    x = 0,
    z = 0,
    kind: 'field' | 'dungeon' = 'field'
  ) {
    this.worldStarted = true;
    this.menuStarted = false;
    this.worldKind = kind;
    this.ensureCtx();
    if (this._muted || typeof Audio === 'undefined') return;

    if (!this.ambWind) {
      this.ambWind = new Audio('/shaiya/sound/amb/bg_wind0001.ogg');
      this.ambWind.loop = true;
    }
    if (!this.ambBird) {
      this.ambBird = new Audio('/shaiya/sound/amb/bg_bird0003.ogg');
      this.ambBird.loop = true;
    }
    this.applyAmbientBaseVolumes();
    if (kind === 'field' && this._ambientVolume > 0.01) {
      this.ambWind.play().catch(() => {});
      this.ambBird.play().catch(() => {});
    } else {
      this.ambWind.pause();
      this.ambBird.pause();
    }
    this.playMusic(this.getTrackForMap(mapId, bgm, faction, x, z), true);
  }

  public playMusic(track: string, forcePlay = false) {
    if (this.currentBgm === track && this.bgmAudio) {
      this.applyMusicVolume();
      if (forcePlay && !this._muted && this._musicVolume > 0.01 && this.bgmAudio.paused) {
        this.bgmAudio.play().catch(() => {});
      }
      return;
    }
    this.currentBgm = track;
    if (typeof Audio === 'undefined') return;

    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
    this.bgmAudio = new Audio(`/shaiya/sound/music/${track}.ogg`);
    this.bgmAudio.loop = true;
    this.applyMusicVolume();
    if (!this._muted && this._musicVolume > 0.01 && (this.worldStarted || this.menuStarted || forcePlay)) {
      this.bgmAudio.play().catch(() => {});
    }
  }

  public updateMusicZone(mapId: number, x: number, z: number, bgm?: string, faction?: string) {
    if (!this.worldStarted) return;
    if (mapId === 1) {
      const dCastle = Math.hypot(x - 481, z + 247);
      const dTown = Math.hypot(x + 205, z - 530);
      if (dCastle < 110 || dTown < 55) {
        this.playMusic('bgm_town01');
      } else if (dCastle > 155 && dTown > 80) {
        this.playMusic('bgm_forest01');
      }
      return;
    }
    if (mapId === 2) {
      const dTown = Math.hypot(x - 64, z - 19);
      if (dTown < 88) {
        this.playMusic('bgm_town03');
      } else if (dTown > 125) {
        this.playMusic('bgm_begin01');
      }
      return;
    }
    this.playMusic(this.getTrackForMap(mapId, bgm, faction, x, z));
  }

  private updateLoopElement(
    curAudio: HTMLAudioElement | null,
    srcPath: string,
    curVol: number,
    targetVol: number,
    dt: number
  ): { audio: HTMLAudioElement | null; vol: number } {
    if (typeof Audio === 'undefined') return { audio: curAudio, vol: 0 };
    const nextVol = curVol + (targetVol - curVol) * Math.min(1, 4 * dt);
    const scaled = nextVol * this._ambientVolume;
    if (scaled <= 0.015) {
      if (curAudio && !curAudio.paused) curAudio.pause();
      return { audio: curAudio, vol: nextVol };
    }
    let audio = curAudio;
    if (!audio) {
      audio = new Audio(srcPath);
      audio.loop = true;
    }
    audio.volume = Math.max(0, Math.min(1, scaled));
    if (!this._muted && audio.paused) {
      audio.play().catch(() => {});
    }
    return { audio, vol: nextVol };
  }

  /** Spatial water, waterfall, fire & ambient sound mixer matching AmbientMixer.java */
  public updateEnvironmentAudio(
    dt: number,
    info: { waterfallDist: number; streamDist: number; fireDist: number; swimming: boolean }
  ) {
    if (!this.worldStarted || this._muted) return;
    const clampedDt = Math.min(0.25, dt);

    const wfAtt = Math.max(0, 1 - info.waterfallDist / 70);
    const wfTarget = 0.72 * wfAtt * wfAtt;
    const wfRes = this.updateLoopElement(
      this.ambWaterfall,
      '/shaiya/sound/bg_wafall02.ogg',
      this.waterfallVol,
      wfTarget,
      clampedDt
    );
    this.ambWaterfall = wfRes.audio;
    this.waterfallVol = wfRes.vol;

    const stAtt = Math.max(0, 1 - info.streamDist / 42);
    let stTarget = 0.56 * stAtt * stAtt;
    if (info.swimming) stTarget = Math.max(stTarget, 0.42);
    const stRes = this.updateLoopElement(
      this.ambStream,
      '/shaiya/sound/bg_stream01.ogg',
      this.streamVol,
      stTarget,
      clampedDt
    );
    this.ambStream = stRes.audio;
    this.streamVol = stRes.vol;

    const fiAtt = Math.max(0, 1 - info.fireDist / 22);
    const fiTarget = 0.65 * fiAtt * fiAtt;
    const fiRes = this.updateLoopElement(
      this.ambFire,
      '/shaiya/sound/bg_fire0002.ogg',
      this.fireVol,
      fiTarget,
      clampedDt
    );
    this.ambFire = fiRes.audio;
    this.fireVol = fiRes.vol;

    if (this.worldKind === 'field') {
      this.birdTimer -= clampedDt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 7 + Math.random() * 11;
        const birds = ['bg_bird0001', 'bg_bird0002', 'bg_bird0004'];
        const pick = birds[Math.floor(Math.random() * birds.length)];
        this.playOgg(`/shaiya/sound/${pick}.ogg`, info.swimming ? 0.2 : 0.35, undefined, 'ambient');
      }
    }

    this.frogTimer -= clampedDt;
    if (this.frogTimer <= 0) {
      this.frogTimer = 6 + Math.random() * 10;
      if (info.streamDist < 34 || info.swimming) {
        this.playOgg('/shaiya/sound/bg_frog0001.ogg', 0.42, undefined, 'ambient');
      }
    }
  }

  public playWaterEnter() {
    this.playOgg('/shaiya/sound/ch_mswim001.ogg', 0.85);
  }

  public playSwimStroke() {
    const now = performance.now();
    if (now - this.lastSwimStrokeAt < 680) return;
    this.lastSwimStrokeAt = now;
    const clip = Math.random() < 0.5 ? 'ch_mswim001' : 'ch_mswim002';
    this.playOgg(`/shaiya/sound/${clip}.ogg`, 0.58);
  }

  public playJump() {
    this.playOgg('/shaiya/sound/ch_mstup001.ogg', 0.72);
  }

  public playLand() {
    this.playOgg('/shaiya/sound/ch_mdown001.ogg', 0.65);
  }

  public playFootstep(inShallowWater: boolean) {
    if (inShallowWater) {
      const idx = 1 + Math.floor(Math.random() * 3);
      this.playOgg(`/shaiya/sound/ch_walkw00${idx}.ogg`, 0.58);
    } else {
      const idx = 1 + Math.floor(Math.random() * 2);
      this.playOgg(`/shaiya/sound/ch_walkg00${idx}.ogg`, 0.36);
    }
  }

  public playLoginConfirm() {
    this.playOgg('/shaiya/sound/ui_login001.ogg', 0.65, () => this.playUiClick());
  }

  public playError() {
    this.playOgg('/shaiya/sound/ui_error001.ogg', 0.55, () => this.playUiClick());
  }

  public playLevelUp() {
    this.playOgg('/shaiya/sound/ch_levup001.ogg', 0.75);
  }

  public playUiClick() {
    this.playOgg('/shaiya/sound/fx/ui_button001.ogg', 0.55, () => {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(410, now + 0.055);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    });
  }

  public playWindowToggle(open: boolean) {
    this.playOgg('/shaiya/sound/fx/ui_window.ogg', 0.55, () => {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(open ? 360 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(open ? 640 : 290, now + 0.09);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    });
  }

  public playSpellCast() {
    this.playOgg('/shaiya/sound/fx/ui_skillnew001.ogg', 0.45, () => {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(790, now + 0.18);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    });
  }

  public playHeal() {
    this.playOgg('/shaiya/sound/fx/ef_dmg_heal01.ogg', 0.65, () => this.playPotion());
  }

  public playGoddessBlessing() {
    this.playOgg('/shaiya/sound/fx/ui_etainbless01.ogg', 0.65, () => this.playHeal());
  }

  private soundStemForWeapon(weaponClass: string, attackStyle: 'melee' | 'arrow' | 'magic'): string {
    if (attackStyle === 'arrow' || weaponClass === '13') return 'bow';
    if (attackStyle === 'magic' || weaponClass === '12') return 'staff';
    switch (weaponClass) {
      case '01': return 'swordone';
      case '02': return 'swordtwo';
      case '05': return 'twin';
      case '06': return 'spear';
      case '07': return 'weaponone';
      case '09': return 'dagger';
      default: return 'swordone';
    }
  }

  public playWeaponAttack(weaponClass: string, attackStyle: 'melee' | 'arrow' | 'magic') {
    const stem = this.soundStemForWeapon(weaponClass, attackStyle);
    const idx = 1 + Math.floor(Math.random() * 3);
    this.playOgg(`/shaiya/sound/fx/ch_att_${stem}00${idx}.ogg`, 0.62, () => this.playSpellCast());
  }

  public playHitImpact(weaponClass = '12', attackStyle: 'melee' | 'arrow' | 'magic' = 'magic') {
    const stem = this.soundStemForWeapon(weaponClass, attackStyle);
    const idx = 1 + Math.floor(Math.random() * 3);
    this.playOgg(`/shaiya/sound/fx/ch_hit_${stem}00${idx}.ogg`, 0.65, () => {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.12);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    });
  }

  private mobSoundStem(mobKeyOrModel: string): string {
    const k = mobKeyOrModel.toLowerCase();
    if (k.includes('astaroth') || k.includes('pet_m_85') || k.includes('pet_m_87')) return 'astaroth';
    if (k.includes('phoenx') || k.includes('phoenix')) return 'phoenx';
    if (k.includes('wyvern') || k.includes('wywern') || k.includes('firedragon') || k.includes('pet_dragon')) return 'wyvern';
    if (k.includes('baslk') || k.includes('hydra')) return 'baslk';
    if (k.includes('viper') || k.includes('pet_m_90')) return 'viper';
    if (k.includes('veloc') || k.includes('pet_m_5') || k.includes('pet_m_114')) return 'veloc';
    if (k.includes('undead3') || k.includes('mount_v_58')) return 'undead3';
    if (k.includes('undead5') || k.includes('pet_m_52')) return 'undead5';
    if (k.includes('undead') || k.includes('pet_m_102')) return 'undead1';
    if (k.includes('ghost')) return 'ghost';
    if (k.includes('zomb') || k.includes('pet_m_27')) return 'zomb10';
    if (k.includes('golem') || k.includes('pet_m_7') || k.includes('pet_m_8') || k.includes('pet_m_9') || k.includes('pet_m_10')) return 'golem1';
    if (k.includes('succ') || k.includes('pet_m_47') || k.includes('pet_m_48') || k.includes('pet_m_77')) return 'succ';
    if (k.includes('witch') || k.includes('pet_m_21') || k.includes('pet_m_16') || k.includes('pet_m_67')) return 'witch';
    if (k.includes('sylph')) return 'sylph';
    if (k.includes('undine') || k.includes('naiad')) return 'undine';
    if (k.includes('pexie') || k.includes('pixie') || k.includes('fairy')) return 'pexie';
    if (k.includes('harpy') || k.includes('pet_m_1')) return 'harpy';
    if (k.includes('gargyle') || k.includes('pet_m_88')) return 'gargyle';
    if (k.includes('spdr') || k.includes('arachne')) return 'spdr';
    if (k.includes('scorp') || k.includes('scorb') || k.includes('pet_m_13')) return 'scorp';
    if (k.includes('watm')) return 'watm';
    if (k.includes('inst') || k.includes('mount_v_63')) return 'inst';
    if (k.includes('helltooth') || k.includes('pet_m_98') || k.includes('mount_v_75')) return 'helltooth';
    if (k.includes('jagu') || k.includes('pet_m_78')) return 'jagu';
    if (k.includes('leop') || k.includes('panther')) return 'leop';
    if (k.includes('forima')) return 'forima1';
    if (k.includes('bull') || k.includes('pet_m_25')) return 'bull';
    if (k.includes('trol') || k.includes('pet_m_20')) return 'trol1';
    if (k.includes('orc')) return 'orc';
    if (k.includes('ape') || k.includes('monkey') || k.includes('gbln') || k.includes('kobolt')) return 'ape';
    if (k.includes('fox') || k.includes('pet_m_2')) return 'fox';
    if (k.includes('boar') || k.includes('pet_m_65') || k.includes('pet_m_118')) return 'boar';
    if (k.includes('bear') || k.includes('pet_m_75')) return 'bear';
    if (k.includes('toad') || k.includes('pet_m_15')) return 'toad';
    if (k.includes('chick') || k.includes('pet_m_14')) return 'chick';
    if (k.includes('elk')) return 'elk';
    if (k.includes('pirate') || k.includes('pet_m_22')) return 'pirate01';
    if (k.includes('thief') || k.includes('pet_m_121') || k.includes('pet_m_122') || k.includes('pet_m_123')) return 'thief01';
    if (k.includes('grudge') || k.includes('pet_m_108')) return 'grudge';
    return 'wolf';
  }

  public playMobAttack(mobKey: string) {
    const stem = this.mobSoundStem(mobKey);
    this.playOgg(`/shaiya/sound/fx/mob_${stem}_att01.ogg`, 0.55);
  }

  public playMobDeath(mobKey: string) {
    const stem = this.mobSoundStem(mobKey);
    const dieStem = stem === 'orc' ? 'orc1' : stem;
    this.playOgg(`/shaiya/sound/fx/mob_${dieStem}_die.ogg`, 0.65);
  }

  public playItemDrop() {
    this.playOgg('/shaiya/sound/fx/ui_itemdrop1.ogg', 0.6);
  }

  public playPurchase() {
    this.playOgg('/shaiya/sound/fx/ui_pay001.ogg', 0.6, () => this.playUiClick());
  }

  public playPotion() {
    this.playOgg('/shaiya/sound/fx/ch_potion01.ogg', 0.6, () => {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      [520, 680, 860].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.045);
        gain.gain.setValueAtTime(0.06, now + i * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.11);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.045);
        osc.stop(now + i * 0.045 + 0.12);
      });
    });
  }
}

export const sfx = new SoundEngine();
