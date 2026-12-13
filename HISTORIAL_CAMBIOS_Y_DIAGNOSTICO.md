# Registro Técnico Completo, Guía de Reconstrucción y Diagnóstico — Shaiya JeClan Mobile

Este documento contiene el **historial completo desde el primer día hasta hoy**:
1. **Guía detallada de cada cambio solicitado e implementado** (qué se pidió, cómo se diseñó exactamente y en qué archivos/funciones/tipos se aplicó, para poder reconstruir o editar la app en cualquier momento).
2. **Fix de la postura de piernas al montar (personajes nativos y `.GLB`)**.
3. **Diagnóstico exacto de la pérdida de archivos/texturas tras el fallo del entorno y su restauración**.
4. **Comandos de compilación Web + APK Android**.

---

## Parte 1 — Todos los cambios implementados desde el Día 1 (cómo se hicieron y dónde están)

### Cambio 1 — Importación base del cliente MMO desde GitHub
- **Origen**: `https://github.com/nucontteazamaria-bot/shaiya-jeclan-mobile.git`.
- **Arquitectura importada**:
  - Frontend React + TypeScript + Vite (`src/App.tsx`, `src/main.tsx`, `src/index.css`), motor 3D Three.js (`src/game/ShaiyaWorldCanvas.tsx`), cargadores binarios Shaiya (`src/shaiya/chrLoader.ts`, `terrainLoader.ts`, `objectLoader.ts`, `dungeonLoader.ts`, `effectLoader.ts`, `spawnLoader.ts`, `cosmetics3d.ts`, `cosmeticsCatalog.ts`, `glbCostumeLoader.ts`, `glbCostumeStore.ts`, `iconSheets.ts`, `worldCatalogData.ts`, `npcPortalData.ts`, `gatekeeperData.ts`, `productListCatalog.ts`).
  - Red y audio (`src/net/shaiyaClient.ts`, `shaiyaConfig.ts`, `shaiyaCrypto.ts`, `shaiyaLog.ts`, `shaiyaTransport.ts`, `pvpClient.ts`, `src/audio/sfx.ts`).
  - Interfaz (`src/components/*`: `StartupScreens.tsx`, `PlayerHudFrame.tsx`, `HudStatusBars.tsx`, `SkillHotbar.tsx`, `BottomMenuDock.tsx`, `ChatPanel.tsx`, `MinimapWidget.tsx`, `TouchOverlay.tsx`, `GameWindows.tsx`, `NpcPortalModals.tsx`, `CharacterPedestalPreview.tsx`, `PWAInstallButton.tsx`).
  - Backend Express + WebSocket (`server.ts`) y empaquetado Android Capacitor (`android/`, `capacitor.config.ts`, `.github/workflows/android-apk.yml`).

---

### Cambio 2 — Ajuste en vivo de Armas, Escudo, Alas, Luz Facial, Brillo/Contraste/Saturación/Color para `.GLB` + Botones `Walk` / `Run` encima del chat

#### A. Ajuste en vivo de equipo y estética `.GLB`
- **Archivo de tipos (`src/types/shaiya.ts`)**:
  - Se amplió la interfaz `CustomGlbCostumeMeta` con los campos persistentes:
    - **Arma**: `weaponOffsetX`, `weaponOffsetY`, `weaponOffsetZ`, `weaponRotX`, `weaponRotY`, `weaponRotZ`, `weaponScale`, `swapWeaponHand`.
    - **Escudo**: `shieldOffsetX`, `shieldOffsetY`, `shieldOffsetZ`, `shieldRotX`, `shieldRotY`, `shieldRotZ`, `shieldScale`, `swapShieldHand`.
    - **Alas**: `wingsOffsetX`, `wingsOffsetY`, `wingsOffsetZ`, `wingsRotX`, `wingsRotY`, `wingsRotZ`, `wingsScale`.
    - **Luz facial del personaje `.GLB`**: `faceLightIntensity`, `faceLightY`, `faceLightZ`.
    - **Corrección de color/imagen del `.GLB`**: `glbBrightness`, `glbContrast`, `glbSaturation`, `glbColorHex`.
- **Persistencia local (`src/shaiya/glbCostumeStore.ts`)**:
  - En `saveCustomGlbFile(file)` se inicializan todos estos campos con sus valores neutros y `updateCustomGlbMeta(id, patch)` los actualiza en IndexedDB (`shaiya_custom_glb_costumes_v1` -> object store `costumes`).
- **Motor 3D `.GLB` y `.CHR` (`src/shaiya/glbCostumeLoader.ts` y `src/shaiya/chrLoader.ts`)**:
  - En `GlbCostumeInstance.syncAttachedEquipment(chrEntity, meta)`:
    - Calcula la matriz base de mano desde `chrEntity.computeEquippedBaseMatrix(...)` usando `resolveGlbHandPosChr(targetBoneIdx)` para alinear el arma/escudo al hueso de mano real del `.GLB`.
    - Aplica las matrices de usuario (`weaponOffsetX/Y/Z`, `weaponRotX/Y/Z`, `weaponScale`, `swapWeaponHand`, `shieldOffsetX/Y/Z`, `shieldRotX/Y/Z`, `shieldScale`, `swapShieldHand`) en tiempo real.
  - En `GlbCostumeInstance.syncVisualLighting(chrEntity, meta)`:
    - Añade un `THREE.PointLight` (`faceLight`) ligado al grupo del `.GLB` y ubicado delante del hueso `head` (`headBoneIdx`, con desplazamientos `faceLightY`, `faceLightZ`, `faceLightIntensity * 1.65`).
    - Inyecta `uGlbBrightness`, `uGlbContrast`, `uGlbSaturation`, `uGlbColor` en `adaptMaterialForShaiya()` mediante `onBeforeCompile` sobre el fragment shader `#include <colorspace_fragment>` para ajustar brillo, contraste, saturación y tinte sin recompilar el material.
    - Si `hideHead === false` (cara original visible), replica la luz facial y grading en los materiales de cabeza (`chrEntity.setHeadVisualAdjust(...)` en `chrLoader.ts`, shader `SKIN_FRAG`).
