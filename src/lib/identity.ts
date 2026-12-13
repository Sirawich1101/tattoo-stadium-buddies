import { UserIdentity } from '../types';
import { MAX_NICKNAME_LENGTH, validateNickname } from './safety';

const STORAGE_PREFIX = 'tattoo_stadium_';
const IDENTITY_STORAGE_KEY = 'tattoo_stadium_identity_v1';
const REPORTED_STORAGE_KEY = 'tattoo_stadium_reported_v1';
const WELCOME_SEEN_KEY = 'tattoo_stadium_entry_gate_v2';
const LAST_SEND_STORAGE_KEY = 'tattoo_stadium_last_send_v1';

const MAX_REPORTED_HISTORY = 200;
const CLIENT_ID_REGEX = /^[A-Za-z0-9_-]{8,64}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

// 32 wholesome, zero-profanity Thai concertgoer nicknames (all <= 16 chars so "<name> #99" <= 20 chars)
export const CONCERT_NICKNAME_POOL = [
  'พกยาดมเข้าสนาม',
  'ขาหมูไม่เอาหนัง',
  'ทีมปีนดอยราชมัง',
  'รถติดหน้าราม',
  'ลางานมาร้องฟ้า',
  'แบตสำรองเต็มร้อย',
  'ลูกชิ้นหน้า กกท',
  'กดบัตรมือสั่น',
  'เสียงหายแต่ใจสู้',
  'กัปตันเกาะร้าง',
  'ชาวนัวปวดหลัง',
  'วินหน้าหัวหมาก',
  'โกหกบอสมาดูคอน',
  'ทีมซ้อมร้องในรถ',
  'พัดลมเบอร์สาม',
  'ยืนรอตั้งแต่บ่าย',
  'ร้องเพี้ยนแต่ดัง',
  'ชาวนัวไฟฉายพร้อม',
  'น้ำเกลือแร่พร้อม',
  'หน่วยยาดมราชมัง',
  'รอเพลงจำทำไม',
  'ขอเพลงขาหมูหน่อย',
  'พกเสื้อกันฝนมา',
  'นั่งไกลแต่ใจใกล้',
  'ชาวนัวมาคนเดียว',
  'กระโดดจนปวดเข่า',
  'หลงทางหน้าสนาม',
  'ยืนขาเปื่อยแล้ว',
  'เด็กหน้าลำโพง',
  'ทีมรออังกอร์',
  'จงเพราะทุกเพลง',
  'ซ้อมร้องมาทั้งปี',
] as const;

export const AVATAR_COLORS = [
  '#FCD36A',
  '#7EC8E3',
  '#F5A97F',
  '#76C7A3',
  '#D96B6B',
  '#E5C07B',
  '#93C5FD',
  '#FCA5A5',
];

const memoryStorage = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const value = localStorage.getItem(key);
      if (value !== null) return value;
    }
  } catch {
    // Fall back when localStorage throws SecurityError in restricted WebViews
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      const value = sessionStorage.getItem(key);
      if (value !== null) return value;
    }
  } catch {
    // Fall back to in-memory map
  }

  return memoryStorage.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  memoryStorage.set(key, value);

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
      return;
    }
  } catch {
    // Try sessionStorage when localStorage throws SecurityError or QuotaExceededError
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, value);
    }
  } catch {
    // In-memory map already stores the value for this session
  }
}

