import type {AvatarMode, ConversationThread, StudioProject, ThemeMode, VoiceOptionId} from '../types';
import {STARTER_PROJECT} from './appParser';

const KEYS = {
  theme: 'auramind_theme_v1',
  avatarMode: 'auramind_avatar_mode_v1',
  voiceId: 'auramind_voice_id_v1',
  autoSpeak: 'auramind_auto_speak_v1',
  threads: 'auramind_threads_v1',
  projects: 'auramind_projects_v1',
  activeThreadId: 'auramind_active_thread_v1',
  activeProjectId: 'auramind_active_project_v1',
} as const;

export function loadStoredTheme(): ThemeMode {
  try {
    const val = localStorage.getItem(KEYS.theme);
    return val === 'light' || val === 'dark' ? val : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveStoredTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(KEYS.theme, theme);
  } catch {
    // ignore storage errors
  }
}

export function loadStoredAvatarMode(): AvatarMode {
  try {
    const val = localStorage.getItem(KEYS.avatarMode);
    return val === 'persona' || val === 'normal' ? val : 'persona';
  } catch {
    return 'persona';
  }
}

export function saveStoredAvatarMode(mode: AvatarMode): void {
  try {
    localStorage.setItem(KEYS.avatarMode, mode);
  } catch {
    // ignore
  }
}

export function loadStoredVoiceId(): VoiceOptionId {
  try {
    const val = localStorage.getItem(KEYS.voiceId);
    if (val === 'Kore' || val === 'Zephyr' || val === 'Puck' || val === 'Charon' || val === 'Fenrir') {
      return val;
    }
    return 'Kore';
  } catch {
    return 'Kore';
  }
}

export function saveStoredVoiceId(voice: VoiceOptionId): void {
  try {
    localStorage.setItem(KEYS.voiceId, voice);
  } catch {
    // ignore
  }
}

export function loadStoredAutoSpeak(): boolean {
  try {
    const val = localStorage.getItem(KEYS.autoSpeak);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function saveStoredAutoSpeak(value: boolean): void {
  try {
    localStorage.setItem(KEYS.autoSpeak, String(value));
  } catch {
    // ignore
  }
}

export function loadStoredThreads(): ConversationThread[] {
  try {
    const raw = localStorage.getItem(KEYS.threads);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ConversationThread[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredThreads(threads: ConversationThread[]): void {
  try {
    // Strip heavy base64 images before persisting to localStorage to stay within quota
    const sanitized = threads.slice(0, 20).map((t) => ({
      ...t,
      messages: t.messages.slice(-40).map((m) => ({
        ...m,
        attachments: m.attachments?.map((a) => ({
          ...a,
          dataBase64: undefined,
          previewUrl: a.previewUrl && a.previewUrl.length < 180000 ? a.previewUrl : undefined,
        })),
      })),
    }));
    localStorage.setItem(KEYS.threads, JSON.stringify(sanitized));
  } catch {
    // ignore quota errors
  }
}

export function loadStoredProjects(): StudioProject[] {
  try {
    const raw = localStorage.getItem(KEYS.projects);
    if (!raw) return [STARTER_PROJECT];
    const parsed = JSON.parse(raw) as StudioProject[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [STARTER_PROJECT];
  } catch {
    return [STARTER_PROJECT];
  }
}

export function saveStoredProjects(projects: StudioProject[]): void {
  try {
    localStorage.setItem(KEYS.projects, JSON.stringify(projects.slice(0, 25)));
  } catch {
    // ignore quota errors
  }
}

export function loadActiveIds(): {threadId: string | null; projectId: string | null} {
  try {
    return {
      threadId: localStorage.getItem(KEYS.activeThreadId),
      projectId: localStorage.getItem(KEYS.activeProjectId),
    };
  } catch {
    return {threadId: null, projectId: null};
  }
}

export function saveActiveIds(threadId: string | null, projectId: string | null): void {
  try {
    if (threadId) localStorage.setItem(KEYS.activeThreadId, threadId);
    if (projectId) localStorage.setItem(KEYS.activeProjectId, projectId);
  } catch {
    // ignore
  }
}