- **Alas (`src/shaiya/cosmetics3d.ts`, `src/game/ShaiyaWorldCanvas.tsx`, `src/components/CharacterPedestalPreview.tsx`)**:
  - `applyWingsAttachmentTransform({ characterEntity, wingsEntity, wingsSpec, customGlb })` toma `chestBackAnchor` del personaje y aplica en vivo `wingsOffsetX/Y/Z`, `wingsRotX/Y/Z` y `wingsScale` tanto en el mundo 3D como en el pedestal de vista previa.
- **Interfaz de usuario en vivo (`src/components/GameWindows.tsx`)**:
  - Dentro de la pestaña de **Trajes `.GLB`** (Mall / Cosméticos), al seleccionar un `.GLB` activo aparecen secciones interactivas con sliders/botones +/- y **presets rápidos** para:
    - **Cuerpo / Pose `.GLB`** (escala, altura Y, rotación Y, `hideBaseArmor`, `hideHead`, **Restablecer**).
    - **Arma** (pos X/Y/Z, rot X/Y/Z, escala, botón intercambiar mano).
    - **Escudo** (pos X/Y/Z, rot X/Y/Z, escala, botón intercambiar mano `swapShieldHand`).
    - **Alas** (pos X/Y/Z, rot X/Y/Z, escala).
    - **Luz facial, Brillo, Contraste, Saturación y Color** (presets predefinidos + controles individuales `faceLightIntensity`, `faceLightY`, `faceLightZ`, `glbBrightness`, `glbContrast`, `glbSaturation`, selector hex `glbColorHex`).

#### B. Botones `Walk` y `Run` encima del chat + cámara libre 360°
- **Tipos (`src/types/shaiya.ts`)**: `AutoMoveMode = 'none' | 'walk' | 'run'`.
- **Estado y callbacks (`src/App.tsx`)**:
  - Estado `autoMoveMode` conectado al canvas (`ShaiyaWorldCanvas`) y a la barra sobre el chat (`ChatPanel`).
  - `onToggleAutoMove('walk' | 'run')`: activa/desactiva el modo o cambia entre caminar y correr; los controles táctiles manuales mantienen o cancelan limpiamente según corresponda.
- **UI encima del chat (`src/components/ChatPanel.tsx`)**:
  - Componente `AutoMoveBar` renderizado directamente sobre el panel de chat (tanto en versión móvil como escritorio), con botones **`Walk`** y **`Run`** resaltados cuando están activos.
- **Física y cámara (`src/game/ShaiyaWorldCanvas.tsx`)**:
  - En el bucle principal (`animate()`), cuando `activeAutoMove !== 'none'` el personaje avanza automáticamente hacia su dirección frontal (`playerYaw`) a velocidad reducida en `'walk'` (~`0.42x`) o normal en `'run'`, mientras el arrastre táctil de pantalla (`camYaw` / `camPitch`) permanece 100% libre para orbitar la cámara **360°** alrededor del personaje en movimiento.

---

### Cambio 3 — Multijugador: Visibilidad de jugadores, Party (Grupo) y Batalla/Duelo (PvP)
- **Servidor WebSocket (`server.ts`)**:
  - Gestión completa en tiempo real por mapa (`pvpPlayers`, `socketToPlayerId`, `broadcastMap`, `toPublicPlayer`):
    - Al recibir `join`, envía la lista de jugadores presentes en el mapa (`map_snapshot`) y difunde `player_joined` al resto; reenvía actualizaciones frecuentes de posición, yaw, animación (`anim`), apariencia completa (`appearance`, montura, alas, arma, etc.), HP/MP/SP y estado de muerte (`player_state` / `player_update`).
    - **Sistema de Grupo (Party)**: estructuras `ServerParty`, `ServerPendingPartyInvite` y handlers para `party_invite`, `party_response`, `party_leave`, `party_kick`, `party_chat`, emitiendo `party_invite`, `party_state` (con HP/nivel/clase/líder sincronizados vía `buildPartyPayload` y `broadcastPartyState`) y `party_error`.
    - **Sistema de Duelo / PvP**: estructuras `ServerPendingInvite`, `ServerActiveDuel`, countdown, `duel_invite`, `duel_response`, `duel_forfeit`, ataque/daño validado en servidor (`pvp_attack` / `duel_damage` / `duel_end`) y restauración automática de duelistas al finalizar (`2400 ms`).
- **Cliente de red (`src/net/pvpClient.ts` y `src/types/pvp.ts`)**:
  - Métodos públicos `sendPartyInvite`, `sendPartyResponse`, `sendPartyLeave`, `sendPartyKick`, `sendPartyChat`, `sendDuelInvite`, `sendDuelResponse`, `sendDuelForfeit` y reenvío de estados/animaciones/apariencia.
- **Renderizado 3D de jugadores remotos e interacción UI (`src/game/ShaiyaWorldCanvas.tsx`, `src/App.tsx`, `src/components/PlayerHudFrame.tsx`, `src/components/GameWindows.tsx`)**:
  - Sincronización de entidades 3D de `remotePlayers` en `ShaiyaWorldCanvas.tsx` (carga del modelo `.CHR`, armadura, arma, escudo, alas, montura y selección por toque en pantalla o lista).
  - Ventanas y tarjetas en `App.tsx`: lista de jugadores en el mapa (`world.playersTitle`), botones **Invitar a Grupo** / **Retar a Duelo** al seleccionar un jugador en el HUD objetivo, modales entrantes de invitación a grupo y duelo, barra de grupo con miembros en vivo, y chat de grupo.

