import { ALL_ZONE_IDS } from '../data/stadiumData';
import {
  AdminAnalytics,
  ChatMessage,
  MajorZoneId,
  MessageReport,
  ZoneActivityMap,
  ZoneRoomCounts,
} from '../types';
import {
  validateBuddyCardNote,
  validateChatMessage,
  validateContactHandle,
  validateNickname,
} from './safety';

const DEMO_MESSAGES_KEY = 'tattoo_stadium_demo_messages_v4';
const DEMO_REPORTS_KEY = 'tattoo_stadium_demo_reports_v2';

const SEED_NOW = Date.now();
const minsAgo = (m: number) => new Date(SEED_NOW - m * 60_000).toISOString();

const SEED_MESSAGES: ChatMessage[] = [
  {
    id: 'demo-msg-1',
    zone_id: 'A1',
    sub_block: 'A1',
    client_id: 'seed-u1',
    nickname: 'พกยาดมเข้าสนาม #17',
    avatar_color: '#FCD36A',
    content: 'ใครลงหลุม A1 ไปคนเดียวบ้างครับ นัดเจอกันหน้าประตูตอนบ่าย 3 มั้ย จะได้ช่วยกันจองคิวเข้าพร้อมกัน!',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(42),
  },
  {
    id: 'demo-msg-2',
    zone_id: 'A1',
    sub_block: 'A1',
    client_id: 'seed-u2',
    nickname: 'ขาหมูไม่เอาหนัง #48',
    avatar_color: '#7EC8E3',
    content: 'ไปคนเดียวเหมือนกันค่า หาเพื่อนยืนรอเข้าหลุม A1 ด้วยกัน เดี๋ยวตั้งกลุ่มคุยกันได้เลย',
    message_type: 'buddy_card',
    contact_platform: 'instagram',
    contact_handle: 'nuafan_a1',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(28),
  },
  {
    id: 'demo-msg-3',
    zone_id: 'A2',
    sub_block: 'A2',
    client_id: 'seed-u3',
    nickname: 'วินหน้าหัวหมาก #61',
    avatar_color: '#F5A97F',
    content: 'โซน A2 มีใครไปจากรถไฟฟ้าหัวหมากบ้าง แชร์แกร็บเข้าสนามกันได้นะ',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(55),
  },
  {
    id: 'demo-msg-4',
    zone_id: 'B',
    sub_block: 'B',
    client_id: 'seed-u4',
    nickname: 'ทีมซ้อมร้องในรถ #82',
    avatar_color: '#7EC8E3',
    content: 'ยืน B สบายๆ ไม่เบียดมาก ใครอยากตั้งตี้ร้องเพลงดังๆ ท้ายแถวทักมาได้เลยครับ',
    message_type: 'buddy_card',
    contact_platform: 'line',
    contact_handle: 'tattoo_b2000',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(19),
  },
  {
    id: 'demo-msg-w2-major-1',
    zone_id: 'W2',
    sub_block: null,
    client_id: 'seed-u10',
    nickname: 'เสียงหายแต่ใจสู้ #11',
    avatar_color: '#76C7A3',
    content: 'ห้องรวมโซนใหญ่ W2 ใครลงแอร์พอร์ตลิงก์หัวหมากตอนบ่าย 3 บ้าง นัดเดินเข้าประตูฝั่ง W พร้อมกันมั้ยครับ',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(46),
  },
  {
    id: 'demo-msg-w2-major-2',
    zone_id: 'W2',
    sub_block: null,
    client_id: 'seed-u11',
    nickname: 'พัดลมเบอร์สาม #54',
    avatar_color: '#E5C07B',
    content: 'รวมพลชาว W2 ค่า มีใครมาก่อนประตูเปิดบ้าง มานั่งพักเม้าท์รอกันแถวหน้าสนามได้นะ',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(21),
  },
  {
    id: 'demo-msg-5',
    zone_id: 'W2',
    sub_block: 'W2H',
    client_id: 'seed-u5',
    nickname: 'ชาวนัวมาคนเดียว #09',
    avatar_color: '#76C7A3',
    content: 'หาเพื่อนบล็อก W2H ค่าา นั่งคนเดียวแถวกลางๆ ใครอยู่ W2H เหมือนกันแวะมาทักทายกันได้นะ!',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(35),
  },
  {
    id: 'demo-msg-6',
    zone_id: 'W2',
    sub_block: 'W2I',
    client_id: 'seed-u6',
    nickname: 'ลูกชิ้นหน้า กกท #34',
    avatar_color: '#93C5FD',
    content: 'อยู่ W2I ครับ! ไปถึงหน้าสนามประมาณ 16.30 น. หาอะไรกินแถว กกท. ก่อนเข้าได้นะ',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(14),
  },
  {
    id: 'demo-msg-w2j-1',
    zone_id: 'W2',
    sub_block: 'W2J',
    client_id: 'seed-u12',
    nickname: 'แบตสำรองเต็มร้อย #63',
    avatar_color: '#7EC8E3',
    content: 'ทีมบล็อก W2J แถวกลางมีใครมาคนเดียวบ้างครับ อยากหาเพื่อนช่วยถ่ายรูปก่อนคอนเริ่ม',
    message_type: 'buddy_card',
    contact_platform: 'x',
    contact_handle: 'nua_w2j',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(11),
  },
  {
    id: 'demo-msg-e1-major-1',
    zone_id: 'E1',
    sub_block: null,
    client_id: 'seed-u13',
    nickname: 'รถติดหน้าราม #41',
    avatar_color: '#F5A97F',
    content: 'ห้องรวมโซนใหญ่ E1 มีใครมาจากทางรามคำแหงบ้าง รถเริ่มติดหรือยังครับ จะได้เผื่อเวลาออกเร็วหน่อย',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(52),
  },
  {
    id: 'demo-msg-7',
    zone_id: 'E1',
    sub_block: 'E1C',
    client_id: 'seed-u7',
    nickname: 'ลางานมาร้องฟ้า #22',
    avatar_color: '#F5A97F',
    content: 'E1C มุมสวยมากกก มีใครไปคนเดียวบล็อก E1C บ้าง มานั่งเม้าท์รอคอนเริ่มกันครับ',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(48),
  },
  {
    id: 'demo-msg-n1-major-1',
    zone_id: 'N1',
    sub_block: null,
    client_id: 'seed-u14',
    nickname: 'ชาวนัวไฟฉายพร้อม #88',
    avatar_color: '#FCD36A',
    content: 'ชาว N1 ห้องใหญ่รวมตัว! นัดถ่ายรูปหมู่ตรงลานหน้าสแตนด์ N ตอน 17.00 น. กันมั้ยครับ',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(58),
  },
  {
    id: 'demo-msg-8',
    zone_id: 'N1',
    sub_block: 'N1G',
    client_id: 'seed-u8',
    nickname: 'ขอเพลงขาหมูหน่อย #77',
    avatar_color: '#E5C07B',
    content: 'N1G ตรงกลางเป๊ะเลย! ใครอยู่บล็อก N1G เจอกันครับ เตรียมเสียงมาร้องฟ้าและขาหมูเต็มที่',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(64),
  },
  {
    id: 'demo-msg-9',
    zone_id: 'E3',
    sub_block: 'E3H',
    client_id: 'seed-u9',
    nickname: 'ทีมปีนดอยราชมัง #15',
    avatar_color: '#D96B6B',
    content: 'บัตร 1,500 สุดท้ายแล้วเธอต้องปีน 555 ใครขึ้นดอย E3H ไปด้วยกันมั้ย จะได้ช่วยพยุงขึ้นบันได',
    report_count: 0,
    is_hidden: false,
    created_at: minsAgo(25),
  },
];

