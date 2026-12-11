import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Download, FileText, Settings, Share2 } from 'lucide-react';
import { sfx } from '../audio/sfx';
import { CharacterPedestalPreview } from './CharacterPedestalPreview';
import { PWAInstallButton } from './PWAInstallButton';
import {
  loadShaiyaEndpoint,
  saveShaiyaEndpoint,
  ShaiyaEndpointConfig,
} from '../net/shaiyaConfig';
import {
  copyDiagnosticLogTxt,
  saveDiagnosticLogTxt,
  shareDiagnosticLogTxt,
} from '../net/shaiyaLog';
import { resolvePrefixForSex } from '../net/shaiyaClient';
import {
  CharacterPrefix,
  FactionId,
  RACE_CLASS_OPTIONS,
  RaceClassOption,
  SavedCharacter,
  StartupStage,
} from '../types/shaiya';

interface StartupScreensProps {
  stage: Exclude<StartupStage, 'world'>;
  savedUser: string;
  chosenFaction: FactionId | null;
  characters: SavedCharacter[];
  selectedCharacterId: string | null;
  networkMode?: 'online' | 'local';
  onLoginSubmit: (
    username: string,
    password: string,
    remember: boolean,
    endpoint: ShaiyaEndpointConfig
  ) => Promise<void> | void;
  onOfflineLogin: (username: string, remember: boolean) => void;
  onSelectFaction: (faction: FactionId) => Promise<void> | void;
  onSelectCharacter: (charId: string) => void;
  onCreateCharacter: (
    name: string,
    option: RaceClassOption,
    prefixOverride?: CharacterPrefix
  ) => Promise<void> | void;
  onDeleteCharacter: (charId: string) => Promise<void> | void;
  onChangeFactionRequest: () => void;
  onBackToLogin: () => void;
  onEnterWorld: () => Promise<void> | void;
}