---

### Cambio 4 — Sistema Multiidioma Completo (Español / Inglés / Rumano)
- **Módulos creados (`src/i18n/`)**:
  - `src/i18n/types.ts`: define `AppLanguage = 'es' | 'en' | 'ro'`.
  - `src/i18n/I18nContext.tsx`: proveedor `I18nProvider` + hook `useI18n()` con persistencia en `localStorage` (`shaiya_language_v1`) y función `t(key, vars)` / `formatUiText(lang, key, vars)`.
  - `src/i18n/uiStrings.ts`: diccionario completo de claves de interfaz, menús, ventanas, combate, party, duelos, tienda/Mall, opciones y mensajes del sistema en **`es`**, **`en`** y **`ro`**.
  - `src/i18n/gameEntities.ts`: traductores dinámicos (`translateMapName`, `translateNpcName`, `translateMobName`, `translateQuestTitle`, `translateQuestDescription`, `translateItemName`, `translateSkillName`, etc.) para que nombres de mapas, NPCs, enemigos, misiones, habilidades y objetos se traduzcan al instante al cambiar idioma.
- **Integración global**:
  - Envuelve la app en `src/main.tsx` (`<I18nProvider>`).
  - Selector de idioma en la ventana de **Opciones** (`src/components/GameWindows.tsx`: botones Español / English / Română).
  - Aplicado en `src/App.tsx`, `StartupScreens.tsx`, `NpcPortalModals.tsx`, `HudStatusBars.tsx`, `PlayerHudFrame.tsx`, `BottomMenuDock.tsx`, `SkillHotbar.tsx`, `ChatPanel.tsx`, `MinimapWidget.tsx`, `TouchOverlay.tsx` y `PWAInstallButton.tsx`.

---

### Cambio 5 — `hideHead: true` por defecto para `.GLB` + Animación lenta en monturas durante `Walk`
- **Ocultar cuerpo/cabeza por defecto en `.GLB`**:
  - `src/shaiya/glbCostumeStore.ts`:
    - `saveCustomGlbFile(file)` crea el registro con `hideHead: true` (y `hideBaseArmor: true`).
    - `listCustomGlbCostumes()` ejecuta una **migración única** controlada por `localStorage` (`shaiya_glb_hidehead_default_v1`) que actualiza a `hideHead: true` cualquier `.GLB` guardado previamente en IndexedDB.
  - `src/components/GameWindows.tsx`: el botón **Restablecer** del panel `.GLB` también deja `hideHead: true`.
- **Monturas en modo `Walk`**:
  - `src/game/ShaiyaWorldCanvas.tsx`:
    - Cuando el personaje está montado y se mueve en modo `Walk` (`isWalkingPace`), la montura reproduce su clip de carrera/galope **`RUN_`** (en lugar de `WALK`/`VIDL` que dejaban ciertas monturas congeladas) con el tiempo multiplicado por **`0.56`** (`mountAnimTime = isWalkingPace ? walkTime * 0.56 : walkTime`), el jinete usa **`VRUN`** también a `0.56x`, las pisadas/partículas de montaje usan `paceTime = walkTime * 0.56`, y las alas baten a tasa reducida (`0.72`).

---

## Parte 2 — FIX de Postura de Piernas en Monturas (Personajes Shaiya + `.GLB`)

### Qué causaba que una pierna se viera estirada o metida dentro del caballo
Al inspeccionar directamente los 8 archivos binarios de personajes (`public/shaiya/character_*.bin`) y las rotaciones aplicadas al montar (`VIDL` y `VRUN`), se detectaron **cuatro fallos reales**:

1. **`character_elwr.bin` (Elfa Femenina)**: en `VIDL`, el hueso de la rodilla derecha (`b53`) tiene **0 keyframes de rotación** (`rotF[53].length === 0`), por lo que hereda `qBind` recto mientras el muslo (`b52`) gira hacia adelante. Resultado: la pierna derecha queda **completamente estirada en horizontal (`y = +0.09`, `z = -0.86`, solo 28° de flexión)** por encima del cuello del caballo; y en `VRUN` el muslo derecho apunta hacia el centro (`x = 0.00`), atravesando el cuerpo de la montura.
2. **`character_demf.bin` y `character_demr.bin`**: el hueso de la rodilla derecha (`b29`) tiene **0 keyframes de rotación** (`rotF[29].length === 0`) **tanto en `VIDL` como en `VRUN`**, dejando la pierna derecha rígida/estirada hacia un costado (`x = +0.86`, apenas 19°–24° de flexión) mientras la pierna izquierda sí dobla (`59°`).
3. **`character_viwr.bin` (y en menor medida `vimm`, `humm`, `humf`)**: la pierna derecha queda comprimida hacia adentro (`ankle x = +0.09..+0.20`), metiéndose dentro del torso del caballo (`ancho ±0.25..0.33`).
4. **Retargeting `.GLB` (`src/shaiya/glbCostumeLoader.ts`)**:
   - Como `GlbCostumeInstance` lee `chrEntity.getWorldMatrices()`, cualquier pierna estirada o comprimida en `VIDL`/`VRUN` del `.CHR` deformaba exactamente igual al personaje `.GLB`.
   - Además, huesos auxiliares como `ThighTwist`, `Leg_Roll`, `Helper`, `Skirt_Leg`, `IK`, etc., coincidían con subcadenas (`thigh`, `leg`, `shin`) en `parseGlbBoneRoleHint`, causando doble rotación en extremidades de rigs Mixamo/Blender/UE/VRoid.
   - Y en `updateFromChr`, cuando `VRUN` desplazaba la pelvis `b1` a `y ≈ 0` (como ocurre en `humm`, `vimm`, `viwr`), multiplicar ese salto de origen (`-rig.pelvisY`) por `pelvisHeightScale` provocaba hundimiento o flotación del `.GLB` sobre la silla respecto a `VIDL`.

