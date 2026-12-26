# AuraMind Nexus (v1.2.0)

Asistente de inteligencia artificial con diseño **Liquid Glass**, optimizado para **tablet Lenovo (Android)** con pantalla táctil y lápiz óptico, voz neuronal en español, avatar interactivo, pantalla dividida con probador HTML en vivo y generación automática de **APK Android firmado en GitHub Releases**.

## Cómo descargar e instalar el `.apk` sin errores

1. Ve a **Settings → Actions → General → Workflow permissions** en este repositorio y selecciona **Read and write permissions** (solo la primera vez).
2. Abre la pestaña **Actions** y ejecuta **Compilar APK Android y Publicar en Releases** → **Run workflow** (también se ejecuta automáticamente al subir cambios a `main`).
3. Al finalizar (~3 minutos), abre **Releases** (Lanzamientos) y descarga **`AuraMind-Nexus-Android.apk`** desde **Assets**.
4. **Si tenías una versión anterior instalada, desinstálala primero** (para evitar *"El paquete no se pudo instalar"* por cambio de firma). Luego permite instalar apps desde tu navegador o gestor de archivos y abre el nuevo APK.

## Detalles y novedades de v1.2.0

- **APK Release alineado y firmado (v1 + v2 + v3)** con `zipalign`, `apksigner verify` y `versionCode` automático para Android 5.1 a 15.
- **Apertura instantánea sin "Página no disponible"**: la interfaz web se empaqueta directamente dentro del APK.
- **Nueva identidad visual 4K**: ícono de cristal de zafiro y titanio y fondo de cristal líquido (aplicados también al ícono nativo Android).
- **IA rápida en streaming + voz neuronal**: respuestas fluidas en español con memoria, respaldo `/api/chat-json`, lip-sync en Modo Persona Real y Modo Normal.
- **Estudio táctil integrado**: pantalla dividida redimensionable, probador HTML interno, pizarra para lápiz óptico, historial de versiones y pestaña **Detalles y Arreglos** dentro de la app.

## Instalación rápida alternativa (PWA)

Abre la URL publicada de **AuraMind Nexus** en Chrome en tu tablet Lenovo y toca **Menú (⋮) → Instalar aplicación**.