export const StartupScreens: React.FC<StartupScreensProps> = ({
  stage,
  savedUser,
  chosenFaction,
  characters,
  selectedCharacterId,
  networkMode = 'local',
  onLoginSubmit,
  onOfflineLogin,
  onSelectFaction,
  onSelectCharacter,
  onCreateCharacter,
  onDeleteCharacter,
  onChangeFactionRequest,
  onBackToLogin,
  onEnterWorld,
}) => {
  const [username, setUsername] = useState(savedUser || 'morg');
  const [password, setPassword] = useState('******');
  const [remember, setRemember] = useState(true);
  const [loginError, setLoginError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [canFallbackLocal, setCanFallbackLocal] = useState(false);
  const [showEndpointEditor, setShowEndpointEditor] = useState(false);
  const [endpoint, setEndpoint] = useState<ShaiyaEndpointConfig>(() => loadShaiyaEndpoint());

  const [pendingFaction, setPendingFaction] = useState<FactionId>(chosenFaction ?? 'luz');

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [createSex, setCreateSex] = useState<0 | 1>(1);
  const [createError, setCreateError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showLogTools, setShowLogTools] = useState(false);
  const [logStatus, setLogStatus] = useState('');

  const handleSaveLog = async () => {
    sfx.playUiClick();
    try {
      const res = await saveDiagnosticLogTxt(`shaiya-jeclan-${Date.now()}.txt`, {
        stage,
        networkMode,
        host: endpoint.host,
        loginPort: endpoint.loginPort,
        gamePort: endpoint.gamePort,
        user: username || savedUser,
      });
      setLogStatus(`Log guardado: ${res.location}`);
    } catch (err) {
      setLogStatus(err instanceof Error ? err.message : 'No se pudo guardar el log.');
    }
  };

  const handleShareLog = async () => {
    sfx.playUiClick();
    try {
      await shareDiagnosticLogTxt(`shaiya-jeclan-${Date.now()}.txt`, {
        stage,
        networkMode,
        host: endpoint.host,
        loginPort: endpoint.loginPort,
        gamePort: endpoint.gamePort,
        user: username || savedUser,
      });
      setLogStatus('Log compartido.');
    } catch (err) {
      setLogStatus(err instanceof Error ? err.message : 'No se pudo compartir el log.');
    }
  };

  const handleCopyLog = async () => {
    sfx.playUiClick();
    try {
      await copyDiagnosticLogTxt({
        stage,
        networkMode,
        host: endpoint.host,
        loginPort: endpoint.loginPort,
        gamePort: endpoint.gamePort,
        user: username || savedUser,
      });
      setLogStatus('Log copiado al portapapeles.');
    } catch (err) {
      setLogStatus(err instanceof Error ? err.message : 'No se pudo copiar el log.');
    }
  };

  const renderLogButtons = (compact = false) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={handleSaveLog}
        className={`inline-flex items-center gap-1 rounded bg-black/75 border border-[#6e562b] text-[#f3dfb0] hover:border-[#d8a745] ${
          compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[10.5px]'
        }`}
      >
        <Download className="w-3 h-3" />
        <span>Guardar Log .txt</span>
      </button>
      <button
        type="button"
        onClick={handleShareLog}
        className={`inline-flex items-center gap-1 rounded bg-black/75 border border-[#6e562b] text-[#f3dfb0] hover:border-[#d8a745] ${
          compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[10.5px]'
        }`}
      >
        <Share2 className="w-3 h-3" />
        <span>Compartir .txt</span>
      </button>
      <button
        type="button"
        onClick={handleCopyLog}
        className={`inline-flex items-center gap-1 rounded bg-black/75 border border-[#6e562b] text-[#f3dfb0] hover:border-[#d8a745] ${
          compact ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1 text-[10.5px]'
        }`}
      >
        <Copy className="w-3 h-3" />
        <span>Copiar</span>
      </button>
      {logStatus && <span className="text-[10px] text-[#fde68a]">{logStatus}</span>}
    </div>
  );

  const activeFaction: FactionId = chosenFaction ?? pendingFaction;

  const factionOptions = useMemo(
    () => RACE_CLASS_OPTIONS.filter((o) => o.faction === activeFaction),
    [activeFaction]
  );
  const [createOptionId, setCreateOptionId] = useState<string>(factionOptions[0]?.id ?? 'luz_elf_mage');

  useEffect(() => {
    if (!factionOptions.some((o) => o.id === createOptionId)) {
      setCreateOptionId(factionOptions[0]?.id ?? '');
    }
  }, [createOptionId, factionOptions]);

  const factionCharacters = useMemo(
    () => characters.filter((c) => c.faction === activeFaction),
    [activeFaction, characters]
  );

  const activeChar = useMemo(() => {
    if (selectedCharacterId) {
      const found = factionCharacters.find((c) => c.id === selectedCharacterId);
      if (found) return found;
    }
    return factionCharacters[0] ?? null;
  }, [factionCharacters, selectedCharacterId]);

  const createOption = useMemo(
    () => factionOptions.find((o) => o.id === createOptionId) ?? factionOptions[0],
    [createOptionId, factionOptions]
  );

  const createResolvedPrefix = useMemo(
    () => resolvePrefixForSex(createOption?.prefix ?? 'elmm', createSex),
    [createOption?.prefix, createSex]
  );

  // Trigger authentic Shaiya menu music on first pointer interaction if blocked initially
  useEffect(() => {
    const track = stage === 'login' ? 'bgm_login001' : 'bgm_select01';
    sfx.startMenuMusic(track);
    const unlock = () => sfx.startMenuMusic(track);
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [stage]);

  // ---------------------------------------------------------------------------
  // SCREEN 1: LOGIN (USUARIO Y CONTRASEÑA)
  // ---------------------------------------------------------------------------
  if (stage === 'login') {
    const handleConnect = async (e: React.FormEvent) => {
      e.preventDefault();
      if (connecting) return;
      const u = username.trim();
      if (!u) {
        sfx.playError();
        setLoginError('Ingresa tu nombre de usuario.');
        return;
      }
      if (!password.trim()) {
        sfx.playError();
        setLoginError('Ingresa tu contraseña.');
        return;
      }
      const cleanEndpoint: ShaiyaEndpointConfig = {
        host: endpoint.host.trim() || '100.100.143.4',
        loginPort: Number(endpoint.loginPort) || 30800,
        gamePort: Number(endpoint.gamePort) || 30810,
      };
      saveShaiyaEndpoint(cleanEndpoint);
      setLoginError('');
      setCanFallbackLocal(false);
      setConnecting(true);
      sfx.playLoginConfirm();
      try {
        await onLoginSubmit(u, password, remember, cleanEndpoint);
      } catch (err) {
        sfx.playError();
        const msg = err instanceof Error ? err.message : 'No se pudo conectar al servidor.';
        setLoginError(msg);
        setCanFallbackLocal(true);
      } finally {
        setConnecting(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-between hud-safe-inset py-3 sm:py-6 px-3 bg-gradient-to-b from-black/65 via-black/25 to-black/80 overflow-y-auto">
        <div className="text-center shrink-0">
          <svg viewBox="0 0 380 78" className="w-[min(320px,82vw)] hud-landscape-compact-logo mx-auto drop-shadow-[0_5px_14px_rgba(0,0,0,0.9)]">
            <text
              x="190"
              y="46"
              textAnchor="middle"
              className="font-shaiya-title"
              fill="#f6d57a"
              stroke="#2a1a07"
              strokeWidth="3.5"
              paintOrder="stroke"
              fontSize="40"
              fontWeight="700"
              letterSpacing="3"
            >
              SHAIYA JECLAN
            </text>
            <text
              x="190"
              y="68"
              textAnchor="middle"
              fill="#dfd0ac"
              fontSize="12"
              letterSpacing="4"
            >
              MOBILE · EPISODE 6
            </text>
          </svg>
        </div>

        <form
          onSubmit={handleConnect}
          className="w-[min(365px,92vw)] shaiya-panel rounded-md p-3.5 sm:p-5 flex flex-col gap-2.5 sm:gap-3 shadow-[0_14px_40px_rgba(0,0,0,0.85)] my-auto"
        >
          <div className="flex items-center justify-between border-b border-[#6e562b] pb-1.5 sm:pb-2 gap-2">
            <span className="font-shaiya-title text-sm font-bold text-[#f6d57a] tracking-wide">
              Iniciar Sesión
            </span>
            <button
              type="button"
              onClick={() => {
                sfx.playUiClick();
                setShowEndpointEditor((v) => !v);
              }}
              aria-label="Ajustes de servidor"
              title="Ajustes de IP y puertos"
              className={`w-7 h-7 rounded-full flex items-center justify-center border transition-colors ${
                showEndpointEditor
                  ? 'bg-[#4f3d1d] border-[#e8b85b] text-[#fde68a]'
                  : 'bg-black/55 border-[#6e562b] text-[#cbb88c] hover:text-[#f6d57a] hover:border-[#c9a14e]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>

          {showEndpointEditor && (
            <div className="space-y-2 bg-black/65 border border-[#5e4a25] rounded p-2.5 text-[11px]">
              <div className="grid grid-cols-12 gap-1.5">
                <label className="col-span-6 flex flex-col gap-0.5 text-[#cbb88c]">
                  <span>IP Servidor</span>
                  <input
                    type="text"
                    value={endpoint.host}
                    onChange={(e) => setEndpoint((p) => ({ ...p, host: e.target.value }))}
                    className="h-7 px-2 rounded bg-black/80 border border-[#725b31] text-xs text-[#fff6dc]"
                  />
                </label>
                <label className="col-span-3 flex flex-col gap-0.5 text-[#cbb88c]">
                  <span>Login</span>
                  <input
                    type="number"
                    value={endpoint.loginPort}
                    onChange={(e) =>
                      setEndpoint((p) => ({ ...p, loginPort: Number(e.target.value) || 30800 }))
                    }
                    className="h-7 px-1.5 rounded bg-black/80 border border-[#725b31] text-xs text-[#fff6dc]"
                  />
                </label>
                <label className="col-span-3 flex flex-col gap-0.5 text-[#cbb88c]">
                  <span>Game</span>
                  <input
                    type="number"
                    value={endpoint.gamePort}
                    onChange={(e) =>
                      setEndpoint((p) => ({ ...p, gamePort: Number(e.target.value) || 30810 }))
                    }
                    className="h-7 px-1.5 rounded bg-black/80 border border-[#725b31] text-xs text-[#fff6dc]"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 border-t border-[#4b3b1e]">
                {renderLogButtons(true)}
                <button
                  type="button"
                  onClick={() => {
                    sfx.playUiClick();
                    const clean: ShaiyaEndpointConfig = {
                      host: endpoint.host.trim() || '100.100.143.4',
                      loginPort: Number(endpoint.loginPort) || 30800,
                      gamePort: Number(endpoint.gamePort) || 30810,
                    };
                    setEndpoint(clean);
                    saveShaiyaEndpoint(clean);
                    setShowEndpointEditor(false);
                  }}
                  className="px-2.5 py-1 rounded shaiya-btn text-[10.5px] font-semibold ml-auto"
                >
                  Guardar
                </button>
              </div>
            </div>
          )}

          <label className="flex flex-col gap-1 text-xs text-[#e7d8b5]">
            <span className="font-semibold">Usuario</span>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Usuario"
              autoComplete="username"
              className="h-9 sm:h-11 px-3 rounded bg-black/75 border border-[#725b31] text-sm text-[#fff6dc] placeholder-[#7f6f52] focus:outline-none focus:border-[#e0b85c]"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs text-[#e7d8b5]">
            <span className="font-semibold">Contraseña</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña"
              autoComplete="current-password"
              className="h-9 sm:h-11 px-3 rounded bg-black/75 border border-[#725b31] text-sm text-[#fff6dc] placeholder-[#7f6f52] focus:outline-none focus:border-[#e0b85c]"
            />
          </label>

          <label className="flex items-center gap-2 text-xs text-[#d6c49d] cursor-pointer select-none min-h-[26px] sm:min-h-[32px]">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="w-4 h-4 accent-[#d8a745]"
            />
            <span>Recordar usuario en este dispositivo</span>
          </label>

          {loginError && (
            <div className="space-y-1.5 bg-[#3f1414]/85 border border-[#7f2b2b] rounded px-2.5 py-2">
              <p className="text-[11.5px] text-[#fca5a5] leading-snug">{loginError}</p>
              {renderLogButtons(true)}
            </div>
          )}

          <button
            type="submit"
            disabled={connecting}
            className="min-h-[42px] sm:min-h-[46px] rounded shaiya-btn font-shaiya-title text-sm font-bold tracking-wider uppercase disabled:opacity-60"
          >
            {connecting ? 'Conectando al Servidor...' : 'Conectar al Servidor'}
          </button>

          {canFallbackLocal && (
            <button
              type="button"
              onClick={() => {
                const u = username.trim() || 'morg';
                sfx.playUiClick();
                onOfflineLogin(u, remember);
              }}
              className="min-h-[36px] rounded bg-black/70 border border-[#6e562b] text-xs font-semibold text-[#e5d5b0] hover:border-[#d8a745]"
            >
              Entrar en Modo Local (Sin conexión)
            </button>
          )}
        </form>

        <div className="flex flex-col items-center gap-1.5 shrink-0 hud-landscape-hide">
          <PWAInstallButton />
          <p className="text-[11px] text-[#cbb88c] bg-black/60 px-3 py-1 rounded text-center">
            Compatible con Android 10+, controles táctiles móviles y teclado/ratón
          </p>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // SCREEN 2: FACTION / COUNTRY SELECTION (ALIANZA DE LA LUZ VS UNIÓN DE LA FURIA)
  // ---------------------------------------------------------------------------
  if (stage === 'faction') {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-between hud-safe-inset py-3 sm:py-5 px-3 bg-gradient-to-b from-black/75 via-black/45 to-black/85 overflow-y-auto">
        <div className="text-center space-y-0.5 shrink-0">
          <h1 className="font-shaiya-title text-lg sm:text-2xl font-bold text-[#f6d57a] tracking-wider drop-shadow">
            ELECCIÓN DE PAÍS
          </h1>
          <p className="text-[11px] sm:text-xs text-[#dcd0b6]">
            Cuenta <span className="text-[#f6d57a] font-semibold">{savedUser}</span> · Selecciona tu facción en Teos
          </p>
        </div>

        <div className="w-[min(820px,96vw)] grid grid-cols-1 min-[560px]:grid-cols-2 gap-2.5 sm:gap-4 my-auto py-2">
          {/* Alianza de la Luz */}
          <button
            type="button"
            onClick={() => {
              sfx.playUiClick();
              setPendingFaction('luz');
            }}
            className={`text-left rounded-md p-3 sm:p-4 transition-all shaiya-panel border-2 ${
              pendingFaction === 'luz'
                ? 'border-[#f4c553] shadow-[0_0_24px_rgba(244,197,83,0.35)]'
                : 'border-[#5a4726] opacity-85 hover:opacity-100'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5 sm:mb-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#f8da7c] to-[#8a5d17] border border-[#ffebaa] flex items-center justify-center font-shaiya-title font-bold text-[#1f1304] shrink-0">
                  ☀
                </span>
                <div>
                  <h2 className="font-shaiya-title text-sm sm:text-base font-bold text-[#fde68a]">
                    Alianza de la Luz
                  </h2>
                  <p className="text-[10.5px] sm:text-[11px] text-[#93c5fd]">Capital: Apulune · Bosque Ráfaga</p>
                </div>
              </div>
              {pendingFaction === 'luz' && (
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-[#f4c553]/20 border border-[#f4c553] text-[#fde68a] shrink-0">
                  Elegido
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-[#ded2b6] leading-snug mb-2">
              Guardianes bendecidos por la diosa Etain. Defienden Bosque Ráfaga y los bastiones humanos.
            </p>
            <div className="text-[10.5px] sm:text-[11px] text-[#cbb993] flex flex-wrap gap-1.5">
              <span className="px-2 py-0.5 rounded bg-black/55 border border-[#6e562b]">Humanos</span>
              <span className="px-2 py-0.5 rounded bg-black/55 border border-[#6e562b]">Elfos</span>
              <span className="px-2 py-0.5 rounded bg-black/55 border border-[#6e562b]">Luchador · Defensor · Ranger · Arquero · Mago · Curandero</span>
            </div>
          </button>

          {/* Unión de la Furia */}
          <button
            type="button"
            onClick={() => {
              sfx.playUiClick();
              setPendingFaction('furia');
            }}
            className={`text-left rounded-md p-3 sm:p-4 transition-all shaiya-panel border-2 ${
              pendingFaction === 'furia'
                ? 'border-[#e05246] shadow-[0_0_24px_rgba(224,82,70,0.35)]'
                : 'border-[#5a4726] opacity-85 hover:opacity-100'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5 sm:mb-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-[#ef4444] to-[#5f1212] border border-[#fca5a5] flex items-center justify-center font-shaiya-title font-bold text-white shrink-0">
                  ⚔
                </span>
                <div>
                  <h2 className="font-shaiya-title text-sm sm:text-base font-bold text-[#fca5a5]">
                    Unión de la Furia
                  </h2>
                  <p className="text-[10.5px] sm:text-[11px] text-[#f87171]">Capital: Iris · Pantanos de Gliter</p>
                </div>
              </div>
              {pendingFaction === 'furia' && (
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-[#ef4444]/20 border border-[#ef4444] text-[#fca5a5] shrink-0">
                  Elegido
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-[#ded2b6] leading-snug mb-2">
              Forjados en la guerra eterna. Los implacables Deatheaters y los místicos Vails dominan las tierras fronterizas.
            </p>
            <div className="text-[10.5px] sm:text-[11px] text-[#cbb993] flex flex-wrap gap-1.5">
              <span className="px-2 py-0.5 rounded bg-black/55 border border-[#6e562b]">Deatheaters</span>
              <span className="px-2 py-0.5 rounded bg-black/55 border border-[#6e562b]">Vails</span>
              <span className="px-2 py-0.5 rounded bg-black/55 border border-[#6e562b]">Guerrero · Guardián · Asesino · Cazador · Pagano · Oráculo</span>
            </div>
          </button>
        </div>

        <div className="flex flex-col items-center gap-2 shrink-0">
          {actionError && (
            <p className="text-[11.5px] text-[#fca5a5] bg-[#3f1414]/85 border border-[#7f2b2b] rounded px-3 py-1.5">
              {actionError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => {
                sfx.playUiClick();
                setActionError('');
                onBackToLogin();
              }}
              className="min-h-[40px] sm:min-h-[44px] px-5 rounded bg-black/75 border border-[#6e562b] text-xs text-[#e5d5b0] font-semibold hover:border-[#d7aa4c] disabled:opacity-50"
            >
              Volver
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={async () => {
                if (busyAction) return;
                setActionError('');
                setBusyAction(true);
                sfx.playLoginConfirm();
                try {
                  await onSelectFaction(pendingFaction);
                } catch (err) {
                  sfx.playError();
                  setActionError(err instanceof Error ? err.message : 'No se pudo seleccionar la facción.');
                } finally {
                  setBusyAction(false);
                }
              }}
              className="min-h-[40px] sm:min-h-[44px] px-7 rounded shaiya-btn font-shaiya-title text-sm font-bold tracking-wider uppercase disabled:opacity-50"
            >
              {busyAction ? 'Guardando...' : 'Confirmar País'}
            </button>
          </div>
          {renderLogButtons(true)}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // SCREEN 3: CHARACTER SELECTION & CREATION
  // ---------------------------------------------------------------------------
  const previewConfig = creating
    ? {
        prefix: createResolvedPrefix,
        weaponUrl: createOption?.weaponUrl ?? '/shaiya/item_12_12001_12001.bin',
        weaponClass: createOption?.weaponClass ?? '12',
        shieldUrl: createOption?.shieldUrl,
        armorTier: createOption?.armorTier ?? '20',
        faction: activeFaction,
      }
    : {
        prefix: activeChar?.prefix ?? factionOptions[0]?.prefix ?? 'elmm',
        weaponUrl: activeChar?.weaponUrl ?? '/shaiya/item_12_12001_12001.bin',
        weaponClass: activeChar?.weaponClass ?? '12',
        shieldUrl: activeChar?.shieldUrl,
        armorTier: activeChar?.armorTier ?? '20',
        faction: activeFaction,
      };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    const cleaned = newName.trim();
    if (cleaned.length < 3 || cleaned.length > 14) {
      sfx.playError();
      setCreateError('El nombre debe tener entre 3 y 14 caracteres.');
      return;
    }
    if (!createOption) return;
    setCreateError('');
    setBusyAction(true);
    try {
      await onCreateCharacter(cleaned, createOption, createResolvedPrefix);
      sfx.playLoginConfirm();
      setNewName('');
      setCreating(false);
    } catch (err) {
      sfx.playError();
      setCreateError(err instanceof Error ? err.message : 'Error creando personaje.');
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between hud-safe-inset sm:p-5 bg-gradient-to-b from-black/60 via-black/30 to-black/80 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div>
          <h1 className="font-shaiya-title text-base sm:text-xl font-bold text-[#f6d57a] tracking-wide leading-tight">
            SELECCIÓN DE PERSONAJE
          </h1>
          <p className="text-[11px] sm:text-xs text-[#d6c59f] flex flex-wrap items-center gap-1.5">
            <span>
              Usuario <span className="text-[#f6d57a] font-semibold">{savedUser}</span> ·{' '}
              <span className={activeFaction === 'luz' ? 'text-[#fde68a]' : 'text-[#fca5a5]'}>
                {activeFaction === 'luz' ? 'Alianza de la Luz' : 'Unión de la Furia'}
              </span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                networkMode === 'online'
                  ? 'bg-[#14532d]/80 border-[#4ade80] text-[#bbf7d0]'
                  : 'bg-black/65 border-[#6e562b] text-[#d6c49d]'
              }`}
            >
              {networkMode === 'online' ? `Online ${endpoint.host}` : 'Modo Local'}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => {
              sfx.playUiClick();
              setShowLogTools((v) => !v);
            }}
            className={`min-h-[34px] sm:min-h-[42px] px-2 sm:px-3 rounded border text-[11px] sm:text-xs inline-flex items-center gap-1 ${
              showLogTools
                ? 'bg-[#3f2f14] border-[#f4c553] text-[#fde68a]'
                : 'bg-black/75 border-[#6e562b] text-[#e5d5b0]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Log .txt</span>
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => {
              sfx.playUiClick();
              setActionError('');
              onChangeFactionRequest();
            }}
            className="min-h-[34px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded bg-black/75 border border-[#7c6131] text-[11px] sm:text-xs font-semibold text-[#f5d57e] hover:border-[#f0bd55] disabled:opacity-50"
          >
            Cambiar País
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => {
              sfx.playUiClick();
              setActionError('');
              onBackToLogin();
            }}
            className="min-h-[34px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded bg-black/75 border border-[#6e562b] text-[11px] sm:text-xs text-[#e5d5b0] disabled:opacity-50"
          >
            Cerrar Sesión
          </button>
        </div>
      </div>

      {showLogTools && (
        <div className="bg-black/75 border border-[#6e562b] rounded px-2.5 py-1.5 shrink-0 flex flex-wrap items-center justify-between gap-2 max-w-5xl w-full mx-auto">
          {renderLogButtons(true)}
        </div>
      )}

      {/* Main Split: 3D Pedestal + Slot / Creation Panel (side-by-side on mobile landscape >=560px) */}
      <div className="my-1.5 sm:my-2 flex-1 min-h-0 grid grid-cols-1 min-[560px]:grid-cols-12 gap-2 sm:gap-3 items-stretch max-w-5xl w-full mx-auto">
        {/* 3D Real Character Pedestal */}
        <div className="min-[560px]:col-span-6 lg:col-span-7 shaiya-panel rounded-md overflow-hidden flex flex-col justify-between p-1.5 sm:p-2 h-[33dvh] min-[560px]:h-auto min-h-[180px]">
          <CharacterPedestalPreview
            prefix={previewConfig.prefix}
            weaponUrl={previewConfig.weaponUrl}
            weaponClass={previewConfig.weaponClass}
            shieldUrl={previewConfig.shieldUrl}
            armorTier={previewConfig.armorTier}
            faction={previewConfig.faction}
          />
          {!creating && activeChar && (
            <div className="flex items-center justify-between px-2.5 py-1 bg-black/60 rounded border border-[#5e4a25] text-[11px] sm:text-xs shrink-0">
              <span className="font-bold text-[#fde68a] truncate">
                {activeChar.name} <span className="text-[#cbd5e1] font-normal">Lv.{activeChar.level}</span>
              </span>
              <span className="text-[#d6c49d] truncate ml-2">
                {activeChar.raceLabel} · {activeChar.className} ({activeChar.mode})
              </span>
            </div>
          )}
        </div>

        {/* Character Slots / Creation Panel */}
        <div className="min-[560px]:col-span-6 lg:col-span-5 shaiya-panel rounded-md p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 min-h-0 overflow-hidden">
          {!creating ? (
            <>
              <div className="flex flex-col gap-1.5 min-h-0 flex-1">
                <div className="flex items-center justify-between border-b border-[#665028] pb-1.5 shrink-0">
                  <span className="font-shaiya-title text-xs sm:text-sm font-bold text-[#f6d57a]">
                    Ranuras ({factionCharacters.length}/5)
                  </span>
                  {factionCharacters.length < 5 && (
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playUiClick();
                        setCreating(true);
                      }}
                      className="min-h-[32px] sm:min-h-[36px] px-2.5 sm:px-3 rounded shaiya-btn text-[11px] sm:text-xs font-bold"
                    >
                      + Crear Personaje
                    </button>
                  )}
                </div>

                {factionCharacters.length === 0 ? (
                  <div className="py-6 text-center space-y-2">
                    <p className="text-xs text-[#d6c49d]">
                      No tienes personajes en {activeFaction === 'luz' ? 'Alianza de la Luz' : 'Unión de la Furia'}.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        sfx.playUiClick();
                        setCreating(true);
                      }}
                      className="min-h-[40px] px-5 rounded shaiya-btn text-xs font-bold"
                    >
                      Crear Primer Personaje
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5 overflow-y-auto shaiya-scroll pr-0.5 flex-1 min-h-0">
                    {factionCharacters.map((ch) => {
                      const isSel = activeChar?.id === ch.id;
                      return (
                        <div
                          key={ch.id}
                          className={`rounded border p-2 flex items-center justify-between gap-2 transition-colors ${
                            isSel
                              ? 'bg-[#3d2e14]/85 border-[#f4c553]'
                              : 'bg-black/55 border-[#5a4726] hover:border-[#9e7c3e]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              sfx.playUiClick();
                              setConfirmDeleteId(null);
                              onSelectCharacter(ch.id);
                            }}
                            className="flex-1 text-left min-h-[34px] min-w-0"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs sm:text-sm font-bold text-[#fff4d4] truncate">{ch.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/60 text-[#fde68a] shrink-0">
                                Lv.{ch.level}
                              </span>
                            </div>
                            <div className="text-[10.5px] sm:text-[11px] text-[#cbb88c] truncate">
                              {ch.raceLabel} · {ch.className} · Modo {ch.mode}
                            </div>
                          </button>

                          {confirmDeleteId === ch.id ? (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={async () => {
                                if (busyAction) return;
                                sfx.playUiClick();
                                setConfirmDeleteId(null);
                                setActionError('');
                                setBusyAction(true);
                                try {
                                  await onDeleteCharacter(ch.id);
                                } catch (err) {
                                  sfx.playError();
                                  setActionError(err instanceof Error ? err.message : 'No se pudo borrar el personaje.');
                                } finally {
                                  setBusyAction(false);
                                }
                              }}
                              className="min-h-[32px] px-2 rounded bg-[#7f1d1d] border border-[#ef4444] text-[10.5px] text-white font-semibold shrink-0 disabled:opacity-50"
                            >
                              Confirmar
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => {
                                sfx.playUiClick();
                                setConfirmDeleteId(ch.id);
                              }}
                              className="min-h-[32px] px-2 rounded bg-black/60 border border-[#5f4d2c] text-[10.5px] text-[#d6c49d] hover:text-[#fca5a5] shrink-0 disabled:opacity-50"
                            >
                              Borrar
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {actionError && (
                <div className="space-y-1 bg-[#3f1414]/85 border border-[#7f2b2b] rounded px-2.5 py-1.5 shrink-0">
                  <p className="text-[11px] text-[#fca5a5] leading-snug">{actionError}</p>
                  {renderLogButtons(true)}
                </div>
              )}

              <button
                type="button"
                disabled={!activeChar || busyAction}
                onClick={async () => {
                  if (!activeChar || busyAction) return;
                  setActionError('');
                  setBusyAction(true);
                  sfx.playLoginConfirm();
                  try {
                    await onEnterWorld();
                  } catch (err) {
                    sfx.playError();
                    setActionError(err instanceof Error ? err.message : 'No se pudo entrar al mundo.');
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="min-h-[42px] sm:min-h-[48px] w-full rounded shaiya-btn font-shaiya-title text-xs sm:text-sm font-bold tracking-wider uppercase disabled:opacity-45 shrink-0"
              >
                {busyAction ? 'Entrando al Mundo...' : 'Entrar al Mundo'}
              </button>
            </>
          ) : (
            <form onSubmit={handleCreateSubmit} className="flex flex-col justify-between gap-2 h-full min-h-0">
              <div className="flex items-center justify-between border-b border-[#665028] pb-1 shrink-0">
                <span className="font-shaiya-title text-xs sm:text-sm font-bold text-[#f6d57a]">
                  Nuevo Personaje
                </span>
                <button
                  type="button"
                  onClick={() => {
                    sfx.playUiClick();
                    setCreating(false);
                    setCreateError('');
                  }}
                  className="text-xs text-[#cbb88c] hover:text-white px-2 py-0.5"
                >
                  Cancelar
                </button>
              </div>

              <div className="space-y-2 overflow-y-auto shaiya-scroll pr-0.5 flex-1 min-h-0">
                <label className="flex flex-col gap-1 text-xs text-[#e5d5b0]">
                  <span className="font-semibold">Nombre del Personaje</span>
                  <input
                    type="text"
                    maxLength={14}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ej: EtainHero"
                    className="h-9 px-3 rounded bg-black/75 border border-[#725b31] text-sm text-[#fff6dc] focus:outline-none focus:border-[#e0b85c]"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-xs font-semibold text-[#e5d5b0]">Sexo / Apariencia</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {([
                      { val: 0 as const, label: 'Hombre' },
                      { val: 1 as const, label: 'Mujer' },
                    ]).map((sx) => (
                      <button
                        key={sx.val}
                        type="button"
                        onClick={() => {
                          sfx.playUiClick();
                          setCreateSex(sx.val);
                        }}
                        className={`min-h-[36px] px-2.5 rounded border text-xs font-bold transition-colors ${
                          createSex === sx.val
                            ? 'bg-[#3f2f14]/90 border-[#f4c553] text-[#fff3ce]'
                            : 'bg-black/55 border-[#5a4726] text-[#cbb88c]'
                        }`}
                      >
                        {sx.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <span className="text-xs font-semibold text-[#e5d5b0]">Raza y Clase ({factionOptions.length})</span>
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-1.5">
                    {factionOptions.map((opt) => {
                      const isRanged = opt.weaponClass === '13' || opt.weaponClass === '12';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            sfx.playUiClick();
                            setCreateOptionId(opt.id);
                          }}
                          className={`min-h-[42px] p-1.5 sm:p-2 rounded border text-left transition-colors ${
                            createOption?.id === opt.id
                              ? 'bg-[#3f2f14]/90 border-[#f4c553] text-[#fff3ce]'
                              : 'bg-black/55 border-[#5a4726] text-[#cbb88c]'
                          }`}
                        >
                          <div className="text-[11px] sm:text-xs font-bold leading-tight">{opt.className}</div>
                          <div className="text-[9.5px] sm:text-[10px] opacity-85 truncate">
                            {opt.raceLabel} · {isRanged ? 'Distancia' : 'Cuerpo a cuerpo'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {createOption && (
                  <p className="text-[10.5px] sm:text-[11px] text-[#ded2b6] bg-black/50 p-1.5 sm:p-2 rounded border border-[#524020]">
                    {createOption.description}
                  </p>
                )}

                {createError && (
                  <div className="space-y-1.5 bg-[#3f1414]/80 border border-[#7f2b2b] rounded px-2.5 py-2">
                    <p className="text-xs text-[#fca5a5]">{createError}</p>
                    {renderLogButtons(true)}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busyAction}
                className="min-h-[42px] sm:min-h-[46px] w-full rounded shaiya-btn font-shaiya-title text-xs sm:text-sm font-bold tracking-wider uppercase shrink-0 disabled:opacity-50"
              >
                {busyAction ? 'Creando Personaje...' : 'Crear Personaje'}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="text-center text-[10.5px] sm:text-[11px] text-[#cbb88c]/85 shrink-0 hud-landscape-hide">
        Shaiya JeClan Mobile · Map 1 Bosque Ráfaga con agua animada, nado y efectos en tiempo real
      </div>
    </div>
  );
};