### Cómo se implementó el Fix y dónde quedó
1. **`src/shaiya/chrLoader.ts` (dentro de `loadChrModel`, bloque `if (isPlayableChar && boneCount > 1)`)**:
   - Detecta automáticamente las dos cadenas de pierna (`children[1]` con longitud ≥ 4 y hoja con `y < 0.25` en `IDLE`) y calcula sus ejes locales reales desde la pose limpia de pie (`IDLE`).
   - Recorre todos los frames de **`VIDL`** y **`VRUN`**, alineando la orientación a la pelvis actual de cada frame (`yawRide`), y resuelve en 3 pasos exactos por cuaterniones (`THREE.Quaternion.setFromUnitVectors` preservando el roll anatómico sin torcer los pies) las rotaciones locales `[thigh, knee, ankle]` para **ambas piernas**:
     - Muslo (`dThighPF`): abierto simétricamente hacia afuera y adelante (`(s * 0.25, -0.225, -0.28)`).
     - Pantorrilla (`dShinPF`): bajando doblada (~68° en rodilla) hacia el estribo (`(s * 0.05, -0.40, +0.13)`), con separación lateral limpia fuera del torso de caballos/unicornios/panteras/lobos.
     - Pie/tobillo (`dFootPF`): apuntando hacia adelante y ligeramente hacia afuera (`(s * 0.24, -0.15, -0.96)`), evitando punteras apuntando al suelo o pies cruzados.
     - En `VRUN` añade una flexión sinusoidal suave (`±0.035`) sincronizada al ciclo del clip.
   - Como escribe directamente en `clip.rotF` de `VIDL` y `VRUN` al cargar el personaje, corrige automáticamente:
     - Todos los personajes nativos de Shaiya (en mundo 3D y en el pedestal de selección).
     - Todos los trajes `.GLB` tanto en modo `'retarget'` como en modo `'shaiyaSkin'`.
2. **`src/shaiya/glbCostumeLoader.ts`**:
   - **`parseGlbBoneRoleHint`**: excluye huesos auxiliares (`twist`, `roll`, `helper`, `corrective`, `skirt`, `cape`, `cloth`, `coat`, `robe`, `ribbon`, `tail`, `wing`, `pole`, `target`, `ctrl`, `control`, `ik`).
   - **`resolveRoleMappingInNormSpace`**: impide que dos huesos distintos se asignen al mismo rol de extremidad (solo permite múltiples huesos en `spine`), evitando doble rotación en piernas/brazos.
   - **`GlbCostumeInstance.updateFromChr`**: mantiene `dy` 1:1 con `computeMountRiderPlacement` cuando `tmpVec3A.y < rt.rig.pelvisY * 0.45` (animaciones `VRUN`/`VIDL` con pelvis en origen `0`), evitando que modelos `.GLB` altos o bajos se hundan o floten en la montura al alternar entre parado (`VIDL`) y galope (`VRUN`).

---

## Cambio 11 — Fix de distorsión en Alas de Realeza (`wings_realeza.bin`)

### Causa raíz del bug
- Al inspeccionar `public/shaiya/wings_realeza.bin` (`CHR1`), la malla `.3DC` (`2269` vértices, `8682` índices) usa **30 huesos reales** (`b0..b29`: raíz `b2` ala derecha con 3 ramas `b3..b6`, `b7..b11`, `b12..b15`; raíz `b16` ala izquierda con 3 ramas `b17..b21`, `b22..b25`, `b26..b29`).
- Sin embargo, el esqueleto y animación `.ANI` empaquetados dentro del binario correspondían a **otro modelo de 40 huesos** con 4 ramas por ala, donde `b16..b20` era la pluma inferior derecha (`x = +0.27, y = -1.61`) en lugar de la raíz del ala izquierda (`x = -0.12, y = 0.00`).
- Al multiplicar `world[b] * invBind[b]`, los vértices de cada rama saltaban a posiciones incompatibles (`error bind = 1.954`, aristas de triángulo estiradas de `0.298 m` hasta **`2.673 m`**, destruyendo la geometría).

### Solución aplicada (`public/shaiya/wings_realeza.bin`)
- Se reconstruyó el esqueleto exacto de **30 huesos** (`b0..b29`) invirtiendo directamente las matrices `invBind[0..29]` de la malla `.3DC` con su jerarquía padre-hijo real (`localBind = inv(worldBind[parent]) * worldBind[b]`).
- Se generó un clip `IDLE` limpio (`0..80` frames) con aleteo simétrico en ambas raíces (`b2` derecha y `b16` izquierda, eje local `Z`/`Y`) y ondulación progresiva suave en las cadenas de plumas, manteniendo la textura original intacta (`131082 B`) y la arista máxima verificada en **`0.2999 m`** en todos los frames (`0` distorsión).

---

## Cambio 12 — Fix de timeout `0x104` al morir, volver al menú y elegir "Entrar al Mundo"

