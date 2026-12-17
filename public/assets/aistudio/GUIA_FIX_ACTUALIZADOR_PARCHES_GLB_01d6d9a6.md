# Guía del fix: actualizador de parches GLB en el APK
Fecha: 2026-12-16. Solo trata de este fix.

## 1. El error
En el S200, "Buscar Parches GLB" muestra:
`Unexpected token '<', "<!doctype "... is not valid JSON`

## 2. Causas encontradas
1. La app pide `/api/patch-mobile/manifest`. Esa ruta solo existe en `server.ts` (versión web). En el APK responde `https://localhost` con HTML.
2. Los trajes están en `http://100.100.143.4/shaiya/patch_mobile/glb/` y el código no entra en `glb/`.
3. Se rechazan nombres con espacios (`aliena santa .glb`).
4. Apache no envía cabeceras CORS.
5. El service worker de la PWA sigue sirviendo una versión anterior (el APK trae `index-rbaBdzWo.js` y se ejecutaba `index-BsmqbKNR.js`).

## 3. Cómo se implementa
| Archivo | Cambio |
|---|---|
| `src/shaiya/patchMobileNative.ts` (nuevo) | En el APK lee la lista y los GLB de Apache con `CapacitorHttp` (sin CORS, sin server.ts). Mira `patch_mobile/` y `patch_mobile/glb/`. Admite espacios. |
| `src/shaiya/patchMobileUpdater.ts` | Usa lo anterior cuando corre en el APK. Vuelve a bajar un GLB si se borró en la app. |
| `src/shaiya/glbCostumeStore.ts` | `ensureSharedGlbBuffer` usa la misma descarga directa en el APK. |
| `vite.config.ts` | Con `--mode apk` genera un service worker que se borra solo y no registra ninguno nuevo. |
| `package.json` | Los scripts `android:*` usan `--mode apk`. |

La versión web no cambia.

## 4. Límites
- En el APK solo se actualizan archivos `.glb`. Mapas y audio siguen yendo dentro del APK.
- El móvil debe llegar a `100.100.143.4` (Tailscale activo).
- Cambios de código o de ventanas siguen necesitando instalar un APK nuevo.
- La caché del service worker antiguo se borra; los GLB guardados en la app no están en esa caché.

## 5. Compilar
```
cd D:\shaiya-jeclan-mobile
npx vite build --mode apk
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```
Salida: `android\app\build\outputs\apk\debug\app-debug.apk`

## 6. Copia de seguridad
Los archivos originales están en `_backup_fix_parches_glb\`. Para deshacer, copiarlos encima y borrar `patchMobileNative.ts`.

## 7. Resultado
