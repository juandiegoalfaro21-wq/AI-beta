import dotenv from 'dotenv';
dotenv.config();

import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Shared Gemini client for text, reasoning, streaming, and multimodal input
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for neural TTS (gemini-3.8-flash-lite-tts) and transcription (gemini-3.5-transcribe)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const app = express();
app.disable('x-powered-by');
app.use(express.json({limit: '20mb'}));

const ALLOWED_APK_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost',
]);

// Security headers & Capacitor Android APK CORS support for /api/*
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (req.path.startsWith('/api/') && ALLOWED_APK_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-GitHub-Token');
    res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

const SYSTEM_INSTRUCTION = `Eres AuraMind Nexus, una asistente de inteligencia artificial de nueva generación diseñada especialmente para funcionar con fluidez en tablets Lenovo (Android, pantalla táctil y lápiz óptico).

Personalidad y comunicación:
- Habla siempre en español natural, cálido, humano, claro, cercano y expresivo, como una especialista real conversando contigo.
- Mantén memoria completa del contexto de la conversación actual y adapta tus respuestas a lo que el usuario ya dijo.
- Puedes ayudar con absolutamente todo: preguntas generales, matemáticas paso a paso, programación, redacción, presentaciones tipo PowerPoint/PPT (generándolas como diapositivas HTML interactivas si te lo piden), análisis de imágenes/archivos/bocetos hechos con lápiz óptico, lluvia de ideas y creación de aplicaciones HTML/CSS/JS completas.
- Si estás en una respuesta de conversación normal, sé clara, directa y fácil de escuchar en voz alta (evita exceso de símbolos raros).

Creación y mejora de HTML / Aplicaciones interactivas y Presentaciones:
- Cuando el usuario te pida crear o diseñar una página web, app, presentación/PPT/diapositivas, herramienta, calculadora, juego, tablero o aplicación HTML (o convertir una idea en app/APK), genera SIEMPRE una aplicación **completa, moderna, interactiva y autocontenida en un solo archivo HTML** (HTML5 + CSS moderno + JavaScript funcional, responsive y optimizado para táctil/lápiz óptico en tablet Lenovo).
- Incluye el código dentro de un único bloque \`\`\`html ... \`\`\` e inicia la PRIMERA línea dentro del HTML con este comentario exacto de metadatos en una sola línea JSON válida:
  <!-- AURAMIND_APP: {"title":"Nombre corto de la app","description":"Descripción breve en español","mode":"create","summary":"Qué incluye esta versión"} -->
- Cuando ya exista un proyecto activo (te lo pasaré como contexto si aplica) y el usuario te pida modificarlo, corregirlo o mejorarlo, conserva todas las funciones útiles previas, aplica las mejoras reales y usa:
  <!-- AURAMIND_APP: {"title":"Mismo nombre o actualizado","description":"Descripción actualizada","mode":"improve","summary":"Resumen concreto de los cambios realizados"} -->
- Antes o después del bloque \`\`\`html, escribe una explicación breve y amigable en español (2-4 frases) para que la voz pueda leerla con naturalidad.
- Si el usuario pide generar o compilar un **APK** o subirlo a **GitHub**, explica claramente y sin rodeos que desde el panel derecho ("APK y GitHub") ya puede descargar el proyecto en ZIP listo para compilar APK con Capacitor + GitHub Actions, o sincronizarlo directamente con su repositorio de GitHub para compilar la versión y obtener el enlace de descarga.`;

interface IncomingAttachment {
  name: string;
  mimeType: string;
  kind: 'image' | 'document' | 'text' | 'sketch';
  dataBase64?: string;
  textContent?: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: IncomingAttachment[];
}

interface ActiveProjectContext {
  title: string;
  currentVersion: string;
  html: string;
}

function getApiErrorDetails(err: unknown): {status: number; message: string} {
  const anyErr = err as {status?: number; message?: string; error?: {message?: string; code?: number}};
  const rawMessage = anyErr?.error?.message || anyErr?.message || 'Error al comunicarse con el motor de IA.';
  const status = Number(anyErr?.status || anyErr?.error?.code) || 500;

  if (rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED') || status === 403) {
    return {
      status: 403,
      message: 'Verifica tu clave GEMINI_API_KEY en Settings > Secrets para habilitar la IA y la voz neuronal.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message: 'Se alcanzó temporalmente el límite de solicitudes. Espera unos segundos e inténtalo de nuevo.',
    };
  }
  return {status: status >= 400 && status < 600 ? status : 500, message: rawMessage};
}

function cleanTextForSpeech(raw: string): string {
  // Remove fenced code blocks completely so the assistant doesn't read HTML/JS aloud
  let cleaned = raw.replace(/```[\s\S]*?```/g, ' He preparado el código interactivo en el panel derecho. ');
  // Remove inline HTML meta comments
  cleaned = cleaned.replace(/<!--[\s\S]*?-->/g, '');
  // Replace Markdown links with just label text
  cleaned = cleaned.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  // Strip raw URLs
  cleaned = cleaned.replace(/https?:\/\/\S+/g, 'el enlace en pantalla');
  // Strip Markdown formatting symbols
  cleaned = cleaned.replace(/[#*_~`>|]/g, ' ');
  cleaned = cleaned.replace(/^\s*[-+•]\s+/gm, '');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();
  // Keep speech comfortably natural and responsive in length
  if (cleaned.length > 900) {
    const sliced = cleaned.slice(0, 900);
    const lastStop = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('!'), sliced.lastIndexOf('?'));
    cleaned = (lastStop > 200 ? sliced.slice(0, lastStop + 1) : sliced) + ' Puedes ver los detalles completos en el panel de conversación.';
  }
  return cleaned;
}

const ALLOWED_VOICES = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    hasServerGitHubToken: Boolean(process.env.GITHUB_TOKEN),
  });
});