### Causa raíz del bug
1. **`handleExitToCharacterSelect` (`src/App.tsx`)**: al regresar al selector desde el menú (`GameWindows` / `BottomMenuDock`), no notificaba a `ps_game` (`OP_CHAR_RETURN_SELECT = 0x0107`) ni limpiaba `playerDead`. El servidor mantenía el socket en estado `IN_GAME`, por lo que al pulsar **"Entrar al Mundo" (`0x0104`)** el servidor ignoraba `0x0104` y expiraba con `"El servidor no respondió a 0x104 a tiempo"`.
2. **Transición `0x0107` tras morir o en modo Ultimate (`src/net/shaiyaClient.ts` y `src/App.tsx`)**: `sendUltimateReturnToCharSelect()` enviaba `0x0107` sin esperar confirmación ni gestionar el temporizador de desconexión/estado muerto de `ps_game` (muchos servidores `ps_game` aplican 10s de espera o bloquean `0x0107` en estado muerto/combate). Si el jugador pulsaba "Entrar al Mundo" antes o si el canal `game` quedaba desincronizado, `0x0104` fallaba por timeout.
3. Además, `applyCharacterToPlayer` y `onDisconnected` no mantenían sincronizados `playerDead` ni `networkModeRef.current`.

### Solución aplicada
1. **`src/net/shaiyaClient.ts`**:
   - Rastreo explícito de fase (`worldPhase`: `'disconnected' | 'char_select' | 'returning_to_select' | 'in_world'`) y credenciales activas en memoria para recuperación limpia de sesión.
   - Nuevo método **`returnToCharacterSelect(wasDead)`**: envía `0x0107` y espera brevemente (`0x0107` / `0x0101`); si `ps_game` no devuelve al selector a tiempo (ej. bloqueo por muerte o delay de 10s), ejecuta **`reconnectToCharacterSelect()`** cerrando el socket en mundo y reabriendo la sesión directamente en `USER_STATE_CHARACTER_SELECT` sin mostrar falsos errores de desconexión.
   - Protección en `handleGameAsyncPacket` para no confundir paquetes `0x0107` fuera de handshake con `OP_GAME_XOR_KEY_2`.
   - En **`enterWorld(...)`**: espera cualquier retorno al selector pendiente, refresca la sesión si `worldPhase` quedó en `'in_world'`/`'disconnected'`, amplía la espera a `7500 ms` aceptando `OP_CHAR_SELECT` (`0x0104`) u `OP_CHAR_DETAILS` (`0x0105`), y realiza un reintento automático tras refrescar sesión si `0x0104` expirase una primera vez.
2. **`src/App.tsx`**:
   - **`handleExitToCharacterSelect`**: limpia `playerDead` y llama a `shaiyaClient.returnToCharacterSelect(wasDead)` siempre que haya sesión online (tanto desde el menú de opciones/dock como desde el botón de muerte en modo Ultimate).
   - **`applyCharacterToPlayer` / `onEnterWorld` / `onDisconnected`**: resetean `playerDead = false` al entrar al mundo y mantienen sincronizado `networkModeRef.current` con `shaiyaClient.hasActiveSession`.

---

## Cambio 13 — Fix de los 3 pets Mini (`Mini Nordein`, `Mini Vail Mago`, `Mini Vail Guerrero`)

### Causa raíz del bug
1. **Matrices `bindM` en espacio mundial en lugar de local (`public/shaiya/pet_m_121.bin`, `pet_m_122.bin`, `pet_m_123.bin`)**:
   - Los 3 binarios tenían escrita la matriz de mundo `inv(invBind[b])` dentro de la cabecera local `bindM[b]` de cada hueso. Al multiplicar `bindWorld[parent] * bindM[b]` en `chrLoader.ts`, todos los huesos sin clave explícita en los clips acumulaban traslaciones y rotaciones de sus padres (`maxBindErr` de `2.78` a `5.64 m`), estirando y distorsionando la malla **`4.79x`–`8.15x`**.
2. **`Mini Vail Guerrero` (`pet_m_123.bin`) clavado de cabeza al correr (`RUN_`)**:
   - En el clip `RUN_`, el hueso raíz `b0` tenía una rotación de `-90°` en el eje `X` mundial (`headPos.y = -0.71` bajo tierra y cola a `+2.99 m`).
3. **Hueso hoja sin uso `b72` en `Mini Nordein` (`pet_m_121.bin`)**:
   - Tenía `boneCount = 73` aunque ningún vértice ni padre usaba el hueso `72` (`maxIdx = 71`), forzando el shader de `144` huesos (`576` vec4 uniforms) en GPUs móviles.

### Solución aplicada
- **`public/shaiya/pet_m_121.bin` (`Pet: Mini Nordein`)**: recalculado `bindM[b] = invBind[parent] * inv(invBind[b])` a espacio local y recortado el hueso hoja sin uso `b72` (`73 -> 72` huesos); verificado en `IDLE`, `WALK`, `RUN_`, `BR__` (`maxBindErr = 0`, `worstRatio <= 1.19`, `y = [-0.15..1.95]`).
- **`public/shaiya/pet_m_122.bin` (`Pet: Mini Vail Mago`)**: recalculado `bindM[b]` a espacio local en los `37` huesos; verificado en todos los clips (`maxBindErr = 0`, `worstRatio <= 1.31`, `y = [-0.05..1.94]`).
- **`public/shaiya/pet_m_123.bin` (`Pet: Mini Vail Guerrero`)**: recalculado `bindM[b]` a espacio local (`40` huesos) y aplicada rotación `+90° X` a los keyframes `b0` de `RUN_` para que corra horizontal sobre sus 4 patas (`maxBindErr = 0`, `worstRatio <= 1.12`, `RUN_ y = [0.00..1.81]`).
- **`src/shaiya/chrLoader.ts`**: añadido detector automático que corrige en carga cualquier otro binario `CHR1` (p. ej. `pet_m_104`, `107`, `108`, `109`) cuya cabecera `bindM` contenga matrices mundiales `inv(invBind)` en vez de locales.