type DemoListener = () => void;
const listeners = new Set<DemoListener>();

let memoryMessages: ChatMessage[] | null = null;
let memoryReports: MessageReport[] | null = null;

function notifyListeners() {
  listeners.forEach((fn) => fn());
}

function safeReadJson<T>(key: string): T | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as T;
    }
  } catch {
    // Fall back to sessionStorage / memory when localStorage throws SecurityError
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(key);
      if (raw) return JSON.parse(raw) as T;
    }
  } catch {
    // Fall back to in-memory cache
  }

  return null;
}

function safeWriteJson(key: string, value: unknown): void {
  const serialized = JSON.stringify(value);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, serialized);
      return;
    }
  } catch {
    // Fall back when localStorage throws QuotaExceededError or SecurityError
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, serialized);
    }
  } catch {
    // Kept safely in memory cache
  }
}

export function subscribeDemoStore(listener: DemoListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDemoMessages(): ChatMessage[] {
  const stored = safeReadJson<ChatMessage[]>(DEMO_MESSAGES_KEY);
  if (Array.isArray(stored)) {
    memoryMessages = stored;
    return stored;
  }
  if (memoryMessages) {
    return memoryMessages;
  }
  const initial = [...SEED_MESSAGES];
  saveDemoMessages(initial);
  return initial;
}

function saveDemoMessages(messages: ChatMessage[]) {
  memoryMessages = messages;
  safeWriteJson(DEMO_MESSAGES_KEY, messages);
  notifyListeners();
}

export function getDemoReports(): MessageReport[] {
  const stored = safeReadJson<MessageReport[]>(DEMO_REPORTS_KEY);
  if (Array.isArray(stored)) {
    memoryReports = stored;
    return stored;
  }
  return memoryReports ?? [];
}

function saveDemoReports(reports: MessageReport[]) {
  memoryReports = reports;
  safeWriteJson(DEMO_REPORTS_KEY, reports);
  notifyListeners();
}

export function addDemoMessage(
  msg: Omit<ChatMessage, 'id' | 'report_count' | 'is_hidden' | 'created_at'>
): ChatMessage {
  const isBuddyCard = msg.message_type === 'buddy_card';
  const contentCheck = isBuddyCard
    ? validateBuddyCardNote(msg.content)
    : validateChatMessage(msg.content);
  if (!contentCheck.valid) {
    throw new Error(contentCheck.error || 'ข้อความไม่ผ่านการตรวจสอบความปลอดภัย');
  }
  const nicknameCheck = validateNickname(msg.nickname);
  if (!nicknameCheck.valid) {
    throw new Error(nicknameCheck.error || 'ชื่อเล่นไม่ผ่านการตรวจสอบความปลอดภัย');
  }

  let cleanedHandle: string | null = null;
  let cleanedPlatform = isBuddyCard ? msg.contact_platform ?? null : null;
  if (isBuddyCard) {
    if (cleanedPlatform !== 'instagram' && cleanedPlatform !== 'x' && cleanedPlatform !== 'line') {
      throw new Error('กรุณาเลือกช่องทางติดต่อ (IG / X / LINE)');
    }
    const handleCheck = validateContactHandle(msg.contact_handle ?? '');
    if (!handleCheck.valid) {
      throw new Error(handleCheck.error || 'รูปแบบ Username / ID ไม่ถูกต้อง');
    }
    cleanedHandle = handleCheck.cleaned;
  } else {
    cleanedPlatform = null;
  }

  const all = getDemoMessages();
  const created: ChatMessage = {
    ...msg,
    message_type: isBuddyCard ? 'buddy_card' : 'chat',
    contact_platform: cleanedPlatform,
    contact_handle: cleanedHandle,
    nickname: nicknameCheck.cleaned,
    content: contentCheck.cleaned,
    id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    report_count: 0,
    is_hidden: false,
    created_at: new Date().toISOString(),
  };
  saveDemoMessages([...all, created]);
  return created;
}

export function reportDemoMessage(
  messageId: string,
  reporterClientId: string,
  reason: string
): {
  ok: boolean;
  duplicate?: boolean;
  selfReport?: boolean;
  alreadyHidden?: boolean;
  error?: string;
} {
  const messages = getDemoMessages();
  const target = messages.find((m) => m.id === messageId);
  if (!target) {
    return { ok: false, error: 'ไม่พบข้อความที่ต้องการรายงาน' };
  }
  if (target.client_id === reporterClientId) {
    return {
      ok: false,
      selfReport: true,
      error: 'ไม่สามารถรายงานข้อความของตัวเองได้',
    };
  }
  if (target.is_hidden) {
    return {
      ok: false,
      alreadyHidden: true,
      error: 'ข้อความนี้ถูกซ่อนไปแล้ว',
    };
  }

  const reports = getDemoReports();
  const exists = reports.some(
    (r) => r.message_id === messageId && r.reporter_client_id === reporterClientId
  );
  if (exists) {
    return {
      ok: false,
      duplicate: true,
      error: 'คุณได้รายงานข้อความนี้ไปแล้ว',
    };
  }

  const nextReport: MessageReport = {
    id: `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    message_id: messageId,
    reporter_client_id: reporterClientId,
    reason,
    created_at: new Date().toISOString(),
  };
  const updatedReports = [...reports, nextReport];
  const uniqueCount = updatedReports.filter((r) => r.message_id === messageId).length;

  const updatedMessages = messages.map((m) =>
    m.id === messageId
      ? { ...m, report_count: uniqueCount, is_hidden: uniqueCount >= 3 ? true : m.is_hidden }
      : m
  );

  saveDemoReports(updatedReports);
  saveDemoMessages(updatedMessages);
  return { ok: true };
}

export function editDemoMessage(
  messageId: string,
  clientId: string,
  newContent: string
): { ok: boolean; error?: string; message?: ChatMessage } {
  const contentCheck = validateChatMessage(newContent);
  if (!contentCheck.valid) {
    return { ok: false, error: contentCheck.error || 'ไม่สามารถแก้ไขข้อความได้' };
  }
  const messages = getDemoMessages();
  const target = messages.find((m) => m.id === messageId);
  if (!target || target.is_hidden) {
    return { ok: false, error: 'ไม่พบข้อความที่ต้องการแก้ไข' };
  }
  if (target.client_id !== clientId) {
    return { ok: false, error: 'สามารถแก้ไขได้เฉพาะข้อความของตัวเองเท่านั้น' };
  }
  const editedAt = new Date().toISOString();
  const preview = contentCheck.cleaned.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
  let updatedRow: ChatMessage | undefined;
  const next = messages.map((m) => {
    if (m.id === messageId) {
      updatedRow = { ...m, content: contentCheck.cleaned, edited_at: editedAt };
      return updatedRow;
    }
    if (m.reply_to_id === messageId) {
      return { ...m, reply_to_preview: preview };
    }
    return m;
  });
  saveDemoMessages(next);
  return { ok: true, message: updatedRow };
}

export function deleteDemoMessage(
  messageId: string,
  clientId: string
): { ok: boolean; error?: string } {
  const messages = getDemoMessages();
  const target = messages.find((m) => m.id === messageId);
  if (!target || target.is_hidden) {
    return { ok: false, error: 'ไม่พบข้อความที่ต้องการลบ' };
  }
  if (target.client_id !== clientId) {
    return { ok: false, error: 'สามารถลบได้เฉพาะข้อความของตัวเองเท่านั้น' };
  }
  const next = messages.map((m) => {
    if (m.id === messageId) return { ...m, is_hidden: true, deleted_by_author: true };
    if (m.reply_to_id === messageId) {
      return { ...m, reply_to_preview: 'ข้อความนี้ถูกลบแล้ว' };
    }
    return m;
  });
  saveDemoMessages(next);
  return { ok: true };
}

export function toggleDemoMessageHidden(messageId: string, isHidden: boolean): void {
  const messages = getDemoMessages().map((m) => {
    if (m.id === messageId) return { ...m, is_hidden: isHidden };
    if (isHidden && m.reply_to_id === messageId) {
      return { ...m, reply_to_preview: 'ข้อความนี้ถูกซ่อนแล้ว' };
    }
    return m;
  });
  saveDemoMessages(messages);
}

export function getDemoZoneRoomCounts(zoneId: MajorZoneId): ZoneRoomCounts {
  const messages = getDemoMessages().filter((m) => m.zone_id === zoneId && !m.is_hidden);
  let majorCount = 0;
  const blockCounts: Record<string, number> = {};

  for (const msg of messages) {
    if (msg.sub_block === null) {
      majorCount += 1;
    } else {
      blockCounts[msg.sub_block] = (blockCounts[msg.sub_block] ?? 0) + 1;
    }
  }

  return { majorCount, blockCounts };
}

export function getDemoActivityMap(activeZoneId: MajorZoneId | null): ZoneActivityMap {
  const messages = getDemoMessages().filter((m) => !m.is_hidden);
  const map = {} as ZoneActivityMap;
  for (const z of ALL_ZONE_IDS) {
    const count = messages.filter((m) => m.zone_id === z).length;
    map[z] = {
      onlineCount: activeZoneId === z ? 1 : 0,
      messageCount: count,
    };
  }
  return map;
}

interface DemoVisitRecord {
  clientId: string;
  lastZoneId: MajorZoneId | null;
  visitCount: number;
  lastSeenAt: string;
}

const DEMO_VISITS_KEY = 'tattoo_stadium_demo_visits_v1';
let memoryVisits: Record<string, DemoVisitRecord> | null = null;

function getDemoVisitMap(): Record<string, DemoVisitRecord> {
  const stored = safeReadJson<Record<string, DemoVisitRecord>>(DEMO_VISITS_KEY);
  if (stored && typeof stored === 'object') {
    memoryVisits = stored;
    return stored;
  }
  return memoryVisits ?? {};
}

export function recordDemoVisit(
  clientId: string,
  zoneId: MajorZoneId | null,
  isNewSession: boolean
): void {
  const map = { ...getDemoVisitMap() };
  const existing = map[clientId];
  const nowIso = new Date().toISOString();
  if (!existing) {
    map[clientId] = { clientId, lastZoneId: zoneId, visitCount: 1, lastSeenAt: nowIso };
  } else {
    map[clientId] = {
      ...existing,
      lastZoneId: zoneId ?? existing.lastZoneId,
      visitCount: existing.visitCount + (isNewSession ? 1 : 0),
      lastSeenAt: nowIso,
    };
  }
  memoryVisits = map;
  safeWriteJson(DEMO_VISITS_KEY, map);
}

export function getDemoAnalytics(): AdminAnalytics {
  const visits = Object.values(getDemoVisitMap());
  const messages = getDemoMessages();
  const nowMs = Date.now();
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(
    new Date()
  );

  const totalUnique = visits.length;
  const totalVisits = visits.reduce((sum, v) => sum + v.visitCount, 0);
  const active15m = visits.filter(
    (v) => nowMs - new Date(v.lastSeenAt).getTime() <= 15 * 60_000
  ).length;
  const active24h = visits.filter(
    (v) => nowMs - new Date(v.lastSeenAt).getTime() <= 24 * 60 * 60_000
  ).length;
  const visibleMsgs = messages.filter((m) => !m.is_hidden).length;
  const hiddenMsgs = messages.length - visibleMsgs;
  const reportedMsgs = messages.filter((m) => m.report_count > 0).length;

  const zoneBreakdown = ALL_ZONE_IDS.map((z) => ({
    zone_id: z,
    visitors: visits.filter((v) => v.lastZoneId === z).length,
    messages: messages.filter((m) => !m.is_hidden && m.zone_id === z).length,
  })).sort((a, b) => b.visitors - a.visitors || b.messages - a.messages);

  return {
    total_unique_visitors: totalUnique,
    total_visits: totalVisits,
    today_unique_visitors: totalUnique,
    active_last_15m: active15m,
    active_last_24h: active24h,
    total_messages: messages.length,
    visible_messages: visibleMsgs,
    hidden_messages: hiddenMsgs,
    reported_messages: reportedMsgs,
    daily_breakdown:
      totalUnique > 0
        ? [{ visit_date: todayStr, unique_visitors: totalUnique, visits: totalVisits }]
        : [],
    zone_breakdown: zoneBreakdown,
  };
}
