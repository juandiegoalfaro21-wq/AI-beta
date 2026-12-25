import type {StudioProject} from '../types';

export interface ParsedHtmlArtifact {
  hasHtmlBlock: boolean;
  isComplete: boolean;
  title: string;
  description: string;
  mode: 'create' | 'improve';
  summary: string;
  html: string;
  /** Conversational prose with the raw HTML block stripped for cleaner reading */
  displayProse: string;
}

export function bumpMinorVersion(version: string): string {
  const match = version.match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return 'v1.1.0';
  const major = Number(match[1]);
  const minor = Number(match[2]) + 1;
  return `v${major}.${minor}.0`;
}

export function slugifyProjectName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'auramind-app';
}

/** Detect if a user prompt implies creating or improving an HTML app even before the first token streams */
export function detectAppIntent(prompt: string, hasActiveProject: boolean): 'create' | 'improve' | null {
  const p = prompt.toLowerCase();
  const improveWords =
    /\b(mejora|mejorar|modifica|modificar|cambia|cambiar|actualiza|actualizar|agrega|agregar|añade|añadir|corrige|corregir|arregla|arreglar|edita|editar|hazlo más|hazla más|ponle|quítale|color|botón|diseño|versión)\b/;
  const createWords =
    /\b(crea|crear|genera|generar|construye|construir|diseña|diseñar|hazme|haz una|haz un|programa|programar|desarrolla|desarrollar|convierte|convertir)\b/;
  const targetWords =
    /\b(html|app|aplicación|aplicacion|página|pagina|web|sitio|juego|calculadora|tablero|dashboard|apk|herramienta|editor|notas|lista|temporizador|reloj|formulario|quiz|calendario)\b/;

  if (hasActiveProject && improveWords.test(p)) {
    return 'improve';
  }
  if (createWords.test(p) && targetWords.test(p)) {
    return 'create';
  }
  if (/\b(html|apk)\b/.test(p) && (createWords.test(p) || improveWords.test(p))) {
    return hasActiveProject ? 'improve' : 'create';
  }
  return null;
}

export function parseAssistantHtmlArtifact(
  fullText: string,
  hasActiveProject: boolean
): ParsedHtmlArtifact {
  const startMarker = '```html';
  const startIdx = fullText.indexOf(startMarker);

  if (startIdx === -1) {
    return {
      hasHtmlBlock: false,
      isComplete: false,
      title: '',
      description: '',
      mode: hasActiveProject ? 'improve' : 'create',
      summary: '',
      html: '',
      displayProse: fullText,
    };
  }

  const afterStart = fullText.slice(startIdx + startMarker.length);
  const newlineAfterMarker = afterStart.indexOf('\n');
  const codeStart = newlineAfterMarker >= 0 ? startIdx + startMarker.length + newlineAfterMarker + 1 : startIdx + startMarker.length;

  const rest = fullText.slice(codeStart);
  const endMarkerIdx = rest.indexOf('```');
  const isComplete = endMarkerIdx !== -1;
  const html = (isComplete ? rest.slice(0, endMarkerIdx) : rest).trim();

  // Extract metadata comment if present
  let title = '';
  let description = '';
  let mode: 'create' | 'improve' = hasActiveProject ? 'improve' : 'create';
  let summary = '';

  const metaMatch = html.match(/<!--\s*AURAMIND_APP:\s*(\{[\s\S]*?\})\s*-->/);
  if (metaMatch) {
    try {
      const parsed = JSON.parse(metaMatch[1]) as {
        title?: string;
        description?: string;
        mode?: string;
        summary?: string;
      };
      if (typeof parsed.title === 'string') title = parsed.title.trim();
      if (typeof parsed.description === 'string') description = parsed.description.trim();
      if (parsed.mode === 'improve' || parsed.mode === 'create') mode = parsed.mode;
      if (typeof parsed.summary === 'string') summary = parsed.summary.trim();
    } catch {
      // Metadata JSON might still be streaming mid-chunk
    }
  }

  if (!title) {
    const titleTagMatch = html.match(/<title>([^<]+)<\/title>/i);
    if (titleTagMatch) title = titleTagMatch[1].trim();
  }

  // Strip raw HTML block from prose for crisp tablet reading
  const before = fullText.slice(0, startIdx).trim();
  const after = isComplete ? rest.slice(endMarkerIdx + 3).trim() : '';
  const displayProse = [before, after].filter(Boolean).join('\n\n').trim();

  return {
    hasHtmlBlock: true,
    isComplete,
    title: title || 'Aplicación AuraMind',
    description: description || 'Aplicación web interactiva optimizada para tablet Lenovo.',
    mode,
    summary: summary || (mode === 'improve' ? 'Mejoras aplicadas desde el chat' : 'Versión inicial generada'),
    html,
    displayProse,
  };
}