function removePrefixedKeys(storage: Storage | undefined, prefix: string): void {
  if (!storage) return;
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(prefix)) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore restricted storage access
  }
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function pickRandomAvatarColor(): string {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

export function generateRandomNickname(excludeCurrent?: string): string {
  const currentBase = excludeCurrent?.replace(/\s*#\d+$/, '').trim();
  const candidates =
    currentBase && CONCERT_NICKNAME_POOL.length > 1
      ? CONCERT_NICKNAME_POOL.filter((item) => item !== currentBase)
      : CONCERT_NICKNAME_POOL;
  const prefix = candidates[Math.floor(Math.random() * candidates.length)];
  const num = String(Math.floor(Math.random() * 99) + 1).padStart(2, '0');
  return `${prefix} #${num}`;
}

export function getOrCreateIdentity(): UserIdentity {
  try {
    const raw = safeGetItem(IDENTITY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserIdentity>;
      const validClientId =
        typeof parsed.clientId === 'string' && CLIENT_ID_REGEX.test(parsed.clientId.trim())
          ? parsed.clientId.trim()
          : null;
      const validSecret =
        typeof parsed.authorSecret === 'string' && parsed.authorSecret.trim().length >= 16
          ? parsed.authorSecret.trim()
          : null;
      const validColor =
        typeof parsed.avatarColor === 'string' && HEX_COLOR_REGEX.test(parsed.avatarColor.trim())
          ? parsed.avatarColor.trim()
          : null;
      const rawNick = typeof parsed.nickname === 'string' ? parsed.nickname.trim().slice(0, MAX_NICKNAME_LENGTH) : '';
      const nickCheck = validateNickname(rawNick);

      if (validClientId && validSecret && validColor && nickCheck.valid) {
        const resolved: UserIdentity = {
          clientId: validClientId,
          authorSecret: validSecret,
          nickname: nickCheck.cleaned,
          avatarColor: validColor,
        };
        if (
          resolved.clientId !== parsed.clientId ||
          resolved.authorSecret !== parsed.authorSecret ||
          resolved.nickname !== parsed.nickname ||
          resolved.avatarColor !== parsed.avatarColor
        ) {
          saveIdentity(resolved);
        }
        return resolved;
      }

      if (validClientId || nickCheck.valid || validColor) {
        const healed: UserIdentity = {
          clientId: validClientId ?? generateUuid(),
          authorSecret: validSecret ?? `${generateUuid()}-${generateUuid()}`.slice(0, 48),
          nickname: nickCheck.valid ? nickCheck.cleaned : generateRandomNickname(),
          avatarColor: validColor ?? pickRandomAvatarColor(),
        };
        return saveIdentity(healed);
      }
    }
  } catch {
    // Fallback to generating fresh identity
  }

  const fresh: UserIdentity = {
    clientId: generateUuid(),
    authorSecret: `${generateUuid()}-${generateUuid()}`.slice(0, 48),
    nickname: generateRandomNickname(),
    avatarColor: pickRandomAvatarColor(),
  };
  return saveIdentity(fresh);
}

export function saveIdentity(identity: UserIdentity): UserIdentity {
  const validClientId =
    typeof identity.clientId === 'string' && CLIENT_ID_REGEX.test(identity.clientId.trim())
      ? identity.clientId.trim()
      : generateUuid();
  const validSecret =
    typeof identity.authorSecret === 'string' && identity.authorSecret.trim().length >= 16
      ? identity.authorSecret.trim()
      : `${generateUuid()}-${generateUuid()}`.slice(0, 48);
  const trimmedNick = (identity.nickname ?? '').trim().slice(0, MAX_NICKNAME_LENGTH);
  const nickCheck = validateNickname(trimmedNick);
  const validColor =
    typeof identity.avatarColor === 'string' && HEX_COLOR_REGEX.test(identity.avatarColor.trim())
      ? identity.avatarColor.trim()
      : pickRandomAvatarColor();

  const sanitized: UserIdentity = {
    clientId: validClientId,
    authorSecret: validSecret,
    nickname: nickCheck.valid ? nickCheck.cleaned : generateRandomNickname(),
    avatarColor: validColor,
  };
  safeSetItem(IDENTITY_STORAGE_KEY, JSON.stringify(sanitized));
  return sanitized;
}

export function getReportedMessageIds(): Set<string> {
  try {
    const raw = safeGetItem(REPORTED_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr)) {
        const validIds = arr.filter((id): id is string => typeof id === 'string' && id.length > 0);
        return new Set(validIds.slice(-MAX_REPORTED_HISTORY));
      }
    }
  } catch {
    // Ignore malformed JSON
  }
  return new Set();
}

export function markMessageAsReportedLocally(messageId: string): void {
  if (!messageId) return;
  const set = getReportedMessageIds();
  set.delete(messageId);
  set.add(messageId);
  const capped = Array.from(set).slice(-MAX_REPORTED_HISTORY);
  safeSetItem(REPORTED_STORAGE_KEY, JSON.stringify(capped));
}

export function hasSeenWelcomeNotice(): boolean {
  return safeGetItem(WELCOME_SEEN_KEY) === 'true';
}

export function markWelcomeNoticeSeen(): void {
  safeSetItem(WELCOME_SEEN_KEY, 'true');
}

export function getLastSendTimestamp(): number {
  const raw = safeGetItem(LAST_SEND_STORAGE_KEY);
  if (!raw) return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  // Guard against future clock skew
  if (parsed > Date.now() + 60_000) return 0;
  return parsed;
}

export function setLastSendTimestamp(timestamp: number = Date.now()): void {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return;
  safeSetItem(LAST_SEND_STORAGE_KEY, String(Math.floor(timestamp)));
}

export function clearAppStorage(): void {
  for (const key of Array.from(memoryStorage.keys())) {
    if (key.startsWith(STORAGE_PREFIX)) {
      memoryStorage.delete(key);
    }
  }
  removePrefixedKeys(typeof localStorage !== 'undefined' ? localStorage : undefined, STORAGE_PREFIX);
  removePrefixedKeys(typeof sessionStorage !== 'undefined' ? sessionStorage : undefined, STORAGE_PREFIX);
}