---

## Cambio 14 — Multijugador Global entre Mapas, Teletransporte `Ir junto`, Grupo (7), Alianza (30) y Arenas PvP

- **Visibilidad global entre mapas y teletransporte (`server.ts`, `src/net/pvpClient.ts`, `src/types/pvp.ts`, `src/App.tsx`)**:
  - El servidor mantiene la lista de jugadores conectados en todos los mapas y la comparte con el panel de jugadores (`world.playersTitle`), diferenciando los del mapa actual y los de otros mapas.
  - Botón **Ir junto** en `src/App.tsx` para teletransportarse junto a un jugador remoto (cambiando de mapa si está en otra zona).
- **Grupo (7 miembros) y Alianza (30 miembros) (`server.ts`, `src/App.tsx`)**:
  - Soporte para promover/degradar entre Grupo (`party`, hasta 7 jugadores) y Alianza (`alliance`, hasta 30 jugadores) mediante `party_promote_alliance` y acciones de líder.
  - Curación compartida entre aliados/miembros, experiencia compartida (`party_kill_share`), barra de miembros en vivo y chat de grupo/alianza.
- **Invitaciones con temporizador y cancelación + Arenas PvP (`server.ts`, `src/App.tsx`, `src/types/shaiya.ts`)**:
  - Invitaciones de grupo y duelo con temporizador de 30 segundos y opción de cancelar invitaciones pendientes.
  - Combate PvP habilitado entre facciones opuestas en mundo abierto y en modo todos contra todos dentro de las **Arenas PvP** (`FREE_PVP_ARENA_MAPS`: mapas `25, 39, 40, 50, 60`, validado con `isFreePvpArenaMap(activeMapId)` tanto en cliente como en servidor).

---

## Cambio 15 — Corrección de Clases, Género (`Hombre`/`Mujer`), Armaduras, Armas y Habilidades

- **Preservación estricta de prefijos por arquetipo (`src/net/shaiyaClient.ts`)**:
  - `resolvePrefixForSex(basePrefix, _sex)` devuelve `basePrefix` sin intercambiar `humf`↔`humm`, `demf`↔`demr`, `elwr`↔`elmm` ni `viwr`↔`vimm`.
  - `serverTupleToOption(family, job, factionFallback, sex)` empareja por `(family, job, nativeSex)` evitando cruzar mallas o roles entre clases (por ejemplo Luchador con Curandero).
- **Tuplas oficiales `ps_game`, equipamiento inicial y descripciones (`src/types/shaiya.ts`, `src/i18n/gameEntities.ts`, `src/components/PlayerHudFrame.tsx`)**:
  - Ajustadas las 12 clases jugables (Luz: Luchador `humf`, Defensor `humf`, Ranger `elwr`, Arquero `elwr`, Mago `elmm`, Curandero `humm`; Furia: Guerrero `demf`, Guardián `demf`, Asesino `viwr` con dagas duales Nv.20, Cazador `demr`, Pagano `vimm` con `Tormenta`, Oráculo `vimm` con Báculo Lunar Nv.10 y `Orbe Lunar`).
  - Corregido `CLASS_DESC_MAP` en `src/i18n/gameEntities.ts` y la detección de raza Vail en `src/components/PlayerHudFrame.tsx`.
- **Sincronización de género en creación y curación de cuentas guardadas (`src/components/StartupScreens.tsx`, `src/App.tsx`)**:
  - En `StartupScreens.tsx`, el selector de género `Hombre (0)` / `Mujer (1)` sincroniza automáticamente una clase compatible y muestra indicadores claros `♂` / `♀`.
  - `loadStoredAccount()` y `applyCharacterToPlayer()` en `src/App.tsx` reparan personajes guardados previamente que tuvieran prefijos o armas desajustadas.

---

## Cambio 16 — Acceso Directo a Modo Local (`Sin conexión`) en Pantalla de Inicio

- **`src/components/StartupScreens.tsx`**:
  - El botón **`Entrar en Modo Local (Sin conexión)`** (y sus traducciones `Enter Local Mode (Offline)` / `Intră în Mod Local (Offline)`) permanece visible y utilizable desde el primer momento en la pantalla de login, sin requerir un intento fallido previo contra una IP/servidor remoto.

---

## Cambio 17 — Visibilidad Online `ps_game`, Comandos GM Reales, Alianzas, Combate Cuerpo a Cuerpo y EXP Multinivel

- **Visibilidad real de jugadores remotos en `ps_game` (`src/net/shaiyaClient.ts`, `src/App.tsx`)**:
  - Parseo e integración de paquetes `ps_game` en tiempo real: entrada/salida de vista (`0x0201`/`0x0303` `USER_CHAR_ENTER`), salida (`0x0202`), movimiento (`0x0501`), ataque (`0x0502`), muerte/resurrección (`0x0508`/`0x050B`), actualización HP/MP/SP (`0x0517`/`0x0521`/`0x0526`) y cambio de mapa (`0x0207`). Sincroniza tanto por canal TCP `ps_game` como por el servidor WebSocket multijugador (`/ws/pvp` en `server.ts`).