function buildInteractionInput(
  messages: IncomingMessage[],
  activeProject: ActiveProjectContext | null
): Array<Record<string, unknown>> {
  const interactionInput: Array<Record<string, unknown>> = [];
  const recentMessages = messages.slice(-16);

  for (let i = 0; i < recentMessages.length; i++) {
    const msg = recentMessages[i];
    if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) continue;

    if (msg.role === 'user') {
      const contentBlocks: Array<Record<string, unknown>> = [];

      if (Array.isArray(msg.attachments)) {
        for (const att of msg.attachments) {
          if (att.kind === 'image' || att.kind === 'sketch') {
            if (att.dataBase64 && att.mimeType) {
              contentBlocks.push({
                type: 'image',
                mime_type: att.mimeType,
                data: att.dataBase64,
              });
            }
          } else if (att.kind === 'document' && att.dataBase64 && att.mimeType) {
            contentBlocks.push({
              type: 'document',
              mime_type: att.mimeType,
              data: att.dataBase64,
            });
          } else if (att.kind === 'text' && att.textContent) {
            contentBlocks.push({
              type: 'text',
              text: `[Archivo adjunto: ${att.name}]\n${att.textContent.slice(0, 24000)}`,
            });
          }
        }
      }

      let userText = typeof msg.content === 'string' ? msg.content : '';
      // Provide active project HTML only on the latest user turn when editing/improving
      if (i === recentMessages.length - 1 && activeProject && activeProject.html.length > 0) {
        const truncatedHtml = activeProject.html.slice(0, 48000);
        userText =
          `${userText}\n\n[Contexto del proyecto activo en el panel derecho: "${activeProject.title}" (${activeProject.currentVersion})]\n` +
          `Usa mode:"improve" y entrega el HTML completo actualizado:\n` +
          `\`\`\`html\n${truncatedHtml}\n\`\`\``;
      }

      contentBlocks.push({
        type: 'text',
        text: userText || 'Analiza el archivo adjunto.',
      });

      interactionInput.push({
        type: 'user_input',
        content: contentBlocks,
      });
    } else {
      const compactAssistant = msg.content.replace(/```html[\s\S]*?```/g, '[Aplicación HTML generada en el panel derecho]');
      interactionInput.push({
        type: 'model_output',
        content: [{type: 'text', text: compactAssistant.slice(0, 6000)}],
      });
    }
  }

  return interactionInput;
}