const STARTER_HTML = `<!-- AURAMIND_APP: {"title":"Cuaderno Táctil Lenovo","description":"Notas rápidas, tareas táctiles y pizarra fluida para lápiz óptico.","mode":"create","summary":"Versión inicial interactiva"} -->
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Cuaderno Táctil Lenovo</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      background: linear-gradient(145deg, #0b1220 0%, #111c32 55%, #0d1628 100%);
      color: #f1f5f9;
      min-height: 100vh;
      padding: 20px;
    }
    .shell {
      max-width: 920px;
      margin: 0 auto;
      display: grid;
      gap: 16px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px 20px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 18px;
      backdrop-filter: blur(18px);
    }
    h1 { font-size: 1.25rem; font-weight: 600; letter-spacing: -0.02em; }
    .sub { font-size: 0.8rem; color: #94a3b8; }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }
    .card {
      background: rgba(255,255,255,0.05);
      border: 1px solid rgba(255,255,255,0.11);
      border-radius: 18px;
      padding: 18px;
      backdrop-filter: blur(18px);
    }
    .card h2 { font-size: 0.95rem; font-weight: 600; margin-bottom: 12px; color: #e2e8f0; }
    .row { display: flex; gap: 8px; margin-bottom: 12px; }
    input[type="text"] {
      flex: 1;
      background: rgba(15,23,42,0.7);
      border: 1px solid rgba(255,255,255,0.14);
      border-radius: 12px;
      padding: 11px 14px;
      color: #f8fafc;
      font-size: 0.9rem;
      outline: none;
    }
    input[type="text"]:focus { border-color: #3b82f6; }
    button {
      background: #2563eb;
      color: #fff;
      border: none;
      border-radius: 12px;
      padding: 11px 16px;
      font-weight: 600;
      font-size: 0.85rem;
      cursor: pointer;
      transition: transform 0.15s ease, background 0.15s ease;
    }
    button:hover { background: #3b82f6; }
    button:active { transform: scale(0.97); }
    button.ghost {
      background: rgba(255,255,255,0.08);
      color: #e2e8f0;
      padding: 8px 12px;
    }
    ul { list-style: none; display: grid; gap: 8px; max-height: 240px; overflow-y: auto; }
    li {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      background: rgba(15,23,42,0.45);
      border: 1px solid rgba(255,255,255,0.07);
      border-radius: 12px;
      cursor: pointer;
    }
    li.done span { text-decoration: line-through; color: #64748b; }
    .dot {
      width: 18px;
      height: 18px;
      border-radius: 6px;
      border: 2px solid #60a5fa;
      flex-shrink: 0;
    }
    li.done .dot { background: #3b82f6; border-color: #3b82f6; }
    canvas {
      width: 100%;
      height: 220px;
      background: #0f172a;
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 14px;
      touch-action: none;
      cursor: crosshair;
      display: block;
    }
    .toolbar { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; gap: 8px; }
    .swatches { display: flex; gap: 8px; }
    .swatch {
      width: 26px;
      height: 26px;
      border-radius: 999px;
      border: 2px solid transparent;
      cursor: pointer;
    }
    .swatch.active { border-color: #fff; transform: scale(1.1); }
  </style>
</head>
<body>
  <div class="shell">
    <header>
      <div>
        <h1>Cuaderno Táctil Lenovo</h1>
        <p class="sub">Optimizado para pantalla táctil y lápiz óptico · Ejecutándose dentro de AuraMind Nexus</p>
      </div>
      <span id="counter" style="font-size:0.85rem;color:#93c5fd;font-variant-numeric:tabular-nums;">2 pendientes</span>
    </header>

    <div class="grid">
      <section class="card">
        <h2>Notas y tareas rápidas</h2>
        <div class="row">
          <input id="taskInput" type="text" placeholder="Escribe una idea o tarea..." />
          <button id="addBtn">Agregar</button>
        </div>
        <ul id="list"></ul>
      </section>

      <section class="card">
        <h2>Boceto rápido (dedo o lápiz)</h2>
        <canvas id="pad" width="520" height="220"></canvas>
        <div class="toolbar">
          <div class="swatches">
            <button class="swatch active" data-color="#60a5fa" style="background:#60a5fa" aria-label="Azul"></button>
            <button class="swatch" data-color="#f8fafc" style="background:#f8fafc" aria-label="Blanco"></button>
            <button class="swatch" data-color="#34d399" style="background:#34d399" aria-label="Verde"></button>
            <button class="swatch" data-color="#fbbf24" style="background:#fbbf24" aria-label="Ámbar"></button>
          </div>
          <button class="ghost" id="clearBtn">Limpiar pizarra</button>
        </div>
      </section>
    </div>
  </div>

  <script>
    const tasks = [
      { text: 'Probar modo voz con avatar realista', done: false },
      { text: 'Pedir una mejora desde el chat izquierdo', done: false }
    ];
    const list = document.getElementById('list');
    const counter = document.getElementById('counter');
    const input = document.getElementById('taskInput');

    function render() {
      list.innerHTML = '';
      tasks.forEach((t, i) => {
        const li = document.createElement('li');
        if (t.done) li.className = 'done';
        const dot = document.createElement('div');
        dot.className = 'dot';
        const span = document.createElement('span');
        span.textContent = t.text;
        li.appendChild(dot);
        li.appendChild(span);
        li.onclick = () => { tasks[i].done = !tasks[i].done; render(); };
        list.appendChild(li);
      });
      const pending = tasks.filter(t => !t.done).length;
      counter.textContent = pending + (pending === 1 ? ' pendiente' : ' pendientes');
    }
    document.getElementById('addBtn').onclick = () => {
      const val = input.value.trim();
      if (!val) return;
      tasks.unshift({ text: val, done: false });
      input.value = '';
      render();
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('addBtn').click(); });
    render();

    const canvas = document.getElementById('pad');
    const ctx = canvas.getContext('2d');
    let drawing = false;
    let color = '#60a5fa';
    function getPos(e) {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height)
      };
    }
    canvas.addEventListener('pointerdown', e => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    });
    canvas.addEventListener('pointermove', e => {
      if (!drawing) return;
      const p = getPos(e);
      ctx.strokeStyle = color;
      ctx.lineWidth = e.pointerType === 'pen' ? Math.max(2, (e.pressure || 0.5) * 7) : 3.2;
      ctx.lineCap = 'round';
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
    const stop = () => { drawing = false; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    document.getElementById('clearBtn').onclick = () => ctx.clearRect(0, 0, canvas.width, canvas.height);
    document.querySelectorAll('.swatch').forEach(sw => {
      sw.onclick = () => {
        document.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
        sw.classList.add('active');
        color = sw.dataset.color;
      };
    });
  </script>
</body>
</html>`;

export const STARTER_PROJECT: StudioProject = {
  id: 'starter-nexus-notes',
  title: 'Cuaderno Táctil Lenovo',
  description: 'Ejemplo inicial interactivo listo para probar, editar por voz o exportar a APK/GitHub.',
  html: STARTER_HTML,
  currentVersion: 'v1.0.0',
  createdAt: Date.now() - 1000 * 60 * 12,
  updatedAt: Date.now() - 1000 * 60 * 12,
  versions: [
    {
      version: 'v1.0.0',
      summary: 'Versión inicial con notas rápidas, tareas táctiles y pizarra para lápiz óptico.',
      createdAt: Date.now() - 1000 * 60 * 12,
      html: STARTER_HTML,
    },
  ],
};
