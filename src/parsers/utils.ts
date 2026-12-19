const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const BASE64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < BASE64_CHARS.length; i += 1) {
  BASE64_LOOKUP[BASE64_CHARS.charCodeAt(i)] = i;
}

export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx === -1) return '';
  return fileName.slice(idx + 1).trim().toLowerCase();
}

export function stripExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx <= 0) return fileName.trim();
  return fileName.slice(0, idx).trim();
}

export function getParentDirUri(fileUri: string): string {
  const idx = fileUri.lastIndexOf('/');
  if (idx <= 0) return fileUri;
  return fileUri.slice(0, idx + 1);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

export function decodeXmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  let pad = 0;
  if (cleaned.endsWith('==')) pad = 2;
  else if (cleaned.endsWith('=')) pad = 1;

  const byteLength = Math.max(0, Math.floor((cleaned.length * 3) / 4) - pad);
  const bytes = new Uint8Array(byteLength);

  let out = 0;
  for (let i = 0; i < cleaned.length; i += 4) {
    const c1 = cleaned.charCodeAt(i);
    const c2 = cleaned.charCodeAt(i + 1);
    const c3 = cleaned.charCodeAt(i + 2);
    const c4 = cleaned.charCodeAt(i + 3);

    const v1 = c1 < 128 ? BASE64_LOOKUP[c1] : -1;
    const v2 = c2 < 128 ? BASE64_LOOKUP[c2] : -1;
    const v3 = c3 < 128 ? BASE64_LOOKUP[c3] : -1;
    const v4 = c4 < 128 ? BASE64_LOOKUP[c4] : -1;

    if (v1 < 0 || v2 < 0) break;
    const triple =
      (v1 << 18) | (v2 << 12) | ((v3 >= 0 ? v3 : 0) << 6) | (v4 >= 0 ? v4 : 0);

    if (out < byteLength) bytes[out++] = (triple >> 16) & 0xff;
    if (v3 >= 0 && out < byteLength) bytes[out++] = (triple >> 8) & 0xff;
    if (v4 >= 0 && out < byteLength) bytes[out++] = triple & 0xff;
  }

  return bytes;
}

export function bytesToLatin1(bytes: Uint8Array): string {
  const chunkSize = 8192;
  let result = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    result += String.fromCharCode(...Array.from(slice));
  }
  return result;
}

export function escapeRegex(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}