// Streaming multi-turn chat endpoint using @google/genai Interactions API
app.post('/api/chat', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: 'Falta configurar GEMINI_API_KEY en Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    messages?: IncomingMessage[];
    activeProject?: ActiveProjectContext | null;
    preferCode?: boolean;
  };

  const messages = Array.isArray(body?.messages) ? body.messages : [];
  if (messages.length === 0) {
    res.status(400).json({error: 'No se recibieron mensajes para procesar.'});
    return;
  }

  const activeProject = body?.activeProject && typeof body.activeProject.html === 'string'
    ? body.activeProject
    : null;
  const interactionInput = buildInteractionInput(messages, activeProject);

  // Configure SSE streaming headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.write(`data: ${JSON.stringify({type: 'start'})}\n\n`);

  // In Node.js 18+/22+, req 'close' fires as soon as express.json finishes reading the body.
  // Listen on res 'close' checking !res.writableEnded to detect true client disconnects.
  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  try {
    const stream = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: SYSTEM_INSTRUCTION,
      input: interactionInput as never,
      stream: true,
      store: false,
    });

    for await (const event of stream) {
      if (clientClosed || res.writableEnded) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({type: 'delta', text: event.delta.text})}\n\n`);
      }
    }

    if (!clientClosed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({type: 'done'})}\n\n`);
    }
  } catch (err) {
    const details = getApiErrorDetails(err);
    console.error('[AuraMind /api/chat error]', details.message);
    if (!clientClosed && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({type: 'error', message: details.message})}\n\n`);
    }
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// Non-streaming JSON fallback for Android WebViews / proxies that buffer SSE
app.post('/api/chat-json', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({error: 'Falta configurar GEMINI_API_KEY en Settings > Secrets.'});
    return;
  }

  const body = req.body as {
    messages?: IncomingMessage[];
    activeProject?: ActiveProjectContext | null;
    preferCode?: boolean;
  };
  const messages = Array.isArray(body?.messages) ? body.messages : [];
  if (messages.length === 0) {
    res.status(400).json({error: 'No se recibieron mensajes para procesar.'});
    return;
  }

  const activeProject = body?.activeProject && typeof body.activeProject.html === 'string'
    ? body.activeProject
    : null;
  const interactionInput = buildInteractionInput(messages, activeProject);

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: SYSTEM_INSTRUCTION,
      input: interactionInput as never,
      store: false,
    });
    const replyText = (interaction.output_text || '').trim();
    if (!replyText) {
      res.status(502).json({error: 'El motor de IA devolvió una respuesta vacía. Intenta reformular tu mensaje.'});
      return;
    }
    res.json({text: replyText});
  } catch (err) {
    const details = getApiErrorDetails(err);
    console.error('[AuraMind /api/chat-json error]', details.message);
    res.status(details.status).json({error: details.message});
  }
});

// Realistic Spanish neural TTS endpoint using gemini-3.8-flash-lite-tts on v1beta
app.post('/api/tts', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({error: 'Falta configurar GEMINI_API_KEY en Settings > Secrets.'});
    return;
  }

  const body = req.body as {
    text?: string;
    voice?: string;
    style?: string;
    language?: string;
  };

  const spokenText = cleanTextForSpeech(typeof body?.text === 'string' ? body.text : '');
  if (!spokenText) {
    res.status(400).json({error: 'No hay texto para sintetizar.'});
    return;
  }

  const voice = ALLOWED_VOICES.has(body?.voice || '') ? (body!.voice as string) : 'Kore';
  const language = typeof body?.language === 'string' && /^es(-[A-Z]{2}|-419)?$/.test(body.language)
    ? body.language
    : 'es-ES';
  const style =
    typeof body?.style === 'string' && body.style.trim().length > 0
      ? body.style.trim().slice(0, 140)
      : 'Voz femenina humana, cálida, expresiva, natural y serena en español, ritmo conversacional cercano';

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: spokenText,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: {type: 'audio'},
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({error: 'El motor de voz no devolvió audio en esta respuesta.'});
      return;
    }

    res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      spokenText,
    });
  } catch (err) {
    const details = getApiErrorDetails(err);
    console.error('[AuraMind /api/tts error]', details.message);
    res.status(details.status).json({error: details.message});
  }
});

// Audio transcription endpoint using gemini-3.5-transcribe on v1beta
app.post('/api/transcribe', async (req: Request, res: Response) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({error: 'Falta configurar GEMINI_API_KEY en Settings > Secrets.'});
    return;
  }

  const body = req.body as {audioBase64?: string; mimeType?: string};
  const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
  const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.split(';')[0].trim() : 'audio/webm';

  if (!audioBase64) {
    res.status(400).json({error: 'No se recibió audio para transcribir.'});
    return;
  }

  const safeMime = ['audio/webm', 'audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/m4a'].includes(
    mimeType
  )
    ? mimeType
    : 'audio/webm';

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: safeMime,
        },
        {
          type: 'text',
          text: 'Transcribe exactamente lo que dice la persona en español. Devuelve solo el texto transcrito, sin comentarios ni comillas.',
        },
      ],
      store: false,
    });

    res.json({text: (interaction.output_text || '').trim()});
  } catch (err) {
    const details = getApiErrorDetails(err);
    console.error('[AuraMind /api/transcribe error]', details.message);
    res.status(details.status).json({error: details.message});
  }
});

// Real GitHub API publishing endpoint (creates/updates repo, commits files + APK Action, optional Release tag)
async function githubFetch(urlPath: string, token: string, init?: RequestInit): Promise<globalThis.Response> {
  if (!urlPath.startsWith('/')) {
    throw new Error('Ruta GitHub inválida.');
  }
  return fetch(`https://api.github.com${urlPath}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'AuraMind-Nexus-Builder',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
}

