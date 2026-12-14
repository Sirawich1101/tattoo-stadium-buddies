import { ContactPlatform } from '../types';

export const MAX_MESSAGE_LENGTH = 300;
export const MAX_BUDDY_NOTE_LENGTH = 200;
export const MAX_NICKNAME_LENGTH = 20;
export const SEND_COOLDOWN_SECONDS = 4;
export const CONTACT_HANDLE_REGEX = /^[a-zA-Z0-9._-]{1,35}$/;

export const QUICK_CHAT_CHIPS: readonly string[] = [
  'ไปคนเดียว หาเพื่อนเข้าโซน',
  'นัดเจอก่อนเข้าสนาม',
  'หาเพื่อนแชร์รถกลับ',
  'มีใครอยู่บล็อกนี้บ้าง',
];

export const LINK_BLOCKED_ERROR =
  'ไม่อนุญาตให้ส่งลิงก์หรือช่องทางโอนเงินในแชท เพื่อป้องกันมิจฉาชีพและเว็บพนัน';

export const PAYMENT_OR_PHONE_BLOCKED_ERROR =
  'ไม่อนุญาตให้ส่งเบอร์โทร เลขบัญชี หรือช่องทางโอนเงินในแชท เพื่อป้องกันมิจฉาชีพ';

export const ANTI_SCAM_BANNER_TEXT =
  'แจ้งเตือน: ห้ามซื้อ-ขายบัตร หรือโอนเงินผ่านแชทนี้ ระวังมิจฉาชีพ และไม่ควรเปิดเผยข้อมูลส่วนตัวเกินจำเป็น';

// Zero-width, soft-hyphen, bidi, and invisible formatting characters used to evade filters
const INVISIBLE_CHARS_REGEX =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0]/g;

// Non-Thai segments are NFKC-normalized so fullwidth ASCII & math/compatibility glyphs collapse
// cleanly without decomposing Thai Sara Am (U+0E33), which would break Thai phrase matching.
const NON_THAI_SEGMENT_REGEX = /[^\u0E00-\u0E7F]+/g;

// Defanged dots and slashes such as [.], (.), {.}, [dot], (dot), {dot}, <dot>
const DEFANGED_DOT_REGEX =
  /\s*(?:\[\s*\.\s*\]|\(\s*\.\s*\)|\{\s*\.\s*\}|\[\s*dot\s*\]|\(\s*dot\s*\)|\{\s*dot\s*\}|<\s*dot\s*>)\s*/gi;
const DEFANGED_SLASH_REGEX = /\s*(?:\[\s*\/\s*\]|\(\s*\/\s*\))\s*/g;

// Ideographic / compatibility punctuation variants
const UNICODE_DOT_REGEX = /[\u3002\uFF0E\uFF61\u2024\uFE52]/g;
const ASCII_MIDDLE_DOT_REGEX = /([a-z0-9])\s*[\u00B7\u2219\u2022]\s*([a-z0-9])/gi;
const UNICODE_SLASH_REGEX = /[\uFF0F\u2044\u2215\u29F8]/g;
const UNICODE_COLON_REGEX = /[\uFF1A\uFE55]/g;

// Protocols and www prefixes (including spaced evasion like "h t t p s : / /" or "w w w .")
const PROTOCOL_OR_WWW_REGEX =
  /(?:(?:h\s*t\s*t\s*p\s*s?|h\s*x\s*x\s*p\s*s?|f\s*t\s*p)\s*:\s*\/\s*\/|(?:^|[^a-z0-9])w\s*w\s*w\s*\.\s*[a-z0-9])/i;

