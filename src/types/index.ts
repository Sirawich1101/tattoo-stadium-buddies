export type MajorZoneId =
  | 'A1'
  | 'A2'
  | 'B'
  | 'E1'
  | 'E2'
  | 'E3'
  | 'N1'
  | 'N2'
  | 'W1'
  | 'W2'
  | 'W3';

export type TicketTierKey = 'standing-2500' | 'standing-2000' | 'seating-3500' | 'seating-3000' | 'seating-1500';

export interface TicketTierInfo {
  key: TicketTierKey;
  price: number;
  priceLabel: string;
  type: 'standing' | 'seating';
  typeLabelTh: string;
  shortLabel: string;
  color: string;
  textColor: string;
  zones: MajorZoneId[];
}

export interface MajorZoneConfig {
  id: MajorZoneId;
  name: string;
  thaiLabel: string;
  tierKey: TicketTierKey;
  price: number;
  type: 'standing' | 'seating';
  color: string;
  textColor: string;
  blocks: string[];
}

export interface UserIdentity {
  clientId: string;
  authorSecret: string;
  nickname: string;
  avatarColor: string;
}

export interface ReplyTarget {
  id: string;
  nickname: string;
  preview: string;
}

export type MessageType = 'chat' | 'buddy_card';

export type ContactPlatform = 'instagram' | 'x' | 'line';

export interface BuddyCardInput {
  contactPlatform: ContactPlatform;
  contactHandle: string;
  note: string;
  subBlock: string | null;
}

export interface ChatMessage {
  id: string;
  zone_id: MajorZoneId;
  sub_block: string | null;
  client_id: string;
  nickname: string;
  avatar_color: string;
  content: string;
  message_type?: MessageType;
  contact_platform?: ContactPlatform | null;
  contact_handle?: string | null;
  reply_to_id?: string | null;
  reply_to_nickname?: string | null;
  reply_to_preview?: string | null;
  edited_at?: string | null;
  deleted_by_author?: boolean;
  report_count: number;
  is_hidden: boolean;
  created_at: string;
}

export interface SitePauseStatus {
  paused: boolean;
  manual_paused: boolean;
  auto_paused: boolean;
  pause_at: string;
}

export interface MessageReport {
  id: string;
  message_id: string;
  reporter_client_id: string;
  reason: string;
  created_at: string;
}

export interface ZoneActivityStats {
  onlineCount: number;
  messageCount: number;
}

export interface ZoneRoomCounts {
  majorCount: number;
  blockCounts: Record<string, number>;
}

export interface DailyVisitStat {
  visit_date: string;
  unique_visitors: number;
  visits: number;
}

export interface ZoneAnalyticsStat {
  zone_id: MajorZoneId;
  visitors: number;
  messages: number;
}

export interface AdminAnalytics {
  total_unique_visitors: number;
  total_visits: number;
  today_unique_visitors: number;
  active_last_15m: number;
  active_last_24h: number;
  total_messages: number;
  visible_messages: number;
  hidden_messages: number;
  reported_messages: number;
  daily_breakdown: DailyVisitStat[];
  zone_breakdown: ZoneAnalyticsStat[];
}

export interface AdminChatAccount {
  client_id: string;
  latest_nickname: string;
  avatar_color: string;
  nicknames: string[];
  zones: MajorZoneId[];
  message_count: number;
  visible_count: number;
  hidden_count: number;
  reported_count: number;
  first_message_at: string;
  last_message_at: string;
}

export type ZoneActivityMap = Record<MajorZoneId, ZoneActivityStats>;

export type ConnectionStatus = 'connected' | 'reconnecting' | 'offline';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'error' | 'warning';
  text: string;
}