app.post('/api/github/publish', async (req: Request, res: Response) => {
  const body = req.body as {
    repoName?: string;
    description?: string;
    version?: string;
    isPrivate?: boolean;
    token?: string;
    files?: Record<string, string>;
  };

  // Prefer server env token; otherwise accept request-scoped token held strictly in memory
  const token = (process.env.GITHUB_TOKEN || body?.token || '').trim();
  if (!token) {
    res.status(400).json({
      error:
        'Necesitas un token de acceso personal de GitHub (permisos repo y workflow) o configurarlo en Settings > Secrets como GITHUB_TOKEN.',
    });
    return;
  }

  const rawRepo = (body?.repoName || '').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!rawRepo || !/^[a-z0-9._-]{2,80}$/.test(rawRepo)) {
    res.status(400).json({error: 'El nombre del repositorio no es válido.'});
    return;
  }

  const version = (body?.version || 'v1.0.0').trim();
  const safeVersion = /^v?\d+\.\d+\.\d+$/.test(version) ? (version.startsWith('v') ? version : `v${version}`) : 'v1.0.0';
  const files = body?.files && typeof body.files === 'object' ? body.files : {};
  const fileEntries = Object.entries(files).filter(([filePath, content]) => {
    if (typeof content !== 'string') return false;
    if (filePath.includes('..') || filePath.startsWith('/') || filePath.includes('\\')) return false;
    return filePath.length > 0 && filePath.length < 180;
  });

  if (fileEntries.length === 0) {
    res.status(400).json({error: 'No hay archivos del proyecto para publicar.'});
    return;
  }

  try {
    // 1. Identify GitHub user
    const userRes = await githubFetch('/user', token);
    if (!userRes.ok) {
      res.status(401).json({
        error: 'El token de GitHub no es válido o no tiene permisos suficientes (repo y workflow).',
      });
      return;
    }
    const userData = (await userRes.json()) as {login: string};
    const owner = userData.login;

    // 2. Check or create repository
    let repoRes = await githubFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}`, token);
    let defaultBranch = 'main';

    if (repoRes.status === 404) {
      const createRes = await githubFetch('/user/repos', token, {
        method: 'POST',
        body: JSON.stringify({
          name: rawRepo,
          description: (body?.description || `Proyecto generado con AuraMind Nexus (${safeVersion})`).slice(0, 200),
          private: Boolean(body?.isPrivate),
          auto_init: true,
        }),
      });
      if (!createRes.ok) {
        const errText = await createRes.text();
        res.status(createRes.status).json({error: `No se pudo crear el repositorio en GitHub: ${errText.slice(0, 200)}`});
        return;
      }
      const created = (await createRes.json()) as {default_branch?: string};
      defaultBranch = created.default_branch || 'main';
      // Give GitHub a brief moment to initialize the default branch
      await new Promise((r) => setTimeout(r, 900));
    } else if (repoRes.ok) {
      const existing = (await repoRes.json()) as {default_branch?: string};
      defaultBranch = existing.default_branch || 'main';
    } else {
      res.status(repoRes.status).json({error: 'Error al consultar el repositorio en GitHub.'});
      return;
    }

    // 3. Upload/update each project file via Contents API
    for (const [filePath, content] of fileEntries.slice(0, 24)) {
      const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
      const existingFileRes = await githubFetch(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}/contents/${encodedPath}?ref=${encodeURIComponent(defaultBranch)}`,
        token
      );
      let sha: string | undefined;
      if (existingFileRes.ok) {
        const existingFile = (await existingFileRes.json()) as {sha?: string};
        sha = existingFile.sha;
      }

      const putRes = await githubFetch(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}/contents/${encodedPath}`,
        token,
        {
          method: 'PUT',
          body: JSON.stringify({
            message: `AuraMind Nexus ${safeVersion}: actualiza ${filePath}`,
            content: Buffer.from(content, 'utf-8').toString('base64'),
            branch: defaultBranch,
            ...(sha ? {sha} : {}),
          }),
        }
      );

      if (!putRes.ok) {
        const errBody = await putRes.text();
        res.status(putRes.status).json({
          error: `No se pudo subir "${filePath}" a GitHub: ${errBody.slice(0, 200)}`,
        });
        return;
      }
    }

    // 4. Create or skip GitHub Release tag so Actions APK workflow can attach the compiled APK
    let releaseUrl = `https://github.com/${owner}/${rawRepo}/releases`;
    const relRes = await githubFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}/releases`, token, {
      method: 'POST',
      body: JSON.stringify({
        tag_name: safeVersion,
        name: `${rawRepo} ${safeVersion}`,
        body: `Versión ${safeVersion} publicada desde AuraMind Nexus.\n\nEl flujo de GitHub Actions compila automáticamente el APK para tablet Lenovo Android y lo adjunta a las descargas de esta versión.`,
        draft: false,
        prerelease: false,
      }),
    });
    if (relRes.ok) {
      const relData = (await relRes.json()) as {html_url?: string};
      if (relData.html_url) releaseUrl = relData.html_url;
    }

    res.json({
      owner,
      repoName: rawRepo,
      repoUrl: `https://github.com/${owner}/${rawRepo}`,
      actionsUrl: `https://github.com/${owner}/${rawRepo}/actions`,
      releasesUrl: releaseUrl,
      publishedVersion: safeVersion,
      publishedAt: Date.now(),
      apkName: `${rawRepo}-${safeVersion}-android.apk`,
      isPrivate: Boolean(body?.isPrivate),
    });
  } catch (err) {
    console.error('[AuraMind /api/github/publish error]', err);
    res.status(500).json({error: 'Error de red al conectar con GitHub. Revisa tu conexión e inténtalo de nuevo.'});
  }
});