// Known URL shorteners, redirectors, chat invites, and e-commerce links (even glued to Thai text)
const SHORTENER_OR_SOCIAL_URL_REGEX =
  /(?:^|[^a-z0-9-])(?:bit\s*\.\s*ly|bitly\s*\.\s*(?:com|cx)|tinyurl\s*\.\s*com|tiny\s*\.\s*cc|t\s*\.\s*co|t\s*\.\s*me|line\s*\.\s*me|lin\s*\.\s*ee|line\s*\.\s*ti|liff\s*\.\s*line\s*\.\s*me|openchat\s*\.\s*line\s*\.\s*me|fb\s*\.\s*(?:me|com|gg)|m\s*\.\s*me|wa\s*\.\s*me|chat\s*\.\s*whatsapp\s*\.\s*com|discord\s*\.\s*(?:gg|com\s*\/\s*invite)|youtu\s*\.\s*be|goo\s*\.\s*gl|g\s*\.\s*(?:co|page)|forms\s*\.\s*gle|shorturl\s*\.\s*at|rebrand\s*\.\s*ly|linktr\s*\.\s*ee|cutt\s*\.\s*ly|is\s*\.\s*gd|v\s*\.\s*gd|x\s*\.\s*gd|rb\s*\.\s*gy|ow\s*\.\s*ly|su\s*\.\s*vc|clk\s*\.\s*sh|t2m\s*\.\s*io|dub\s*\.\s*(?:sh|co)|short\s*\.\s*io|b\s*\.\s*link|s\s*\.\s*shopee(?:\s*\.\s*co\s*\.\s*th)?|shope\s*\.\s*ee|shopee\s*\.\s*co\s*\.\s*th|s\s*\.\s*lazada(?:\s*\.\s*co\s*\.\s*th)?|lazada\s*\.\s*co(?:\s*\.\s*th)?|vt\s*\.\s*tiktok\s*\.\s*com|vm\s*\.\s*tiktok\s*\.\s*com|amzn\s*\.\s*to|lihi\s*\.\s*cc|reurl\s*\.\s*cc|pse\s*\.\s*is)(?=$|[^a-z0-9])/i;

// Unambiguous web / gambling / scam TLDs (blocks ASCII & Thai IDN domains, including glued Thai like "คลิกufa88.com", "เว็บพนัน.com", "slot888.betเลย")
const STRICT_DOMAIN_TLD_REGEX =
  /(?:^|[^a-z0-9-])(?:[a-z0-9\u0E00-\u0E7F](?:[a-z0-9\u0E00-\u0E7F-]{0,61}[a-z0-9\u0E00-\u0E7F])?\.)+(?:com|net|org|xyz|bet|vip|club|online|site|app|cc|info|biz|click|live|shop|store|link|ee|gl|ws|pro|top|win|fun|asia|casino|slot|icu|cfd|sbs|pw|tk|ml|ga|gq|cf|gg|ly|io)(?=$|[^a-z0-9])/i;

// Multi-part country TLDs (e.g., scam.co.th, เว็บ.in.th, bar . co . th)
const MULTIPART_CCTLD_REGEX =
  /(?:^|[^a-z0-9-])(?:[a-z0-9\u0E00-\u0E7F](?:[a-z0-9\u0E00-\u0E7F-]{0,61}[a-z0-9\u0E00-\u0E7F])?\s*\.\s*)+(?:co|in|or|ac|go|mi|net|com)\s*\.\s*(?:th|uk|sg|jp|kr|vn|my|id|au|nz)(?=$|[^a-z0-9])/i;

