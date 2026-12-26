import JSZip from 'jszip';
import type {StudioProject} from '../types';
import {slugifyProjectName} from './appParser';

export interface ApkBundleFiles {
  repoName: string;
  appId: string;
  files: Record<string, string>;
}

/** Builds a complete, real Capacitor + PWA + GitHub Actions APK project bundle */
export function buildApkProjectFiles(project: StudioProject): ApkBundleFiles {
  const repoName = slugifyProjectName(project.title);
  const safeIdSuffix = repoName.replace(/[^a-z0-9]/g, '') || 'nexusapp';
  const appId = `com.auramind.${safeIdSuffix}`;
  const cleanVersion = project.currentVersion.replace(/^v/, '') || '1.0.0';

  const manifestJson = JSON.stringify(
    {
      name: project.title,
      short_name: project.title.slice(0, 12),
      description: project.description,
      start_url: './index.html',
      display: 'standalone',
      orientation: 'any',
      background_color: '#0B1120',
      theme_color: '#0B1120',
      lang: 'es',
    },
    null,
    2
  );

  const serviceWorkerJs = `const CACHE_NAME = '${repoName}-v${cleanVersion}';
const URLS = ['./', './index.html', './manifest.webmanifest'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(URLS)));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
`;

  const packageJson = JSON.stringify(
    {
      name: repoName,
      version: cleanVersion,
      private: true,
      description: project.description,
      scripts: {
        'android:add': 'npx cap add android',
        'android:sync': 'npx cap sync android',
        'android:build': 'cd android && ./gradlew assembleDebug',
      },
      dependencies: {
        '@capacitor/core': '^6.2.0',
        '@capacitor/android': '^6.2.0',
      },
      devDependencies: {
        '@capacitor/cli': '^6.2.0',
      },
    },
    null,
    2
  );

  const capacitorConfigJson = JSON.stringify(
    {
      appId,
      appName: project.title,
      webDir: 'www',
      android: {
        allowMixedContent: false,
        backgroundColor: '#0B1120',
      },
      server: {
        androidScheme: 'https',
      },
    },
    null,
    2
  );

  const githubActionYml = `name: Compilar APK Android (Tablet Lenovo)

on:
  push:
    branches: [ main, master ]
    tags: [ 'v*' ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Descargar código del proyecto
        uses: actions/checkout@v4

      - name: Configurar Node.js 20
        uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Configurar Java 17 para Android Gradle
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Instalar dependencias de Capacitor
        run: npm install

      - name: Preparar plataforma Android
        run: |
          if [ ! -d "android" ]; then
            npx cap add android
          fi
          npx cap sync android
          chmod +x android/gradlew

      - name: Configurar versión y compatibilidad Android
        env:
          RUN_NUMBER: \${{ github.run_number }}
        run: |
          node << 'EOF'
          const fs = require('fs');
          const runNum = Math.max(1, parseInt(process.env.RUN_NUMBER || '1', 10) || 1);
          const varsPath = 'android/variables.gradle';
          if (fs.existsSync(varsPath)) {
            let vars = fs.readFileSync(varsPath, 'utf8');
            vars = vars.replace(/minSdkVersion\\s*=\\s*\\d+/g, 'minSdkVersion = 22');
            vars = vars.replace(/compileSdkVersion\\s*=\\s*\\d+/g, 'compileSdkVersion = 34');
            vars = vars.replace(/targetSdkVersion\\s*=\\s*\\d+/g, 'targetSdkVersion = 34');
            fs.writeFileSync(varsPath, vars);
          }
          const gradlePath = 'android/app/build.gradle';
          if (fs.existsSync(gradlePath)) {
            let gradle = fs.readFileSync(gradlePath, 'utf8');
            gradle = gradle.replace(/versionCode\\s+\\d+/, 'versionCode ' + (100 + runNum));
            gradle = gradle.replace(/versionName\\s+"[^"]*"/, 'versionName "${cleanVersion}.' + runNum + '"');
            fs.writeFileSync(gradlePath, gradle);
          }
          EOF

      - name: Compilar, alinear y firmar APK Release (v1 + v2 + v3)
        run: |
          set -euo pipefail
          SDK_ROOT="\${ANDROID_HOME:-\$ANDROID_SDK_ROOT}"
          BUILD_TOOLS_DIR="\$(ls -d "\$SDK_ROOT/build-tools/"* | sort -V | tail -n 1)"
          cd android
          ./gradlew assembleRelease --no-daemon
          RAW_APK="\$(find app/build/outputs/apk/release -name '*.apk' | head -n 1)"
          mkdir -p ../output
          "\$BUILD_TOOLS_DIR/zipalign" -f -p 4 "\$RAW_APK" ../output/aligned.apk
          keytool -genkeypair -v -keystore ../output/signing.jks -storepass auramind-release-key -alias auramind -keypass auramind-release-key -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=AuraMind App, O=AuraMind, C=ES"
          "\$BUILD_TOOLS_DIR/apksigner" sign --ks ../output/signing.jks --ks-pass pass:auramind-release-key --ks-key-alias auramind --key-pass pass:auramind-release-key --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --out ../output/${repoName}-v${cleanVersion}-android.apk ../output/aligned.apk
          "\$BUILD_TOOLS_DIR/apksigner" verify --verbose ../output/${repoName}-v${cleanVersion}-android.apk
          rm -f ../output/signing.jks ../output/aligned.apk

      - name: Publicar artefacto APK descargable
        uses: actions/upload-artifact@v4
        with:
          name: ${repoName}-v${cleanVersion}-apk
          path: output/${repoName}-v${cleanVersion}-android.apk

      - name: Calcular etiqueta de Release
        id: release_tag
        run: |
          if [[ "\${GITHUB_REF}" == refs/tags/v* ]]; then
            echo "tag=\${GITHUB_REF_NAME}" >> "\$GITHUB_OUTPUT"
          else
            echo "tag=v${cleanVersion}-build.\${GITHUB_RUN_NUMBER}" >> "\$GITHUB_OUTPUT"
          fi

      - name: Publicar APK instalable en GitHub Releases
        uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ steps.release_tag.outputs.tag }}
          name: ${project.title} \${{ steps.release_tag.outputs.tag }} (APK Android firmado)
          body: "Descarga **\`${repoName}-v${cleanVersion}-android.apk\`** en **Assets**. Si tenías una versión anterior instalada, desinstálala primero antes de instalar esta."
          files: output/${repoName}-v${cleanVersion}-android.apk
          fail_on_unmatched_files: true
          make_latest: 'true'
          draft: false
          prerelease: false
`;

  const readmeMd = `# ${project.title} (${project.currentVersion})

${project.description}

Generado con **AuraMind Nexus** y preparado para funcionar en **tablets Lenovo (Android)** como **PWA** o **APK nativo** mediante Capacitor + GitHub Actions.

## Historial de versiones
${project.versions
  .map((v) => `- **${v.version}** (${new Date(v.createdAt).toLocaleDateString('es-ES')}): ${v.summary}`)
  .join('\n')}

## Cómo obtener el archivo APK automáticamente con GitHub Actions
1. Sube este proyecto a tu repositorio de GitHub (o usa el botón **Sync to GitHub / Publicar** dentro de AuraMind Nexus).
2. Ve a la pestaña **Actions** en GitHub: el flujo \`Compilar APK Android (Tablet Lenovo)\` se ejecutará automáticamente.
3. Cuando finalice, descarga **\`${repoName}-v${cleanVersion}-android.apk\`** desde **Artifacts** o desde **Releases**.
4. Instálalo en tu tablet Lenovo habilitando "Instalar aplicaciones desconocidas" en el navegador o gestor de archivos.

## Compilación local opcional
\`\`\`bash
npm install
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
\`\`\`
El APK quedará en \`android/app/build/outputs/apk/debug/app-debug.apk\`.
`;

  return {
    repoName,
    appId,
    files: {
      'www/index.html': project.html,
      'www/manifest.webmanifest': manifestJson,
      'www/sw.js': serviceWorkerJs,
      'package.json': packageJson,
      'capacitor.config.json': capacitorConfigJson,
      '.github/workflows/build-apk.yml': githubActionYml,
      'README.md': readmeMd,
    },
  };
}

export async function downloadApkReadyZip(project: StudioProject): Promise<string> {
  const bundle = buildApkProjectFiles(project);
  const zip = new JSZip();

  Object.entries(bundle.files).forEach(([filePath, content]) => {
    zip.file(filePath, content);
  });

  const blob = await zip.generateAsync({type: 'blob'});
  const fileName = `${bundle.repoName}-${project.currentVersion}-apk-github-ready.zip`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}

export function downloadStandaloneHtml(project: StudioProject): string {
  const fileName = `${slugifyProjectName(project.title)}-${project.currentVersion}.html`;
  const blob = new Blob([project.html], {type: 'text/html;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return fileName;
}