- **Comandos GM con efecto real (`src/App.tsx`, `src/net/shaiyaClient.ts`, `src/net/pvpClient.ts`, `server.ts`)**:
  - Soporte en chat para `/gmhelp`, `/xset <stat> <valor>`, `/xgetitem <type> <typeId> [cant]`, `/cmove <mapId> [x z]`, `/bmove <jugador> [mapId x z]`, `/xcure [jugador]`, `/asummon <jugador>`, `/xcall <1|2>`, `/notice`, `/gmnotice`, `/pvpon`, `/pvpoff`, `/watch`, `/cwatch`, `/kick`, `/xbancan`, `/xban`, `/akick`, `/abancan`, `/aban`, `/quiry`, ejecutando paquetes `ps_game` (`0xF7xx–0xFAxx`) en modo online y efectos reales inmediatos en el estado local/WebSocket.
- **Invitación directa a Alianza (`src/App.tsx`, `src/net/pvpClient.ts`, `server.ts`)**:
  - Botones **`+ Alianza`** en el TargetFrame y en la lista de jugadores conectados (mismo mapa y otros mapas), además de los comandos de chat `/alianza <jugador>`, `/alliance <jugador>`, `/grupo <jugador>` y `/party <jugador>`.
- **Combate cuerpo a cuerpo fluido, EXP real y subida de nivel (`src/App.tsx`, `src/game/ShaiyaWorldCanvas.tsx`)**:
  - Ventana de combo cuerpo a cuerpo extendida (`comboWindow = 1.45s`) con animación `IN_sa_slash` y respuesta inmediata de impacto tanto con clic/tecla como con botón táctil `Atacar`.
  - Al derrotar mobs se otorga EXP escalada, con bucle de subida automática de múltiples niveles (hasta Nv.80), incremento automático de stats base y puntos libres de atributo/habilidad (`statPoints` / `skillPoints`) y restauración completa de HP/MP/SP.

---

## Cambio 18 — Botón de Auto-Ataque Inteligente con Secuencia de Skills, Curación, Pociones y Auto-Buffs

- **Controles rápidos en pantalla (`src/components/TouchOverlay.tsx`, `src/App.tsx`, tecla `F`)**:
  - Nuevo control **`AutoCombatToggleControl`** junto a `Montura ON/OFF`: botón **`Auto ON/OFF`** con indicador en tiempo real del estado actual (`Cazando`, `Curando`, `Buff`, `Manual`, `Buscando`, etc.) y botón engranaje **`⚙`** para abrir el configurador al instante.
- **Configurador de Secuencia de Combate y Curación (`src/components/AutoCombatModal.tsx`, `src/types/shaiya.ts`)**:
  - Pestaña **Combate**: secuencia ordenada (`1 → N`, hasta 8 ranuras) con reordenación (`▲`/`▼`), botón **`Auto-Rellenar`**, **`Limpiar`** y opción de respaldo con ataque básico mientras las skills están en recarga.
  - Pestaña **Curación, Buffs y Caza**: secuencia ordenada de skills de curación (`healSkillIds`) con umbral de HP (`25%–90%`), auto-pociones de HP `[Z]` y MP `[X]` con umbral independiente, auto-buffs seguros sin duplicación de stats (`90s`), radio de búsqueda (`15m/25m/35m/50m`), auto-objetivo tras matar y opción de **Ancla** para volver al punto de origen cuando no haya enemigos.
- **Motor inteligente sin desperdicio de MP/Cooldowns (`src/game/ShaiyaWorldCanvas.tsx`, `src/App.tsx`)**:
  - Persiste la configuración por clase en `localStorage` (`shaiya_auto_combat_v1`).
  - Salta automáticamente cualquier skill en cooldown o sin MP/SP, cede prioridad si el jugador mueve manualmente el joystick o `WASD`, y previene el apilamiento infinito de stats en auto-buffs.

---

## Cambio 19 — Reubicación del Auto-Ataque, Barra de Skills Compacta/Movible/Vertical (20 slots) y Estructuras/Texturas Reales en Mapas Inventados (Mapa 59 y demás)

- **Botón de Auto-Ataque reposicionado (`src/App.tsx`)**:
  - Movido `AutoCombatToggleControl` (`Auto ON/OFF` + `⚙`) a la columna superior derecha del HUD, **justo debajo del Minimapa y su fila de botones** (`Jugadores`, `Mapa / Portales`, `Río/Beika`) y **por encima del botón `Montura`** (inferior derecha).
- **Barra de Skills compacta, de 20 ranuras, movible y orientable (`src/components/SkillHotbar.tsx`, `src/components/GameWindows.tsx`, `src/i18n/uiStrings.ts`, `src/App.tsx`)**:
  - Ranuras más compactas (`20px–27px`) con modo **20 ranuras (`10`/`20`)** en doble fila o doble columna + pociones rápidas `Z`/`X`.
  - Arrastrable libremente por pantalla mediante su grip (`GripVertical`/`GripHorizontal`, doble clic para reacoplar), botón de **rotación Horizontal ↔ Vertical**, botón **Bloquear/Desbloquear** posición y **clic derecho** para limpiar una ranura.
  - Persistencia en `localStorage` (`shaiya_hotbar_layout_v1`), atajo teclado `0` para la ranura 10 y selector `#1–#20` (`+Barra`) en cada habilidad dentro de la ventana de Habilidades `[K]`.