// Spaced-dot evasion on non-English-word TLDs (e.g. "ufa88 . com", "ufa88. com", "scam . bet")
const SPACED_UNAMBIGUOUS_TLD_REGEX =
  /(?:^|[^a-z0-9-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\s*\.\s*)+(?:com|net|org|xyz|bet|vip|biz|info|cc|io|gg|ly|ee|gl|ws|icu|cfd|sbs|casino|slot)(?=$|[^a-z0-9])/i;

// Space-before-dot evasion on word-like TLDs (blocks "ufa88 . fun" while allowing "Going to A1. Fun night!")
const SPACE_BEFORE_DOT_WORD_TLD_REGEX =
  /(?:^|[^a-z0-9-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\s+\.\s*)+(?:club|online|site|app|click|live|shop|store|link|pro|top|win|fun|asia)(?=$|[^a-z0-9])/i;

// Spaced single-letter domain evasion (e.g. "u f a 8 8 . c o m")
const SPACED_LETTERS_DOMAIN_REGEX =
  /(?:^|[^a-z0-9])(?:[a-z0-9]\s+){1,}[a-z0-9]\s*\.\s*(?:c\s*o\s*m|n\s*e\s*t|o\s*r\s*g|b\s*e\s*t|v\s*i\s*p|x\s*y\s*z|l\s*y|g\s*g|e\s*e|t\s*h)(?=$|[^a-z0-9])/i;

// Ambiguous 2-letter TLDs (me, co, in, th, tv, etc.): allow plain handles like "IG: pleng.me" or "LINE ID: fon.co",
// but block when followed by /path, ?query, #hash, or when using 2+ dots (subdomain.domain.tld) without leading @.
const AMBIGUOUS_TLD_WITH_PATH_REGEX =
  /(?:^|[^a-z0-9-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:me|co|in|th|tv|to|be|us|uk|sg|la|vn|ai|at|is|it|my|id|jp|kr|go)(?:\/|\?|#)/i;

const AMBIGUOUS_TLD_SUBDOMAIN_REGEX =
  /(?:^|[^a-z0-9@._-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}(?:me|co|in|th|tv|to|be|us|uk|sg|la|vn|ai|at|is|it|my|id|jp|kr|go)(?=$|[^a-z0-9])/i;

// Bare IPv4 addresses (e.g. "103.45.67.89", "192.168.1.1:8080/login")
const BARE_IPV4_REGEX =
  /(?:^|[^0-9.])(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(?::\d{1,5})?(?:\/[^\s]*)?(?=$|[^0-9.])/;

// Thai spoken-dot evasion (e.g. "ufa88ดอทcom", "ufa88 ดอท คอม")
const THAI_DOT_EVASION_REGEX =
  /[a-z0-9]\s*ดอท\s*(?:com|net|org|bet|vip|xyz|co|th|คอม|เน็ต|เบท)/i;

// Thai mobile numbers (06x/08x/09x or +66/0066 with optional spaces/hyphens or standard dot groups)
const THAI_PHONE_REGEX =
  /(?:^|[^\d])(?:\(?0[\s-]?[689]\)?(?:[\s-]?\d){8}|(?:\+?66|0066)[\s-]?[689](?:[\s-]?\d){8}|0[689]\d\.\d{3}\.\d{4}|0[689]\.\d{4}\.\d{4}|0[689]\d\.\d{4}\.\d{3})(?=$|[^\d])/;

// Formatted Thai bank account numbers (e.g. 123-4-56789-0, 123-456789-0, 123-45-67890-1)
const THAI_BANK_ACCOUNT_FORMAT_REGEX =
  /(?:^|[^\d])(?:\d{3}[- ]\d[- ]\d{5}[- ]\d|\d{3}-\d{6}-\d|\d{3}-\d{1,3}-\d{4,6}-\d)(?=$|[^\d])/;

// 13-digit Thai National ID / PromptPay ID
const THAI_NATIONAL_OR_PROMPTPAY_ID_REGEX =
  /(?:^|[^\d])(?:\d-\d{4}-\d{5}-\d{2}-\d|\d{13})(?=$|[^\d])/;

// Bank / PromptPay / e-wallet keyword paired with a 9-15 digit account/reference number
const PAYMENT_KEYWORD_REGEX =
  /(?:พร้อมเพย์|prompt\s*pay|เลขบัญชี|เลขบช|บช\.|บัญชี(?:ธนาคาร)?|โอน(?:เงิน|มา|เข้า|มัดจำ)|กสิกร|kbank|ไทยพาณิชย์|scb|กรุงเทพ|bbl|กรุงไทย|ktb|กรุงศรี|bay|ออมสิน|gsb|ttb|ทีทีบี|true\s*money|ทรูมันนี่|วอลเล็ท|wallet)/i;
const PAYMENT_ACCOUNT_DIGITS_REGEX = /(?:^|[^\d])\d(?:[\s-]?\d){8,14}(?=$|[^\d])/;

// Direct transfer / scalping deposit solicitation (skipping negated warnings like "ห้ามโอนมัดจำ")
const NEGATED_SCAM_WARNING_REGEX =
  /(?:ไม่|ห้าม|งด|อย่า|ระวัง)\s*(?:โอนมัดจำ|รับโอนมัดจำ|ส่งเลขบัญชี|ทักรับเลขบัญชี|โอนจองบัตร|ปล่อยบัตรพร้อมโอน|รับกดบัตร)/;
const DIRECT_PAYMENT_SOLICITATION_REGEX =
  /(?:โอนมัดจำ|รับโอนมัดจำ|ทักรับเลขบัญชี|ส่งเลขบัญชี|ทักโอนเงิน|โอนจองบัตร|ปล่อยบัตรพร้อมโอน|รับกดบัตร)/;

function convertThaiDigits(text: string): string {
  return text.replace(/[\u0E50-\u0E59]/g, (ch) => String(ch.charCodeAt(0) - 0x0e50));
}

function normalizeForInspection(raw: string): string {
  let text = raw.replace(INVISIBLE_CHARS_REGEX, '');
  text = text.replace(NON_THAI_SEGMENT_REGEX, (segment) => segment.normalize('NFKC'));
  text = text
    .replace(UNICODE_DOT_REGEX, '.')
    .replace(ASCII_MIDDLE_DOT_REGEX, '$1.$2')
    .replace(UNICODE_SLASH_REGEX, '/')
    .replace(UNICODE_COLON_REGEX, ':')
    .replace(DEFANGED_DOT_REGEX, '.')
    .replace(DEFANGED_SLASH_REGEX, '/');
  return text.trim();
}

/**
 * Blocks URLs, shorteners, bare/defanged/fullwidth/Thai-prefixed web domains, and bare IPv4 hosts
 * while allowing plain social handles like "IG: @pleng.k", "IG: @tattoo_test", "LINE ID: bob.99",
 * "X: @nua_boy", "IG: pleng.me", "LINE ID: fon.co", "18.30 น.", "3,500.-", and "โซน W2H แถว F".
 */
export function containsBlockedLink(text: string): boolean {
  const normalized = normalizeForInspection(text);
  if (!normalized) return false;

  if (PROTOCOL_OR_WWW_REGEX.test(normalized)) return true;
  if (SHORTENER_OR_SOCIAL_URL_REGEX.test(normalized)) return true;
  if (STRICT_DOMAIN_TLD_REGEX.test(normalized)) return true;
  if (MULTIPART_CCTLD_REGEX.test(normalized)) return true;
  if (SPACED_UNAMBIGUOUS_TLD_REGEX.test(normalized)) return true;
  if (SPACE_BEFORE_DOT_WORD_TLD_REGEX.test(normalized)) return true;
  if (SPACED_LETTERS_DOMAIN_REGEX.test(normalized)) return true;
  if (AMBIGUOUS_TLD_WITH_PATH_REGEX.test(normalized)) return true;
  if (AMBIGUOUS_TLD_SUBDOMAIN_REGEX.test(normalized)) return true;
  if (BARE_IPV4_REGEX.test(normalized)) return true;
  if (THAI_DOT_EVASION_REGEX.test(normalized)) return true;

  return false;
}

/**
 * Blocks Thai mobile numbers, Thai bank account numbers, 13-digit PromptPay/ID numbers,
 * and transfer/deposit solicitation while allowing normal prices ("3,500.-"), times ("18.30 น."),
 * social handles ("LINE ID: bob.99"), and anti-scalp phrases ("ไม่ขายบัตร").
 */
export function containsSensitivePaymentOrPhone(text: string): boolean {
  const normalized = convertThaiDigits(normalizeForInspection(text));
  if (!normalized) return false;

  if (THAI_PHONE_REGEX.test(normalized)) return true;
  if (THAI_BANK_ACCOUNT_FORMAT_REGEX.test(normalized)) return true;
  if (THAI_NATIONAL_OR_PROMPTPAY_ID_REGEX.test(normalized)) return true;
  if (PAYMENT_KEYWORD_REGEX.test(normalized) && PAYMENT_ACCOUNT_DIGITS_REGEX.test(normalized)) {
    return true;
  }
  if (
    DIRECT_PAYMENT_SOLICITATION_REGEX.test(normalized) &&
    !NEGATED_SCAM_WARNING_REGEX.test(normalized)
  ) {
    return true;
  }

  return false;
}

export function validateChatMessage(rawText: string): {
  valid: boolean;
  error?: string;
  cleaned: string;
} {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return { valid: false, error: 'กรุณาพิมพ์ข้อความก่อนส่ง', cleaned };
  }
  if (cleaned.length > MAX_MESSAGE_LENGTH) {
    return {
      valid: false,
      error: `ข้อความยาวเกิน ${MAX_MESSAGE_LENGTH} ตัวอักษร`,
      cleaned,
    };
  }
  if (containsBlockedLink(cleaned)) {
    return { valid: false, error: LINK_BLOCKED_ERROR, cleaned };
  }
  if (containsSensitivePaymentOrPhone(cleaned)) {
    return { valid: false, error: PAYMENT_OR_PHONE_BLOCKED_ERROR, cleaned };
  }
  return { valid: true, cleaned };
}

export function validateNickname(rawNickname: string): {
  valid: boolean;
  error?: string;
  cleaned: string;
} {
  const cleaned = rawNickname.trim();
  if (!cleaned) {
    return { valid: false, error: 'กรุณากรอกชื่อเล่นก่อนบันทึก', cleaned };
  }
  if (cleaned.length > MAX_NICKNAME_LENGTH) {
    return {
      valid: false,
      error: `ชื่อเล่นต้องไม่เกิน ${MAX_NICKNAME_LENGTH} ตัวอักษร`,
      cleaned,
    };
  }
  if (containsBlockedLink(cleaned) || containsSensitivePaymentOrPhone(cleaned)) {
    return {
      valid: false,
      error: 'ไม่อนุญาตให้ใส่ลิงก์ เบอร์โทร หรือช่องทางโอนเงินในชื่อเล่น',
      cleaned,
    };
  }
  return { valid: true, cleaned };
}

// Cached module-scope formatters so message list renders avoid re-allocating Intl.DateTimeFormat
const bkkDateFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  day: 'numeric',
  month: 'short',
});

const bkkTimeFmt = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'Asia/Bangkok',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const bkkDayKeyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getThaiDayKey(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return bkkDayKeyFmt.format(date);
}

export function formatThaiDayDivider(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const targetKey = bkkDayKeyFmt.format(date);
  const todayKey = bkkDayKeyFmt.format(now);
  if (targetKey === todayKey) return 'วันนี้';

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (targetKey === bkkDayKeyFmt.format(yesterday)) return 'เมื่อวาน';

  return bkkDateFmt.format(date);
}

export function formatThaiShortTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return bkkTimeFmt.format(date);
}

export function formatThaiTimestamp(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const isSameDay = bkkDateFmt.format(date) === bkkDateFmt.format(now);
  const timeStr = `${bkkTimeFmt.format(date)} น.`;
  return isSameDay ? timeStr : `${bkkDateFmt.format(date)} ${timeStr}`;
}

export function sanitizeContactHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').trim();
}

export function validateContactHandle(raw: string): {
  valid: boolean;
  error?: string;
  cleaned: string;
} {
  const cleaned = sanitizeContactHandle(raw);
  if (!cleaned) {
    return { valid: false, error: 'กรุณากรอก Username หรือ ID ก่อนแปะการ์ด', cleaned };
  }
  if (!CONTACT_HANDLE_REGEX.test(cleaned)) {
    return {
      valid: false,
      error: 'ID ต้องเป็นตัวอักษรอังกฤษ ตัวเลข จุด (.) ขีดล่าง (_) หรือขีดกลาง (-) ไม่เกิน 35 ตัว และห้ามใส่ลิงก์',
      cleaned,
    };
  }
  if (containsBlockedLink(cleaned) || containsSensitivePaymentOrPhone(cleaned)) {
    return {
      valid: false,
      error: 'ไม่อนุญาตให้ใส่ลิงก์ เว็บไซต์ หรือเบอร์โทรในช่อง ID',
      cleaned,
    };
  }
  return { valid: true, cleaned };
}

export function validateBuddyCardNote(rawText: string): {
  valid: boolean;
  error?: string;
  cleaned: string;
} {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return { valid: false, error: 'กรุณาพิมพ์ข้อความแนะนำตัวสั้นๆ ก่อนแปะการ์ด', cleaned };
  }
  if (cleaned.length > MAX_BUDDY_NOTE_LENGTH) {
    return {
      valid: false,
      error: `ข้อความในการ์ดต้องไม่เกิน ${MAX_BUDDY_NOTE_LENGTH} ตัวอักษร`,
      cleaned,
    };
  }
  if (containsBlockedLink(cleaned)) {
    return { valid: false, error: LINK_BLOCKED_ERROR, cleaned };
  }
  if (containsSensitivePaymentOrPhone(cleaned)) {
    return { valid: false, error: PAYMENT_OR_PHONE_BLOCKED_ERROR, cleaned };
  }
  return { valid: true, cleaned };
}