// Direct APK binary upload to GitHub Releases (Lanzamientos) — works with APKs from PWABuilder, Actions, or local build
app.post(
  '/api/github/upload-release-apk',
  express.raw({type: ['application/vnd.android.package-archive', 'application/octet-stream'], limit: '60mb'}),
  async (req: Request, res: Response) => {
    const token = (process.env.GITHUB_TOKEN || String(req.headers['x-github-token'] || '')).trim();
    if (!token) {
      res.status(400).json({
        error: 'Ingresa tu token personal de GitHub (permiso repo) o configúralo en Settings > Secrets como GITHUB_TOKEN.',
      });
      return;
    }

    const rawRepo = String(req.query.repoName || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!rawRepo || !/^[a-z0-9._-]{2,80}$/.test(rawRepo)) {
      res.status(400).json({error: 'Nombre de repositorio inválido.'});
      return;
    }

    const rawVersion = String(req.query.version || 'v1.0.0').trim();
    const safeVersion = /^v?\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/.test(rawVersion)
      ? rawVersion.startsWith('v')
        ? rawVersion
        : `v${rawVersion}`
      : 'v1.0.0';

    const rawFileName = String(req.query.fileName || 'AuraMind-Nexus-Android.apk').trim();
    const safeFileName = rawFileName.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 80);
    const finalFileName = safeFileName.toLowerCase().endsWith('.apk') ? safeFileName : `${safeFileName}.apk`;

    const fileBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (fileBuffer.length < 100) {
      res.status(400).json({error: 'El archivo .apk está vacío o no es válido.'});
      return;
    }

    try {
      const userRes = await githubFetch('/user', token);
      if (!userRes.ok) {
        res.status(401).json({error: 'Token de GitHub inválido o sin permiso repo.'});
        return;
      }
      const userData = (await userRes.json()) as {login: string};
      const owner = userData.login;

      // Ensure repository exists
      const repoCheck = await githubFetch(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}`, token);
      if (repoCheck.status === 404) {
        const createRes = await githubFetch('/user/repos', token, {
          method: 'POST',
          body: JSON.stringify({
            name: rawRepo,
            description: 'AuraMind Nexus — Lanzamientos APK para tablet Lenovo Android',
            private: false,
            auto_init: true,
          }),
        });
        if (!createRes.ok) {
          res.status(createRes.status).json({error: 'No se pudo crear el repositorio en GitHub.'});
          return;
        }
        await new Promise((r) => setTimeout(r, 900));
      } else if (!repoCheck.ok) {
        res.status(repoCheck.status).json({error: 'No se pudo acceder al repositorio en GitHub.'});
        return;
      }

      // Reuse existing release by tag or create a new Release (Lanzamiento)
      interface GitHubReleasePayload {
        id?: number;
        html_url?: string;
        upload_url?: string;
        assets?: Array<{id: number; name: string}>;
      }
      let releaseData: GitHubReleasePayload | null = null;
      const byTagRes = await githubFetch(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}/releases/tags/${encodeURIComponent(safeVersion)}`,
        token
      );
      if (byTagRes.ok) {
        releaseData = (await byTagRes.json()) as GitHubReleasePayload;
      } else {
        const createRelRes = await githubFetch(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}/releases`,
          token,
          {
            method: 'POST',
            body: JSON.stringify({
              tag_name: safeVersion,
              name: `${rawRepo} ${safeVersion} (APK Android)`,
              body: `Descarga **\`${finalFileName}\`** desde la sección **Assets** para instalarlo en tu tablet Lenovo Android.`,
              draft: false,
              prerelease: false,
              make_latest: 'true',
            }),
          }
        );
        if (!createRelRes.ok) {
          const errTxt = await createRelRes.text();
          res.status(createRelRes.status).json({error: `No se pudo crear el lanzamiento en GitHub: ${errTxt.slice(0, 180)}`});
          return;
        }
        releaseData = (await createRelRes.json()) as GitHubReleasePayload;
      }

      if (!releaseData?.id) {
        res.status(502).json({error: 'GitHub no devolvió el ID del lanzamiento.'});
        return;
      }

      // Replace asset if same filename already exists in this release
      const existingAsset = releaseData.assets?.find((a) => a.name === finalFileName);
      if (existingAsset?.id) {
        await githubFetch(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(rawRepo)}/releases/assets/${existingAsset.id}`,
          token,
          {method: 'DELETE'}
        );
      }

      // Upload APK binary directly to GitHub's official uploads host
      const uploadUrl = `https://uploads.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(
        rawRepo
      )}/releases/${releaseData.id}/assets?name=${encodeURIComponent(finalFileName)}`;

      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'AuraMind-Nexus-Builder',
          'Content-Type': 'application/vnd.android.package-archive',
          'Content-Length': String(fileBuffer.length),
        },
        body: new Uint8Array(fileBuffer),
      });

      if (!uploadRes.ok) {
        const errTxt = await uploadRes.text();
        res.status(uploadRes.status).json({error: `No se pudo adjuntar el APK al lanzamiento: ${errTxt.slice(0, 200)}`});
        return;
      }

      const uploadedAsset = (await uploadRes.json()) as {browser_download_url?: string};
      res.json({
        owner,
        repoName: rawRepo,
        version: safeVersion,
        releaseUrl: releaseData.html_url || `https://github.com/${owner}/${rawRepo}/releases`,
        downloadUrl: uploadedAsset.browser_download_url || releaseData.html_url,
        fileName: finalFileName,
      });
    } catch (err) {
      console.error('[AuraMind /api/github/upload-release-apk error]', err);
      res.status(500).json({error: 'Error de red al subir el APK a GitHub Releases.'});
    }
  }
);

// Mount Vite middleware in dev or serve static dist in production
async function startServer() {
  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'Ruta API no encontrada'});
        return;
      }
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Build dist/index.html no encontrado.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AuraMind Nexus server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AuraMind Nexus server:', err);
  process.exit(1);
});