- **Texturas reales Shaiya y arquitectura auténtica en mapas sin `.bin` (`src/shaiya/shaiyaFallbackTextures.ts`, `src/shaiya/terrainLoader.ts`, `src/shaiya/dungeonLoader.ts`, `src/shaiya/objectLoader.ts`, `src/game/ShaiyaWorldCanvas.tsx`)**:
  - Nuevo extractor **`src/shaiya/shaiyaFallbackTextures.ts`**: decodifica e instancia texturas reales `STX1` (`terrain_tex_<id>.bin`), `DUN1` (`dungeon_<id>.bin`) y props 3D reales `OBJ2` (`objects2_<id>.bin`).
  - **Mapa 59 (`Jardín de la Diosa (Luz)`) / 61 / 34 (`dungeonLoader.ts`)**: santuario completo con terreno esculpido de 64×64, borde de acantilados rocosos, texturas reales de hierba/mármol/templo/oro, canal circular reflectante con 4 puentes arqueados y faroles, templo de 3 niveles con 4 escalinatas caminables y rotonda de 12 pilares + obelisco de Etain, 4 puertas de portal en las coordenadas reales de Mapa 59 y árboles/linternas reales Shaiya.
  - **Resto de mapas inventados y Mapa 75 `Pantanasa`**: alias reales para zonas de batalla (`102→18`, `103→30`, `74→50`), terrenos procedurales con shader `STX1` real multicapa (`terrainLoader.ts`), mazmorras en cruz multicámara con texturas `DUN1` temáticas por bioma (`dungeonLoader.ts`) y dispersión de props `OBJ2` reales en campo (`objectLoader.ts`, incluyendo Mapa 75).

---

## Parte 3 — Diagnóstico de pérdida de archivos tras restauración de snapshot y Punto de Control Verificado (2026-12-13)

### Causa raíz de los errores de compilación previos
- Tras restaurar snapshots automáticos de la plataforma (`2026-12-12T11:26:55Z` y `2026-12-12T13:51:30Z`), el entorno conservó los archivos modificados más recientes, pero dejó fuera del workspace varios módulos originales necesarios (`src/audio/sfx.ts`, `src/hooks/usePWAInstall.ts`, `src/i18n/types.ts`, `src/components/BottomMenuDock.tsx`, `CharacterPedestalPreview.tsx`, `ChatPanel.tsx`, `HudStatusBars.tsx`, `PWAInstallButton.tsx`, `SkillHotbar.tsx`, `SkillIconSvg.tsx`, `TouchOverlay.tsx`, `src/net/shaiyaCrypto.ts`, `shaiyaLog.ts`, `shaiyaTransport.ts` y 16 módulos de `src/shaiya/*`), además de 253 ficheros binarios en `public/shaiya/`.

### Estado del Punto de Control Actual (Verificado el 2026-12-13)
- **Módulos en `src/`**: **50 archivos** completos (**0 archivos de 0 bytes**):
  - Raíz `src/`: `App.tsx`, `main.tsx`, `index.css`.
  - `src/audio/`: `sfx.ts`.
  - `src/components/`: `AutoCombatModal.tsx`, `BottomMenuDock.tsx`, `CharacterPedestalPreview.tsx`, `ChatPanel.tsx`, `GameWindows.tsx`, `HudStatusBars.tsx`, `MinimapWidget.tsx`, `NpcPortalModals.tsx`, `PWAInstallButton.tsx`, `PlayerHudFrame.tsx`, `SkillHotbar.tsx`, `SkillIconSvg.tsx`, `StartupScreens.tsx`, `TouchOverlay.tsx`.
  - `src/game/`: `ShaiyaWorldCanvas.tsx`.
  - `src/hooks/`: `usePWAInstall.ts`.
  - `src/i18n/`: `I18nContext.tsx`, `gameEntities.ts`, `types.ts`, `uiStrings.ts`.
  - `src/net/`: `pvpClient.ts`, `shaiyaClient.ts`, `shaiyaConfig.ts`, `shaiyaCrypto.ts`, `shaiyaLog.ts`, `shaiyaTransport.ts`.
  - `src/shaiya/`: `binUtils.ts`, `chrLoader.ts`, `cosmetics3d.ts`, `cosmeticsCatalog.ts`, `dungeonLoader.ts`, `effectLoader.ts`, `eftPlayer.ts`, `gatekeeperData.ts`, `glbCostumeLoader.ts`, `glbCostumeStore.ts`, `iconSheets.ts`, `npcPortalData.ts`, `objectLoader.ts`, `productListCatalog.ts`, `shaiyaFallbackTextures.ts`, `spawnLoader.ts`, `terrainLoader.ts`, `worldCatalogData.ts` (18 archivos).
  - `src/types/`: `pvp.ts`, `shaiya.ts`.
- **Recursos y proyecto Android**:
  - `public/shaiya/`: **3.228 archivos** completos.
  - `android/`: **55 archivos** completos + `capacitor.config.ts` (`com.shaiya.jeclanmobile`, `@capacitor/core@^8.6.3`, `@capacitor/cli@^8.6.3`, `@capacitor/android@^8.6.3`) + `.github/workflows/android-apk.yml`.
- **Documento Maestro de Reconstrucción Total desde 0**:
  - Ver `/DOCUMENTO_MAESTRO_RECONSTRUCCION_TOTAL.txt` con el detalle de cada cambio (1–19), catálogo completo de UI/posiciones/trajes/GLB/mapas y el **código fuente íntegro y verbatim** del proyecto Android/Capacitor APK + aplicación Web/Servidor.
- **Verificación técnica**:
  - `npm run lint` (`tsc --noEmit`): **correcto (0 errores)**.
  - `npm run build` (`vite build`): **correcto (compilado sin errores)**.

---

## Parte 4 — Comandos para compilar Web y APK Android

```bash
# 1. Validar TypeScript y construir bundle web
npm run lint
npm run build

# 2. Sincronizar dist/ y plugins con el proyecto Android
npm run android:sync

# 3. Generar APK Debug (android/app/build/outputs/apk/debug/app-debug.apk)
npm run android:apk
```
*(En GitHub Actions también se genera automáticamente mediante `.github/workflows/android-apk.yml`).*


