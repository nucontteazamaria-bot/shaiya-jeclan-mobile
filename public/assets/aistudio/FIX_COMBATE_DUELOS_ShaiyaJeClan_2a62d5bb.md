# FIX DE COMBATE / DUELOS - Shaiya JeClan Mobile

Proyecto: D:\shaiya-jeclan-mobile
Archivo modificado: src\net\shaiyaClient.ts
Copia del original: D:\shaiya-jeclan-mobile\_backup_duelo_ps_game\shaiyaClient.ts.bak_17dic
Notas del proyecto: D:\shaiya-jeclan-mobile\GUIA_MUERTES_Y_DUELOS_PS_GAME.md
Fecha: 17-dic-2026

Estado: SOLO CODIGO. No se ha compilado ni instalado el APK. Probado en modo web (Chrome) en S200 y Power Armor 13.

---------------------------------------------------------------
## 1. Hallazgos en ps_game.exe (solo analisis)

- El duelo real de ps_game usa la familia 0x2401-0x240C, no los opcodes 0x021C-0x0220 (que son "montar acompanante").
  - 0x2401 invita, 0x2402 responde, 0x2403 cuenta atras, 0x2405 resultado, 0x2406 cancela,
    0x2407 ventana de apuesta, 0x2408 duelo abortado, 0x2409 "listo", 0x240A-0x240C apuestas de objetos/oro.
- Las muertes PvP ya las guarda el servidor: Kill al atacante, Death al muerto.
  En duelo suma Victoria/Derrota (campos propios).
- Las muertes por mob NO suman a Death; solo emiten un registro 0x301 (destino sin confirmar).
- El canal WebSocket de server.ts (pvp-ws) no toca la base de datos: los duelos por ahi no se registran.
- La base de datos esta en 100.100.143.4; no se ha podido comprobar que se guarden Death/Victoria/Derrota.

---------------------------------------------------------------
## 2. Fixes aplicados en shaiyaClient.ts

### Fix 1 - Opcodes del duelo
La app usaba los opcodes de montura. Ahora usa 0x2401-0x2409
(OP_DUEL_INVITE, RESPONSE, START, RESULT, END, WINDOW, ABORT, READY).

### Fix 2 - Respuesta a la invitacion invertida
El servidor entiende 1 = aceptar, 0 = rechazar. La app mandaba lo contrario.

### Fix 3 - Rechazos
Si el servidor rechaza la invitacion (codigos 0, 2 o 4), la app muestra "rechazado".

### Fix 4 - "Listo" (0x2409) desde AMBOS jugadores  <-- el ultimo, hallado en la prueba real
Sintoma: la invitacion llegaba y se podia aceptar, pero ~1 s despues el servidor abria y abortaba
el duelo (0x2408 con codigo 2 al retador y 3 al retado).
Causa: solo el retador enviaba 0x2409 (al recibir 0x2402 code=1). El retado nunca lo enviaba,
y el servidor no inicia la cuenta atras hasta que los dos estan listos.
Cambio:
  - En el handler de OP_DUEL_WINDOW (0x2407) se llama a sendDuelReady() en los dos lados.
  - Se quito sendDuelReady() de la rama code===1 de 0x2402 para no enviarlo dos veces.

---------------------------------------------------------------
## 3. Reglas del servidor que la app debe cumplir

- Bando: mismo bando, o bandos distintos solo en los mapas 39 y 40.
- Trade: ninguno de los dos con un trade abierto.
- La invitacion caduca a los 10 s.

---------------------------------------------------------------
## 4. Como probar (modo web)

1. Servidor de desarrollo:  cd /d D:\shaiya-jeclan-mobile && npm run dev   (puerto 3000)
2. adb reverse tcp:3000 tcp:3000 en cada movil y abrir http://localhost:3000 en Chrome.
3. Entrar con cuentas distintas (ej. ovi y morg, contrasena 1). Del mismo bando.
4. Invitar a duelo desde uno y aceptar en el otro.
5. Lo esperado en los logs (getJsLogsText, via DevTools):
   0x2401 -> 0x2402 code=1 -> 0x2407 -> 0x2409 (ambos) -> 0x2403 (cuenta atras 5 s) -> 0x2405 al morir uno.

Nota: con dos cuentas distintas, los dos moviles en modo web NO se expulsan entre si.

---------------------------------------------------------------
## 5. Pendiente

- Confirmar con los dos "listo" que llega 0x2403 y luego 0x2405 (la prueba esta por hacer tras el Fix 4).
- Significado exacto de los codigos de 0x2408 (2 y 3): no confirmado.
- Apuestas de objetos/oro (0x240A-0x240C): no implementadas.
- El mensaje "el duelo ha comenzado" sale al empezar la cuenta atras, no al terminar.
- El que acepta ve "Duelo activo" de forma local antes de la confirmacion del servidor (0x2403).
- Confirmar en la BD del servidor que se guardan Death, Victoria y Derrota.
- Muertes por mob: opcion de parchear ps_game.exe (habria que desplegarlo en el servidor remoto a mano).
- Para probar con la app nativa hay que compilar el APK (requiere tu permiso).
- Restos en la carpeta "shaiya android": una seccion al final de Guia_Maestra_ShaiyaMobile_Android.md
  y los scripts graficos\_scan_muertes*.py (no se han borrado).

