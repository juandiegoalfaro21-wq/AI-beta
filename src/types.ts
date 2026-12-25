export type ThemeMode = 'dark' | 'light';
export type AvatarMode = 'persona' | 'normal';
export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';
export type LayoutMode = 'split' | 'chat' | 'preview';
export type RightPanelTab = 'preview' | 'code' | 'projects' | 'versions' | 'apk';
export type PreviewDevice = 'tablet-landscape' | 'tablet-portrait' | 'mobile';
export type BuildStatus = 'idle' | 'creating' | 'improving' | 'ready' | 'error';

export type VoiceOptionId = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export interface VoiceOption {
  id: VoiceOptionId;
  label: string;
  tone: string;
  language: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  kind: 'image' | 'document' | 'text' | 'sketch';
  /** Base64 payload without data URI prefix for images/documents */
  dataBase64?: string;
  /** Preview data URI for images/sketches */
  previewUrl?: string;
  /** Text content for text/code files */
  textContent?: string;
  sizeBytes: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  attachments?: AttachmentItem[];
  linkedProjectId?: string;
  linkedVersion?: string;
  spokenSummary?: string;
  isError?: boolean;
}

export interface ProjectVersion {
  version: string;
  html: string;
  summary: string;
  createdAt: number;
}

export interface GitHubPublishInfo {
  repoName: string;
  owner: string;
  repoUrl: string;
  actionsUrl: string;
  releasesUrl: string;
  publishedVersion: string;
  publishedAt: number;
  apkName: string;
  isPrivate: boolean;
}

export interface StudioProject {
  id: string;
  title: string;
  description: string;
  html: string;
  currentVersion: string;
  versions: ProjectVersion[];
  createdAt: number;
  updatedAt: number;
  github?: GitHubPublishInfo;
}

export interface ConversationThread {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
}