export function buildSafeContactUrl(platform: ContactPlatform, rawHandle: string): string | null {
  const cleaned = sanitizeContactHandle(rawHandle);
  if (!CONTACT_HANDLE_REGEX.test(cleaned)) return null;
  if (platform === 'instagram') return `https://instagram.com/${cleaned}`;
  if (platform === 'x') return `https://x.com/${cleaned}`;
  return null;
}

export function formatContactDisplay(platform: ContactPlatform, rawHandle: string): string {
  const cleaned = sanitizeContactHandle(rawHandle);
  if (platform === 'instagram') return `IG: @${cleaned}`;
  if (platform === 'x') return `X: @${cleaned}`;
  return `LINE ID: ${cleaned}`;
}

export function formatThaiRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'เมื่อสักครู่';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} นาทีที่แล้ว`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ชั่วโมงที่แล้ว`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'เมื่อวาน';
  if (diffDay < 7) return `${diffDay} วันที่แล้ว`;
  return formatThaiTimestamp(isoString);
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    if (typeof document !== 'undefined') {
      const el = document.createElement('textarea');
      el.value = text;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    }
  } catch {
    // Ignore clipboard failure
  }
  return false;
}

export function getInitials(nickname: string): string {
  const trimmed = nickname.trim();
  if (!trimmed) return 'T';
  const chars = Array.from(trimmed.replace(/#\d+$/, '').trim() || trimmed);
  return chars.slice(0, 2).join('').toUpperCase();
}