## Resultado de la prueba tras el Fix 4 (17-dic, 13:27, log del S200 como retado)
- RX 0x2401 -> TX 0x2402 accept -> RX 0x2407 -> TX 0x2409 (ready) -> RX 0x2408 code=0 -> RX 0x2403 (cuenta atras 5 s).
- Ya NO aborta con 0x2408 code 2/3: el servidor llega a la cuenta atras. El 0x2408 con code=0 aparece justo antes de 0x2403, asi que quiza no sea un aborto (sin confirmar).
- Sin 0x2405 en el log del S200: no se ha comprobado el final del duelo (muerte/resultado).
- Log del Power Armor 13 no leido (DevTools no listaba la pagina).

## Fix 5 (17-dic): 0x2408 code=0 no es un aborto
- Sintoma: tras la cuenta atras el personaje queda en modo atacar pero no ataca.
- Causa: 0x2408 code=0 llega justo antes de 0x2403; la app lo trataba como fin de duelo y borraba duelOpponentCharId. Al llegar 0x2403 no habia oponente, no se creaba activeDuel y, siendo del mismo bando, el ataque al otro jugador se bloqueaba.
- Cambio: en shaiyaClient.ts, 0x2408 con code=0 se ignora (solo log). Los demas codigos siguen cancelando el duelo.
- Pendiente de probar: ataque durante el duelo y 0x2405 al morir uno.


---------------------------------------------------------------
## 6. Resumen de la sesion de pruebas web (17-dic-2026, S200 + Power Armor 13)

### Estado de los fixes (shaiyaClient.ts, solo codigo, sin compilar ni instalar APK)
1. Opcodes de duelo 0x2401-0x2409 (antes usaba los de montura).
2. Respuesta a invitacion corregida (1 = aceptar, 0 = rechazar).
3. Rechazos del servidor (codigos 0, 2, 4) se muestran como "rechazado".
4. "Listo" (0x2409) lo envian AMBOS jugadores al recibir 0x2407 (antes solo el retador). Resultado: el servidor ya no aborta a ~1 s con 0x2408 code 2/3 y llega la cuenta atras 0x2403.
5. 0x2408 con code=0 ya NO se trata como fin de duelo (llega justo antes de 0x2403). Antes borraba al oponente y la app no creaba el estado de duelo activo, por eso el personaje quedaba en modo atacar pero no atacaba (mismo bando = ataque bloqueado).

### Lo comprobado en tiempo real
- Web en los dos moviles a la vez (adb reverse tcp:3000): con cuentas distintas NO se expulsan entre si.
- Invitacion 0x2401 llega al retado y sale el cuadro "Desafio a Duelo"; aceptar envia 0x2402.
- Secuencia vista en el log del retado (13:27): 0x2401 -> 0x2402 accept -> 0x2407 -> 0x2409 -> 0x2408 code=0 -> 0x2403 (cuenta atras 5 s).

### Problema abierto: el servidor rechaza con 0x2402 code=2
- Despues del duelo de las 13:27 (Adita 37 vs Bata 38, nunca terminado: nadie murio ni se rindio) todas las invitaciones hacia 37 y 38 devuelven code=2 al instante, aunque no haya grupo (se comprobo saliendo del grupo).
- Las invitaciones DESDE esos personajes no reciben ninguna respuesta.
- Hipotesis (sin confirmar en ps_game.exe): 37 y 38 siguen "en duelo" en el servidor o tienen la sesion antigua abierta. Otras posibles causas del code 2: bando, trade abierto, distancia/mapa.
- Al volver a entrar, los moviles obtienen personajes distintos segun la cuenta: user2 -> 6ighk (id 40), user4 -> 65jhr (id 39). Adita (37) y Bata (38) siguen apareciendo como conectados.
- Siguiente prueba pendiente: duelo entre 6ighk (S200) y 65jhr (Power Armor 13), fuera de grupo, sin tocar a 37/38.

### Herramientas usadas para ver el log en vivo
- Servidor dev: cd /d D:\shaiya-jeclan-mobile && npm run dev (puerto 3000; se cae si adb o el PC se reinician).
- adb reverse tcp:3000 tcp:3000 en cada movil + abrir http://localhost:3000/?t=<hora> para forzar recarga.
- Log de la app: DevTools por adb forward (9231 S200, 9232 Power Armor) y los scripts
  D:\shaiya-jeclan-mobile\_analisis_ps_game\read_logs.cjs / read_logs2.cjs (leen getJsLogsText de src/net/shaiyaLog.ts).
- Los logs de logcat/Chrome no sirven: la app guarda las lineas en memoria, no en la consola.
- El adb inalambrico se cae a menudo; hay que reconectar con el puerto nuevo de "Depuracion inalambrica".

### Pendiente
- Confirmar que tras la cuenta atras se puede atacar al rival y que llega 0x2405 al morir uno.
- Averiguar el significado de 0x2402 code=2 y de los codigos de 0x2408 en ps_game.exe.
- Si 37/38 siguen rechazando: ver si el servidor libera el duelo al desconectar o por tiempo.
- Apuestas (0x240A-0x240C) sin implementar. Mensaje "El duelo ha comenzado" sale al empezar la cuenta atras.
- Confirmar en la BD del servidor que se guardan Kill/Death/Victoria/Derrota.
- Muertes por mob: parchear ps_game.exe (despliegue manual en el servidor remoto).
- Compilar el APK solo con permiso del usuario.
- Restos en la carpeta "shaiya android": seccion final de Guia_Maestra_ShaiyaMobile_Android.md y graficos\_scan_muertes*.py (no borrados).
