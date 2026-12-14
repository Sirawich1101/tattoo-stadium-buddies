import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit3,
  Flag,
  IdCard,
  Layers,
  MapPin,
  MessageSquarePlus,
  Pencil,
  RefreshCw,
  Reply,
  Send,
  Share2,
  Trash2,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { ZONE_MAP } from '../data/stadiumData';
import { useZoneChat } from '../hooks/useZoneChat';
import {
  getLastSendTimestamp,
  getReportedMessageIds,
  markMessageAsReportedLocally,
  setLastSendTimestamp,
} from '../lib/identity';
import {
  ANTI_SCAM_BANNER_TEXT,
  formatThaiTimestamp,
  getInitials,
  MAX_MESSAGE_LENGTH,
  QUICK_CHAT_CHIPS,
  SEND_COOLDOWN_SECONDS,
  validateChatMessage,
} from '../lib/safety';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  BuddyCardInput,
  ChatMessage,
  MajorZoneId,
  ReplyTarget,
  ToastMessage,
  UserIdentity,
} from '../types';
import { BuddyCardModal } from './BuddyCardModal';
import { BuddyContactBar } from './BuddyContactBar';

interface ZoneChatProps {
  zoneId: MajorZoneId;
  activeBlockId: string | null;
  identity: UserIdentity;
  onChangeActiveBlock: (blockId: string | null) => void;
  onCloseMobile: () => void;
  onOpenNicknameModal: () => void;
  onToast: (type: ToastMessage['type'], text: string) => void;
}

const REPORT_REASONS = [
  'ขายบัตร / โอนเงิน / มิจฉาชีพ',
  'สแปม / โฆษณา / ลิงก์ต้องสงสัย',
  'คำหยาบคาย / คุกคาม / ไม่เหมาะสม',
];

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function computeRemainingCooldown(): number {
  const lastTs = getLastSendTimestamp();
  if (!lastTs) return 0;
  const elapsedSec = (Date.now() - lastTs) / 1000;
  return Math.max(0, Math.ceil(SEND_COOLDOWN_SECONDS - elapsedSec));
}

interface MessageRowProps {
  msg: ChatMessage;
  isOwn: boolean;
  isHighlighted: boolean;
  isEditing: boolean;
  editDraft: string;
  savingEdit: boolean;
  alreadyReported: boolean;
  zoneColor: string;
  zoneTextColor: string;
  onReply: (msg: ChatMessage) => void;
  onStartEdit: (msg: ChatMessage) => void;
  onChangeEditDraft: (text: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onRequestDelete: (msg: ChatMessage) => void;
  onJumpToMessage: (messageId: string) => void;
  onRequestReport: (msg: ChatMessage) => void;
  onCopiedContact: (text: string) => void;
}

const MessageRow: React.FC<MessageRowProps> = React.memo(
  ({
    msg,
    isOwn,
    isHighlighted,
    isEditing,
    editDraft,
    savingEdit,
    alreadyReported,
    zoneColor,
    zoneTextColor,
    onReply,
    onStartEdit,
    onChangeEditDraft,
    onSaveEdit,
    onCancelEdit,
    onRequestDelete,
    onJumpToMessage,
    onRequestReport,
    onCopiedContact,
  }) => {
    const hasReplyQuote = Boolean(msg.reply_to_nickname || msg.reply_to_preview);
    const isBuddyCard =
      msg.message_type === 'buddy_card' &&
      Boolean(msg.contact_platform) &&
      Boolean(msg.contact_handle);

    if (isBuddyCard && msg.contact_platform && msg.contact_handle) {
      const blockLabel = msg.sub_block || msg.zone_id;
      return (
        <div
          data-message-id={msg.id}
          className={`rounded-2xl bg-[#101C34]/95 border shadow-lg overflow-hidden animate-fade-in motion-reduce:animate-none transition-colors duration-300 ${
            isHighlighted ? 'ring-2 ring-[#FCD36A]' : ''
          }`}
          style={{ borderColor: `${zoneColor}75` }}
        >
          {/* Top Zone Tier Accent Bar */}
          <div className="h-[3px]" style={{ backgroundColor: zoneColor }} aria-hidden="true" />

          <div className="p-3 sm:p-3.5">
            {/* Card Header: Avatar, Nickname, Badge & Actions */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-display font-bold shrink-0 select-none"
                  style={{
                    backgroundColor: msg.avatar_color || zoneColor,
                    color: '#0B1221',
                  }}
                  aria-hidden="true"
                >
                  {getInitials(msg.nickname)}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="text-xs font-semibold text-white truncate">
                      {msg.nickname}
                      {isOwn && <span className="text-[11px] text-[#FCD36A] ml-1">(คุณ)</span>}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded-md text-[10px] font-display font-bold shrink-0"
                      style={{ backgroundColor: zoneColor, color: zoneTextColor }}
                    >
                      {blockLabel}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-[#142038] border border-slate-700/80 text-[10px] font-semibold text-slate-200 shrink-0">
                      หาเพื่อนร่วมโซน
                    </span>
                  </div>
                  <span className="block text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {formatThaiTimestamp(msg.created_at)}
                    {msg.edited_at ? ' (แก้ไขแล้ว)' : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onReply(msg)}
                  title={`ตอบกลับ ${msg.nickname}`}
                  aria-label={`ตอบกลับการ์ดของ ${msg.nickname}`}
                  className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 opacity-80 hover:opacity-100 focus-visible:opacity-100 hover:text-[#FCD36A] hover:bg-[#FCD36A]/10 transition"
                >
                  <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {isOwn ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onStartEdit(msg)}
                      title="แก้ไขข้อความในการ์ด"
                      aria-label="แก้ไขข้อความในการ์ดของคุณ"
                      className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 opacity-80 hover:opacity-100 focus-visible:opacity-100 hover:text-[#7EC8E3] hover:bg-[#7EC8E3]/10 transition"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(msg)}
                      title="ลบการ์ดนี้"
                      aria-label="ลบการ์ดของคุณ"
                      className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 opacity-80 hover:opacity-100 focus-visible:opacity-100 hover:text-rose-400 hover:bg-rose-500/10 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={alreadyReported}
                    onClick={() => onRequestReport(msg)}
                    title={alreadyReported ? 'คุณรายงานการ์ดนี้แล้ว' : 'รายงานการ์ดไม่เหมาะสม'}
                    aria-label={
                      alreadyReported
                        ? 'รายงานการ์ดนี้แล้ว'
                        : `รายงานการ์ดของ ${msg.nickname}`
                    }
                    className={`min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg transition ${
                      alreadyReported
                        ? 'text-rose-400/50 cursor-default'
                        : 'text-slate-400 opacity-70 hover:opacity-100 focus-visible:opacity-100 hover:text-rose-400 hover:bg-rose-500/10'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Card Note (or Inline Edit Box) */}
            {isEditing ? (
              <div className="mt-2.5 p-2.5 rounded-xl bg-[#09101E] border border-[#FCD36A]/60 space-y-2">
                <label htmlFor={`edit-msg-${msg.id}`} className="sr-only">
                  แก้ไขข้อความในการ์ดของคุณ
                </label>
                <textarea
                  id={`edit-msg-${msg.id}`}
                  aria-label="แก้ไขข้อความในการ์ดของคุณ"
                  rows={2}
                  maxLength={200}
                  value={editDraft}
                  autoFocus
                  onChange={(e) => onChangeEditDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      onCancelEdit();
                      return;
                    }
                    if (
                      e.key === 'Enter' &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing &&
                      e.keyCode !== 229
                    ) {
                      e.preventDefault();
                      onSaveEdit();
                    }
                  }}
                  className="w-full resize-none px-3 py-2 rounded-lg bg-[#0E1729] border border-slate-700/80 text-base sm:text-sm text-white touch-auto focus-visible:outline-none focus-visible:border-[#FCD36A]"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {editDraft.length}/200
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={onCancelEdit}
                      className="px-2.5 py-1 rounded-lg text-xs text-slate-300 hover:bg-slate-800 transition"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit || !editDraft.trim()}
                      onClick={onSaveEdit}
                      className="px-3 py-1 rounded-lg bg-[#FCD36A] text-[#0B1221] font-display font-bold text-xs hover:brightness-105 transition disabled:opacity-50"
                    >
                      {savingEdit ? 'กำลังบันทึก...' : 'บันทึก'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-sm text-slate-100 leading-relaxed break-words whitespace-pre-wrap">
                {msg.content}
              </p>
            )}

            {/* Contact Action Bar */}
            <BuddyContactBar
              platform={msg.contact_platform}
              handle={msg.contact_handle}
              accentColor={zoneColor}
              onCopied={onCopiedContact}
            />
          </div>
        </div>
      );
    }

    return (
      <div
        data-message-id={msg.id}
        className={`flex items-start gap-2.5 animate-fade-in motion-reduce:animate-none rounded-2xl transition-colors duration-300 ${
          isOwn ? 'flex-row-reverse' : ''
        } ${isHighlighted ? 'bg-[#FCD36A]/15 ring-1 ring-[#FCD36A]/50 p-1.5 -m-1.5' : ''}`}
      >
        {/* Avatar */}
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-display font-bold shrink-0 mt-0.5 select-none"
          style={{
            backgroundColor: msg.avatar_color || zoneColor,
            color: '#0B1221',
          }}
          aria-hidden="true"
        >
          {getInitials(msg.nickname)}
        </div>

        {/* Bubble Content */}
        <div
          className={`max-w-[84%] sm:max-w-[78%] flex flex-col ${
            isOwn ? 'items-end' : 'items-start'
          }`}
        >
          <div
            className={`flex items-center flex-wrap gap-1.5 mb-1 ${
              isOwn ? 'justify-end' : 'justify-start'
            }`}
          >
            <span className="text-xs font-semibold text-slate-200">
              {msg.nickname}
              {isOwn && <span className="text-[11px] text-[#FCD36A] ml-1">(คุณ)</span>}
            </span>

            <span className="text-[11px] text-slate-400 tabular-nums">
              {formatThaiTimestamp(msg.created_at)}
              {msg.edited_at ? ' (แก้ไขแล้ว)' : ''}
            </span>
          </div>

          {isEditing ? (
            <div className="w-full min-w-[240px] sm:min-w-[300px] p-2.5 rounded-2xl bg-[#142038] border border-[#FCD36A]/60 space-y-2">
              <label htmlFor={`edit-msg-${msg.id}`} className="sr-only">
                แก้ไขข้อความของคุณ
              </label>
              <textarea
                id={`edit-msg-${msg.id}`}
                aria-label="แก้ไขข้อความของคุณ"
                rows={2}
                maxLength={MAX_MESSAGE_LENGTH}
                value={editDraft}
                autoFocus
                onChange={(e) => onChangeEditDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    onCancelEdit();
                    return;
                  }
                  if (
                    e.key === 'Enter' &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229
                  ) {
                    e.preventDefault();
                    onSaveEdit();
                  }
                }}
                className="w-full resize-none px-3 py-2 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-sm text-white touch-auto focus-visible:outline-none focus-visible:border-[#FCD36A]"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {editDraft.length}/{MAX_MESSAGE_LENGTH}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingEdit}
                    onClick={onCancelEdit}
                    className="px-2.5 py-1 rounded-lg text-xs text-slate-300 hover:bg-slate-800 transition"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={savingEdit || !editDraft.trim()}
                    onClick={onSaveEdit}
                    className="px-3 py-1 rounded-lg bg-[#FCD36A] text-[#0B1221] font-display font-bold text-xs hover:brightness-105 transition disabled:opacity-50"
                  >
                    {savingEdit ? 'กำลังบันทึก...' : 'บันทึก'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className={`flex items-end gap-1 ${isOwn ? 'flex-row-reverse' : ''}`}>
              <div
                className={`px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed break-words whitespace-pre-wrap ${
                  isOwn
                    ? 'bg-[#172540] border border-[#FCD36A]/40 text-slate-50 rounded-tr-sm'
                    : 'bg-[#142038] border border-slate-700/80 text-slate-100 rounded-tl-sm'
                }`}
              >
                {hasReplyQuote && (
                  <button
                    type="button"
                    disabled={!msg.reply_to_id}
                    onClick={() => {
                      if (msg.reply_to_id) onJumpToMessage(msg.reply_to_id);
                    }}
                    aria-label={`ไปยังข้อความที่ตอบกลับของ ${msg.reply_to_nickname ?? 'ผู้ใช้'}`}
                    className="w-full text-left mb-2 px-2.5 py-1.5 rounded-lg bg-[#09101E]/75 hover:bg-[#09101E] border-l-2 transition disabled:cursor-default block"
                    style={{ borderLeftColor: zoneColor }}
                  >
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-300">
                      <Reply className="w-3 h-3 shrink-0" style={{ color: zoneColor }} aria-hidden="true" />
                      <span className="truncate">ตอบกลับ {msg.reply_to_nickname || 'ข้อความก่อนหน้า'}</span>
                    </span>
                    {msg.reply_to_preview && (
                      <span className="block text-[11px] text-slate-400 truncate mt-0.5">
                        {msg.reply_to_preview}
                      </span>
                    )}
                  </button>
                )}
                {msg.content}
              </div>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onReply(msg)}
                  title={`ตอบกลับ ${msg.nickname}`}
                  aria-label={`ตอบกลับข้อความของ ${msg.nickname}`}
                  className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 opacity-75 hover:opacity-100 focus-visible:opacity-100 hover:text-[#FCD36A] hover:bg-[#FCD36A]/10 transition"
                >
                  <Reply className="w-3.5 h-3.5" aria-hidden="true" />
                </button>

                {isOwn ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onStartEdit(msg)}
                      title="แก้ไขข้อความ"
                      aria-label="แก้ไขข้อความของคุณ"
                      className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 opacity-75 hover:opacity-100 focus-visible:opacity-100 hover:text-[#7EC8E3] hover:bg-[#7EC8E3]/10 transition"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(msg)}
                      title="ลบข้อความ"
                      aria-label="ลบข้อความของคุณ"
                      className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg text-slate-400 opacity-75 hover:opacity-100 focus-visible:opacity-100 hover:text-rose-400 hover:bg-rose-500/10 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={alreadyReported}
                    onClick={() => onRequestReport(msg)}
                    title={alreadyReported ? 'คุณรายงานข้อความนี้แล้ว' : 'รายงานข้อความไม่เหมาะสม'}
                    aria-label={
                      alreadyReported
                        ? 'รายงานข้อความนี้แล้ว'
                        : `รายงานข้อความของ ${msg.nickname}`
                    }
                    className={`min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-lg transition ${
                      alreadyReported
                        ? 'text-rose-400/50 cursor-default'
                        : 'text-slate-400 opacity-65 hover:opacity-100 focus-visible:opacity-100 hover:text-rose-400 hover:bg-rose-500/10'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);

MessageRow.displayName = 'MessageRow';

export const ZoneChat: React.FC<ZoneChatProps> = ({
  zoneId,
  activeBlockId,
  identity,
  onChangeActiveBlock,
  onCloseMobile,
  onOpenNicknameModal,
  onToast,
}) => {
  const zone = ZONE_MAP[zoneId];
  const isMultiBlock = zone.blocks.length > 1;
  const isSubBlockRoom = isMultiBlock && activeBlockId !== null;
  const isMajorZoneRoom = isMultiBlock && activeBlockId === null;

  const {
    messages,
    loading,
    loadingMore,
    loadError,
    hasMore,
    sending,
    roomOnlineCount,
    connectionStatus,
    roomCounts,
    loadOlderMessages,
    retryLoad,
    sendMessage,
    sendBuddyCard,
    editMessage,
    deleteMessage,
    reportMessage,
  } = useZoneChat({ zoneId, subBlock: activeBlockId, identity });

  const [inputText, setInputText] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'buddy_cards'>('all');
  const [buddyModalOpen, setBuddyModalOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ReplyTarget | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingTarget, setDeletingTarget] = useState<ChatMessage | null>(null);
  const [submittingDelete, setSubmittingDelete] = useState(false);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState<number>(() => computeRemainingCooldown());
  const [copiedShare, setCopiedShare] = useState(false);
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => getReportedMessageIds());
  const [reportingTarget, setReportingTarget] = useState<ChatMessage | null>(null);
  const [submittingReport, setSubmittingReport] = useState(false);
  const [rememberedBlockByZone, setRememberedBlockByZone] = useState<
    Partial<Record<MajorZoneId, string>>
  >({});
  const [mobileViewportStyle, setMobileViewportStyle] = useState<React.CSSProperties | undefined>(
    undefined
  );

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const subBlockSelectRef = useRef<HTMLSelectElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const reportDialogRef = useRef<HTMLDivElement | null>(null);
  const reportCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const scrollSnapshotRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const isPrependingRef = useRef(false);
  const lastMessageIdRef = useRef<string | null>(null);
  const initialScrolledRoomRef = useRef<string | null>(null);

  // Remember last visited sub-block per zone for instant 1-tap toggle back from Major Zone
  useEffect(() => {
    if (isMultiBlock && activeBlockId) {
      setRememberedBlockByZone((prev) =>
        prev[zoneId] === activeBlockId ? prev : { ...prev, [zoneId]: activeBlockId }
      );
    }
  }, [zoneId, isMultiBlock, activeBlockId]);

  const quickSubBlockId = activeBlockId ?? rememberedBlockByZone[zoneId] ?? null;

  // Lock mobile fixed sheet tightly to visualViewport (prevents iOS Safari keyboard drift & outer page bounce)
  useEffect(() => {
    const updateViewport = () => {
      if (window.innerWidth >= 1024) {
        setMobileViewportStyle(undefined);
        return;
      }
      const vv = window.visualViewport;
      if (!vv) {
        setMobileViewportStyle(undefined);
        return;
      }
      if (window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
      setMobileViewportStyle({
        height: `${Math.round(vv.height)}px`,
        top: '0px',
        bottom: 'auto',
      });
      // Keep pinned to latest message when mobile keyboard opens
      const container = scrollContainerRef.current;
      if (container) {
        const dist = container.scrollHeight - container.scrollTop - container.clientHeight;
        if (dist < 220) {
          window.requestAnimationFrame(() => {
            if (scrollContainerRef.current) {
              scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
            }
          });
        }
      }
    };

    updateViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateViewport);
    vv?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      vv?.removeEventListener('resize', updateViewport);
      vv?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  // Re-check persisted cooldown when switching rooms
  useEffect(() => {
    setCooldown(computeRemainingCooldown());
  }, [zoneId, activeBlockId]);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = computeRemainingCooldown();
      setCooldown(remaining);
    }, 500);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  // Report modal Escape key + Tab/Shift+Tab focus loop + focus restore
  useEffect(() => {
    if (!reportingTarget) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    window.setTimeout(() => {
      reportCloseBtnRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setReportingTarget(null);
        return;
      }

      if (e.key === 'Tab') {
        const dialog = reportDialogRef.current;
        if (!dialog) return;
        const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!active || !dialog.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [reportingTarget]);

  // Scroll preservation for prepended history + guaranteed initial jump to bottom when entering a room
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (isPrependingRef.current && scrollSnapshotRef.current) {
      const delta = container.scrollHeight - scrollSnapshotRef.current.scrollHeight;
      if (delta > 0) {
        container.scrollTop = scrollSnapshotRef.current.scrollTop + delta;
      }
      isPrependingRef.current = false;
      scrollSnapshotRef.current = null;
      return;
    }

    const roomKey = `${zoneId}:${isMultiBlock ? activeBlockId ?? 'MAJOR' : zoneId}`;
    const lastMsg = messages[messages.length - 1] ?? null;

    if (!lastMsg) {
      if (initialScrolledRoomRef.current === roomKey) {
        lastMessageIdRef.current = null;
      }
      return;
    }

    // First batch of messages for this room: jump straight to the newest message at the bottom
    if (initialScrolledRoomRef.current !== roomKey) {
      initialScrolledRoomRef.current = roomKey;
      lastMessageIdRef.current = lastMsg.id;
      container.scrollTop = container.scrollHeight;
      window.requestAnimationFrame(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
        }
      });
      return;
    }

    if (lastMsg.id !== lastMessageIdRef.current) {
      const distanceFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;
      const isNearBottom = distanceFromBottom < 200;
      const isOwnLatest = lastMsg.client_id === identity.clientId;
      lastMessageIdRef.current = lastMsg.id;

      if (isOwnLatest || isNearBottom) {
        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        container.scrollTo({
          top: container.scrollHeight,
          behavior: prefersReduced ? 'auto' : 'smooth',
        });
      }
    }
  }, [messages, zoneId, isMultiBlock, activeBlockId, identity.clientId]);

  const handleLoadOlder = useCallback(async () => {
    const container = scrollContainerRef.current;
    if (container) {
      scrollSnapshotRef.current = {
        scrollHeight: container.scrollHeight,
        scrollTop: container.scrollTop,
      };
      isPrependingRef.current = true;
    }
    try {
      await loadOlderMessages();
    } finally {
      window.setTimeout(() => {
        if (isPrependingRef.current) {
          isPrependingRef.current = false;
          scrollSnapshotRef.current = null;
        }
      }, 150);
    }
  }, [loadOlderMessages]);

  const handleRequestReport = useCallback((msg: ChatMessage) => {
    setReportingTarget(msg);
  }, []);

  const roomHeading = isSubBlockRoom
    ? `แชทโซนย่อย ${activeBlockId}`
    : isMajorZoneRoom
      ? `แชทโซนใหญ่ ${zone.id}`
      : `แชทโซน ${zone.id}`;

  const handleShareRoom = async () => {
    const url = new URL(window.location.href);
    url.pathname = '/';
    url.search = '';
    url.searchParams.set('zone', zoneId);
    if (isSubBlockRoom && activeBlockId) {
      url.searchParams.set('block', activeBlockId);
    } else if (!isMultiBlock) {
      url.searchParams.set('block', zone.blocks[0]);
    }
    const shareUrl = url.toString();

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        // iOS-safe clipboard fallback without scroll jump
        const temp = document.createElement('textarea');
        temp.value = shareUrl;
        temp.readOnly = true;
        temp.style.position = 'fixed';
        temp.style.top = '0';
        temp.style.left = '0';
        temp.style.opacity = '0';
        temp.style.pointerEvents = 'none';
        document.body.appendChild(temp);
        temp.focus({ preventScroll: true });
        temp.select();
        temp.setSelectionRange(0, shareUrl.length);
        document.execCommand('copy');
        document.body.removeChild(temp);
      }
      setCopiedShare(true);
      onToast('success', `คัดลอกลิงก์ห้อง${roomHeading}แล้ว`);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      onToast('error', 'ไม่สามารถคัดลอกลิงก์ได้ กรุณาคัดลอกจากแถบ URL');
    }
  };

  // Clear reply/edit target when switching zones or rooms
  useEffect(() => {
    setReplyingTo(null);
    setEditingMsgId(null);
    setEditDraft('');
    setDeletingTarget(null);
    setHighlightedMessageId(null);
  }, [zoneId, activeBlockId]);

  // Reset buddy-card filter when switching to a different major zone
  useEffect(() => {
    setChatFilter('all');
    setBuddyModalOpen(false);
  }, [zoneId]);

  const buddyCardCount = useMemo(
    () => messages.filter((m) => m.message_type === 'buddy_card').length,
    [messages]
  );

  const visibleMessages = useMemo(
    () =>
      chatFilter === 'buddy_cards'
        ? messages.filter((m) => m.message_type === 'buddy_card')
        : messages,
    [messages, chatFilter]
  );

  const handleCopiedContact = useCallback(
    (text: string) => {
      onToast('success', text);
    },
    [onToast]
  );

  const handleSubmitBuddyCard = useCallback(
    async (payload: BuddyCardInput): Promise<{ ok: boolean; error?: string }> => {
      const result = await sendBuddyCard(payload);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      setLastSendTimestamp(Date.now());
      setCooldown(SEND_COOLDOWN_SECONDS);
      if (isMultiBlock && result.postedSubBlock !== undefined && result.postedSubBlock !== activeBlockId) {
        onChangeActiveBlock(result.postedSubBlock);
      }
      onToast('success', 'แปะการ์ดหาเพื่อนเรียบร้อยแล้ว!');
      return { ok: true };
    },
    [sendBuddyCard, isMultiBlock, activeBlockId, onChangeActiveBlock, onToast]
  );

  const handleQuickChipClick = useCallback((chipText: string) => {
    setInputText((prev) => {
      const trimmed = prev.trim();
      const next = trimmed ? `${trimmed} ${chipText}` : chipText;
      return next.slice(0, MAX_MESSAGE_LENGTH);
    });
    window.requestAnimationFrame(() => {
      composerInputRef.current?.focus();
    });
  }, []);

  // Escape closes delete confirmation modal
  useEffect(() => {
    if (!deletingTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDeletingTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deletingTarget]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleStartReply = useCallback((msg: ChatMessage) => {
    const cleanedPreview = msg.content.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
    setReplyingTo({
      id: msg.id,
      nickname: msg.nickname,
      preview: cleanedPreview,
    });
    window.requestAnimationFrame(() => {
      composerInputRef.current?.focus();
    });
  }, []);

  const handleJumpToMessage = useCallback(
    (messageId: string) => {
      const container = scrollContainerRef.current;
      if (!container) return;
      const targetEl = container.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(messageId)}"]`
      );
      if (!targetEl) {
        onToast('info', 'ข้อความต้นทางอยู่ด้านบน ลองกด "โหลดข้อความเก่า" เพื่อดูเพิ่มเติม');
        return;
      }
      const offsetTop = targetEl.offsetTop - Math.max(24, container.clientHeight / 3);
      container.scrollTo({
        top: Math.max(0, offsetTop),
        behavior: 'smooth',
      });
      setHighlightedMessageId(messageId);
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedMessageId(null);
      }, 1800);
    },
    [onToast]
  );

  const handleStartEdit = useCallback((msg: ChatMessage) => {
    setEditingMsgId(msg.id);
    setEditDraft(msg.content);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingMsgId(null);
    setEditDraft('');
  }, []);

  const handleSaveEdit = useCallback(async () => {
    if (!editingMsgId || savingEdit) return;
    const validation = validateChatMessage(editDraft);
    if (!validation.valid) {
      onToast('error', validation.error || 'ไม่สามารถแก้ไขข้อความได้');
      return;
    }
    setSavingEdit(true);
    try {
      const res = await editMessage(editingMsgId, validation.cleaned);
      if (res.ok) {
        onToast('success', 'แก้ไขข้อความเรียบร้อยแล้ว');
        setEditingMsgId(null);
        setEditDraft('');
      } else {
        onToast('error', res.error || 'แก้ไขข้อความไม่สำเร็จ');
      }
    } finally {
      setSavingEdit(false);
    }
  }, [editingMsgId, editDraft, savingEdit, editMessage, onToast]);

  const handleRequestDelete = useCallback((msg: ChatMessage) => {
    setDeletingTarget(msg);
  }, []);

  const handleConfirmDelete = async () => {
    if (!deletingTarget || submittingDelete) return;
    setSubmittingDelete(true);
    try {
      const res = await deleteMessage(deletingTarget.id);
      if (res.ok) {
        if (editingMsgId === deletingTarget.id) {
          setEditingMsgId(null);
          setEditDraft('');
        }
        if (replyingTo?.id === deletingTarget.id) {
          setReplyingTo(null);
        }
        onToast('success', 'ลบข้อความเรียบร้อยแล้ว');
      } else {
        onToast('error', res.error || 'ลบข้อความไม่สำเร็จ');
      }
    } finally {
      setSubmittingDelete(false);
      setDeletingTarget(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cooldown > 0 || sending) return;

    const validation = validateChatMessage(inputText);
    if (!validation.valid) {
      onToast('error', validation.error || 'ไม่สามารถส่งข้อความได้');
      return;
    }

    const targetSubBlock = isMultiBlock ? activeBlockId : zone.blocks[0];
    const result = await sendMessage(validation.cleaned, targetSubBlock, replyingTo);

    if (!result.ok) {
      onToast('error', result.error || 'ส่งข้อความไม่สำเร็จ');
      return;
    }

    setInputText('');
    setReplyingTo(null);
    setLastSendTimestamp(Date.now());
    setCooldown(SEND_COOLDOWN_SECONDS);
  };

  const handleConfirmReport = async (reason: string) => {
    if (!reportingTarget || submittingReport) return;
    setSubmittingReport(true);
    try {
      const res = await reportMessage(reportingTarget.id, reason);

      if (res.ok) {
        markMessageAsReportedLocally(reportingTarget.id);
        setReportedIds((prev) => new Set(prev).add(reportingTarget.id));
        onToast('success', 'ส่งรายงานเรียบร้อย ข้อความที่ถูกรายงานครบ 3 ครั้งจะถูกซ่อนอัตโนมัติ');
      } else {
        onToast('warning', res.error || 'ไม่สามารถรายงานข้อความได้');
      }
    } finally {
      setSubmittingReport(false);
      setReportingTarget(null);
    }
  };

  const remainingChars = MAX_MESSAGE_LENGTH - inputText.length;

  return (
    <section
      style={mobileViewportStyle}
      className="fixed inset-x-0 top-0 z-50 h-[100dvh] flex flex-col overflow-hidden overscroll-none touch-none bg-[#09101E] pt-[env(safe-area-inset-top)] lg:pt-0 lg:static lg:z-auto lg:h-[calc(100dvh-168px)] lg:min-h-[480px] lg:max-h-[760px] lg:rounded-2xl lg:border lg:border-slate-800/90 lg:touch-auto"
      aria-label={`ห้อง${roomHeading}`}
    >
      {/* Top 3px Room-Type Accent Strip: Solid Tier Color for Sub-block/Standing vs Split Slate+Tier for Major Zone */}
      {isMajorZoneRoom ? (
        <div className="shrink-0 h-[3px] flex" aria-hidden="true">
          <span className="w-16" style={{ backgroundColor: zone.color }} />
          <span className="flex-1 bg-slate-500/60" />
        </div>
      ) : (
        <div
          className="shrink-0 h-[3px]"
          style={{ backgroundColor: zone.color }}
          aria-hidden="true"
        />
      )}

      {/* Room Header */}
      <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#0E1729] border-b border-slate-800/90 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#142038] hover:bg-[#1B2A47] text-xs font-semibold text-slate-100 border border-slate-700/80 transition active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ผังสนาม</span>
          </button>

          {/* Emblem visually distinguishes Major Zone (outlined) vs Sub-block/Standing (solid filled) */}
          <div
            className={`hidden sm:flex h-10 min-w-[40px] px-1.5 rounded-xl items-center justify-center font-display font-bold shrink-0 ${
              isSubBlockRoom ? 'text-xs' : 'text-sm'
            }`}
            style={
              isMajorZoneRoom
                ? {
                    backgroundColor: '#09101E',
                    color: zone.color,
                    border: `2px solid ${zone.color}`,
                  }
                : {
                    backgroundColor: zone.color,
                    color: zone.textColor,
                  }
            }
            aria-hidden="true"
          >
            {isSubBlockRoom ? activeBlockId : zone.id}
          </div>

          <div className="min-w-0 leading-tight">
            {/* Hierarchy Breadcrumb for Sub-block Rooms */}
            {isSubBlockRoom && (
              <div className="flex items-center gap-1 text-[11px] text-slate-400 mb-0.5">
                <button
                  type="button"
                  onClick={() => onChangeActiveBlock(null)}
                  className="hover:text-white hover:underline transition"
                >
                  โซนใหญ่ {zone.id}
                </button>
                <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                <span className="font-medium text-slate-200">บล็อก {activeBlockId}</span>
              </div>
            )}

            <div className="flex items-center gap-1.5 flex-wrap">
              {isMajorZoneRoom ? (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-display font-bold bg-[#142038] text-slate-100 shrink-0"
                  style={{ border: `1px solid ${zone.color}` }}
                >
                  <Layers className="w-3 h-3 shrink-0" style={{ color: zone.color }} aria-hidden="true" />
                  โซนใหญ่
                </span>
              ) : isSubBlockRoom ? (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-display font-bold shrink-0"
                  style={{ backgroundColor: zone.color, color: zone.textColor }}
                >
                  <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                  โซนย่อย
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-display font-bold shrink-0"
                  style={{ backgroundColor: zone.color, color: zone.textColor }}
                >
                  โซนยืน
                </span>
              )}

              <h2 className="font-display font-bold text-base text-white truncate">
                {roomHeading}
              </h2>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap text-[11px] text-slate-400 mt-0.5 tabular-nums">
              <span>
                {isMajorZoneRoom
                  ? `ห้องรวมทั้งโซน ${zone.id} (${zone.blocks.length} บล็อก) ${zone.price.toLocaleString()}.-`
                  : isSubBlockRoom
                    ? `ห้องเฉพาะบล็อก ${activeBlockId} ในโซน ${zone.id} (${zone.price.toLocaleString()}.-)`
                    : `บัตรยืน ${zone.price.toLocaleString()}.-`}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                <Users className="w-3 h-3 shrink-0" aria-hidden="true" />
                {roomOnlineCount} ออนไลน์ในห้องนี้
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleShareRoom}
          aria-label={`คัดลอกลิงก์ห้อง${roomHeading}`}
          title="คัดลอกลิงก์ห้องแชทนี้เพื่อแชร์"
          className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#142038] hover:bg-[#1B2A47] text-xs font-semibold text-slate-100 border border-slate-700/80 transition active:scale-95 shrink-0"
        >
          {copiedShare ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span className="hidden sm:inline text-emerald-300">คัดลอกแล้ว</span>
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5 text-[#FCD36A]" aria-hidden="true" />
              <span className="hidden sm:inline">แชร์ห้องนี้</span>
            </>
          )}
        </button>
      </div>

      {/* Subtle Realtime Connection Status Banner */}
      {isSupabaseConfigured && connectionStatus !== 'connected' && (
        <div
          role="status"
          aria-live="polite"
          className={`shrink-0 px-3.5 py-1.5 border-b flex items-center gap-2 text-xs font-medium ${
            connectionStatus === 'offline'
              ? 'bg-rose-950/90 border-rose-500/35 text-rose-200'
              : 'bg-amber-950/90 border-amber-500/35 text-amber-200'
          }`}
        >
          {connectionStatus === 'offline' ? (
            <>
              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ขณะนี้ออฟไลน์ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต</span>
            </>
          ) : (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>กำลังเชื่อมต่อห้องแชทใหม่อัตโนมัติ...</span>
            </>
          )}
        </div>
      )}

      {/* Pinned Anti-Scam Safety Banner */}
      <div className="shrink-0 px-3 sm:px-3.5 py-1.5 sm:py-2 bg-amber-950/45 border-b border-amber-500/25 flex items-start gap-2">
        <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-[11px] sm:text-xs text-amber-100/95 leading-snug font-medium">
          {ANTI_SCAM_BANNER_TEXT}
        </p>
      </div>

      {/* Dedicated Major Zone <-> Sub-block Room Switcher (for multi-block zones) */}
      {isMultiBlock && (
        <div
          role="navigation"
          aria-label={`สลับห้องแชทโซนใหญ่และโซนย่อยใน${zone.name}`}
          className="shrink-0 px-3 py-2 bg-[#0B1221] border-b border-slate-800/90 flex items-center gap-2 flex-wrap"
        >
          {/* Button 1: Major Zone Room */}
          <button
            type="button"
            aria-pressed={isMajorZoneRoom}
            onClick={() => onChangeActiveBlock(null)}
            className={`min-h-[34px] shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition border tabular-nums ${
              isMajorZoneRoom
                ? 'bg-white text-[#0B1221] border-white'
                : 'bg-[#142038] text-slate-200 border-slate-700/80 hover:border-slate-500'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>แชทโซนใหญ่ {zone.id}</span>
            <span className={isMajorZoneRoom ? 'text-slate-700' : 'text-slate-400'}>
              ({roomCounts.majorCount})
            </span>
          </button>

          {/* Button 2: Active or Last-Visited Sub-block Room */}
          {quickSubBlockId && (
            <button
              type="button"
              aria-pressed={isSubBlockRoom}
              onClick={() => onChangeActiveBlock(quickSubBlockId)}
              className={`min-h-[34px] shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition border tabular-nums ${
                isSubBlockRoom
                  ? 'border-transparent font-bold'
                  : 'bg-[#142038] text-slate-200 border-slate-700/80 hover:border-slate-500'
              }`}
              style={
                isSubBlockRoom
                  ? { backgroundColor: zone.color, color: zone.textColor }
                  : undefined
              }
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>บล็อก {quickSubBlockId}</span>
              <span className="opacity-80">
                ({roomCounts.blockCounts[quickSubBlockId] ?? 0})
              </span>
            </button>
          )}

          {/* Compact Sub-block Room Picker Dropdown */}
          <div className="flex items-center w-full sm:w-auto sm:ml-auto">
            <label htmlFor="sub-block-room-select" className="sr-only">
              เลือกห้องแชทโซนย่อยใน{zone.name}
            </label>
            <select
              ref={subBlockSelectRef}
              id="sub-block-room-select"
              aria-label={`เลือกห้องแชทโซนย่อยใน${zone.name}`}
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  onChangeActiveBlock(e.target.value);
                }
              }}
              className="w-full sm:w-auto min-h-[36px] sm:min-h-[34px] px-2.5 py-1 rounded-lg bg-[#09101E] border border-slate-700/80 text-base sm:text-xs font-medium text-slate-200 touch-auto focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50"
            >
              <option value="" disabled>
                {isSubBlockRoom ? 'เปลี่ยนบล็อกย่อย...' : 'เลือกบล็อกย่อย...'}
              </option>
              {zone.blocks.map((blk) => {
                const count = roomCounts.blockCounts[blk] ?? 0;
                return (
                  <option key={blk} value={blk}>
                    {blk} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      )}

      {/* Room Content Filter Pills: ทั้งหมด / เฉพาะการ์ดหาเพื่อน / เฉพาะบล็อกของฉัน */}
      <div
        role="group"
        aria-label="กรองข้อความในห้องนี้"
        className="shrink-0 px-3 py-1.5 bg-[#0B1221] border-b border-slate-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x"
      >
        <button
          type="button"
          aria-pressed={chatFilter === 'all'}
          onClick={() => setChatFilter('all')}
          className={`min-h-[30px] shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
            chatFilter === 'all'
              ? 'bg-[#142038] text-white border-slate-500'
              : 'bg-[#09101E] text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          <span>ทั้งหมด</span>
        </button>

        <button
          type="button"
          aria-pressed={chatFilter === 'buddy_cards'}
          onClick={() => setChatFilter('buddy_cards')}
          className={`min-h-[30px] shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border tabular-nums ${
            chatFilter === 'buddy_cards'
              ? 'border-transparent font-bold'
              : 'bg-[#09101E] text-slate-300 border-slate-800 hover:text-white hover:border-slate-600'
          }`}
          style={
            chatFilter === 'buddy_cards'
              ? { backgroundColor: zone.color, color: zone.textColor }
              : undefined
          }
        >
          <IdCard className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>เฉพาะการ์ดหาเพื่อน</span>
          <span className="opacity-80">({buddyCardCount})</span>
        </button>

        {isMultiBlock && (
          <button
            type="button"
            aria-pressed={isSubBlockRoom}
            onClick={() => {
              if (quickSubBlockId) {
                onChangeActiveBlock(isSubBlockRoom ? null : quickSubBlockId);
              } else {
                subBlockSelectRef.current?.focus();
                onToast('info', `เลือกบล็อกย่อยในโซน ${zone.id} จากเมนูด้านบน`);
              }
            }}
            className={`min-h-[30px] shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
              isSubBlockRoom
                ? 'bg-[#142038] text-[#FCD36A] border-[#FCD36A]/50'
                : 'bg-[#09101E] text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>
              {quickSubBlockId ? `เฉพาะบล็อกของฉัน (${quickSubBlockId})` : 'เฉพาะบล็อกของฉัน'}
            </span>
          </button>
        )}
      </div>

      {/* Messages Feed */}
      <div
        ref={scrollContainerRef}
        role="log"
        aria-live="polite"
        aria-label={`ข้อความในห้อง${roomHeading}`}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y custom-scrollbar px-3 sm:px-4 py-3 space-y-3 bg-[#09101E]"
      >
        {/* Truthful Preview Mode Notice */}
        {!isSupabaseConfigured && (
          <p className="text-[11px] text-slate-400 text-center px-3 py-1.5 rounded-lg bg-[#0E1729] border border-slate-800/90">
            โหมดพรีวิว: ข้อความด้านล่างเป็นข้อมูลตัวอย่างบนเครื่องนี้เท่านั้น (แยกห้องโซนใหญ่และโซนย่อย)
          </p>
        )}

        {/* Load Older Pagination Button */}
        {hasMore && !loadError && (
          <div className="flex justify-center pb-1">
            <button
              type="button"
              onClick={handleLoadOlder}
              disabled={loadingMore}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 text-xs font-medium text-slate-200 transition disabled:opacity-50"
            >
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loadingMore ? 'กำลังโหลด...' : 'โหลดข้อความเก่า'}</span>
            </button>
          </div>
        )}

        {loading ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="กำลังโหลดข้อความ"
            className="space-y-3 py-6"
          >
            {[1, 2, 3].map((n) => (
              <div key={n} className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-full bg-slate-800 shrink-0 animate-pulse motion-reduce:animate-none" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-36 rounded bg-slate-800 animate-pulse motion-reduce:animate-none" />
                  <div className="h-12 w-3/4 rounded-2xl bg-slate-800/80 animate-pulse motion-reduce:animate-none" />
                </div>
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-10 space-y-3"
          >
            <div className="flex items-center gap-2 text-amber-300">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <p className="font-display font-semibold text-base text-white">
                โหลดข้อความไม่สำเร็จ
              </p>
            </div>
            <p className="text-xs sm:text-sm text-slate-400 max-w-xs leading-relaxed">
              {loadError}
            </p>
            <button
              type="button"
              onClick={retryLoad}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FCD36A] text-[#0B1221] font-display font-bold text-sm hover:brightness-105 transition active:scale-95"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              ลองโหลดใหม่
            </button>
          </div>
        ) : visibleMessages.length === 0 ? (
          <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-10 space-y-3">
            <div className="inline-flex items-center gap-2">
              {chatFilter === 'buddy_cards' ? (
                <IdCard className="w-5 h-5 shrink-0" style={{ color: zone.color }} aria-hidden="true" />
              ) : (
                <MessageSquarePlus
                  className="w-5 h-5 shrink-0"
                  style={{ color: zone.color }}
                  aria-hidden="true"
                />
              )}
              <p className="font-display font-semibold text-base text-white">
                {chatFilter === 'buddy_cards'
                  ? 'ยังไม่มีการ์ดฝากคอนแทคในห้องนี้'
                  : isSubBlockRoom
                    ? `ยังไม่มีข้อความในห้องโซนย่อย ${activeBlockId}`
                    : isMajorZoneRoom
                      ? `ยังไม่มีข้อความในห้องโซนใหญ่ ${zone.id}`
                      : `ยังไม่มีข้อความในห้องโซน ${zone.id}`}
              </p>
            </div>
            <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
              {chatFilter === 'buddy_cards'
                ? 'เป็นคนแรกที่แปะการ์ดฝาก IG / X / LINE เพื่อให้เพื่อนร่วมโซนทักมาคุยต่อได้เลย'
                : isSubBlockRoom
                  ? `เริ่มทักทายหาเพื่อนบล็อก ${activeBlockId} คนแรกได้เลย หรือแวะคุยในห้องรวมโซนใหญ่ ${zone.id} ก่อนได้`
                  : isMajorZoneRoom
                    ? `ห้องนี้รวมแฟนเพลงทุกบล็อกในโซน ${zone.id} ทักทายคนแรกได้เลย หรือเลือกเข้าห้องย่อยเฉพาะบล็อกด้านบน`
                    : 'เริ่มทักทายหาเพื่อนไปคอนเสิร์ตคนแรกได้เลย แนะนำบอกเวลาที่จะถึงหน้าสนาม'}
            </p>

            {chatFilter === 'buddy_cards' ? (
              <button
                type="button"
                onClick={() => setBuddyModalOpen(true)}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl font-display font-bold text-xs transition hover:brightness-105 active:scale-95"
                style={{ backgroundColor: zone.color, color: zone.textColor }}
              >
                <IdCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                แปะการ์ดหาเพื่อนคนแรก
              </button>
            ) : (
              isSubBlockRoom && (
                <button
                  type="button"
                  onClick={() => onChangeActiveBlock(null)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 text-xs font-semibold text-slate-100 transition active:scale-95"
                >
                  <Layers className="w-3.5 h-3.5 text-[#FCD36A]" aria-hidden="true" />
                  ไปห้องแชทโซนใหญ่ {zone.id} ({roomCounts.majorCount})
                </button>
              )
            )}
          </div>
        ) : (
          visibleMessages.map((msg) => (
            <MessageRow
              key={msg.id}
              msg={msg}
              isOwn={msg.client_id === identity.clientId}
              isHighlighted={highlightedMessageId === msg.id}
              isEditing={editingMsgId === msg.id}
              editDraft={editingMsgId === msg.id ? editDraft : ''}
              savingEdit={savingEdit}
              alreadyReported={reportedIds.has(msg.id)}
              zoneColor={zone.color}
              zoneTextColor={zone.textColor}
              onReply={handleStartReply}
              onStartEdit={handleStartEdit}
              onChangeEditDraft={setEditDraft}
              onSaveEdit={handleSaveEdit}
              onCancelEdit={handleCancelEdit}
              onRequestDelete={handleRequestDelete}
              onJumpToMessage={handleJumpToMessage}
              onRequestReport={handleRequestReport}
              onCopiedContact={handleCopiedContact}
            />
          ))
        )}
      </div>

      {/* Composer Footer */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 px-3 pt-2 pb-[max(0.65rem,env(safe-area-inset-bottom))] bg-[#0E1729] border-t border-slate-800/90 space-y-1.5"
      >
        {/* Slim Nickname Switcher + Prominent Buddy Card CTA */}
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={onOpenNicknameModal}
            aria-label={`เปลี่ยนชื่อเล่น ปัจจุบันคือ ${identity.nickname}`}
            className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 hover:text-white transition truncate max-w-[160px] sm:max-w-[180px]"
          >
            <span
              className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-display font-bold text-[#0B1221] shrink-0 select-none lg:hidden"
              style={{ backgroundColor: identity.avatarColor }}
              aria-hidden="true"
            >
              {getInitials(identity.nickname)}
            </span>
            <span className="truncate">{identity.nickname}</span>
            <Edit3 className="w-3 h-3 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setBuddyModalOpen(true)}
            className="min-h-[30px] max-w-full inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#142038] hover:bg-[#1B2A47] border text-[11px] font-semibold text-white transition active:scale-95"
            style={{ borderColor: `${zone.color}85` }}
          >
            <IdCard className="w-3.5 h-3.5 shrink-0" style={{ color: zone.color }} aria-hidden="true" />
            <span className="truncate">แปะการ์ดหาเพื่อน (ฝาก IG / X / LINE)</span>
          </button>
        </div>

        {/* Guided Quick Chips (Horizontal Scrollable Row) */}
        <div
          aria-label="ข้อความด่วนสำหรับเริ่มบทสนทนา"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x"
        >
          {QUICK_CHAT_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => handleQuickChipClick(chip)}
              className="min-h-[28px] shrink-0 px-2.5 py-1 rounded-full bg-[#09101E] hover:bg-[#142038] border border-slate-700/80 hover:border-slate-500 text-[11px] text-slate-300 hover:text-white transition active:scale-95"
            >
              {chip}
            </button>
          ))}
        </div>

        {inputText.length > 0 && (
          <div className="flex justify-end">
            <span
              className={`text-[11px] tabular-nums ${
                remainingChars <= 30 ? 'text-amber-300 font-semibold' : 'text-slate-400'
              }`}
            >
              {inputText.length}/{MAX_MESSAGE_LENGTH}
            </span>
          </div>
        )}

        {/* Active Reply Preview Bar */}
        {replyingTo && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#09101E] border border-slate-700/80">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-1 h-7 rounded-[2px] shrink-0"
                style={{ backgroundColor: zone.color }}
                aria-hidden="true"
              />
              <div className="min-w-0 leading-tight">
                <p className="text-[11px] font-semibold text-slate-200 flex items-center gap-1">
                  <Reply className="w-3 h-3 shrink-0" style={{ color: zone.color }} aria-hidden="true" />
                  <span className="truncate">ตอบกลับ {replyingTo.nickname}</span>
                </p>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{replyingTo.preview}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyingTo(null)}
              aria-label="ยกเลิกการตอบกลับ"
              className="min-w-[28px] min-h-[28px] p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0 inline-flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Input & Send Button with persisted 4s Cooldown */}
        <div className="flex items-end gap-2">
          <div className="relative flex-1">
            <label htmlFor="chat-message-input" className="sr-only">
              พิมพ์ข้อความในห้อง{roomHeading}
            </label>
            <textarea
              ref={composerInputRef}
              id="chat-message-input"
              aria-label={`พิมพ์ข้อความในห้อง${roomHeading}`}
              rows={1}
              maxLength={MAX_MESSAGE_LENGTH}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && replyingTo) {
                  e.preventDefault();
                  setReplyingTo(null);
                  return;
                }
                if (
                  e.key === 'Enter' &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  e.keyCode !== 229
                ) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
              placeholder="พิมพ์หาเพื่อน หรือกดแปะการ์ดฝาก IG/LINE ได้เลย..."
              className="w-full min-h-[42px] max-h-24 resize-none px-3.5 py-2.5 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-sm leading-snug text-white placeholder:text-slate-500/75 touch-auto focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50 transition"
            />
          </div>

          <button
            type="submit"
            disabled={cooldown > 0 || sending || !inputText.trim()}
            className="h-[42px] min-w-[68px] px-3.5 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
            style={{
              backgroundColor: cooldown > 0 ? '#334155' : zone.color,
              color: cooldown > 0 ? '#E2E8F0' : zone.textColor,
            }}
          >
            {cooldown > 0 ? (
              <>
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="tabular-nums">{cooldown}s</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>ส่ง</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Buddy Contact Card Modal */}
      <BuddyCardModal
        open={buddyModalOpen}
        zoneId={zoneId}
        initialSubBlock={activeBlockId}
        cooldown={cooldown}
        sending={sending}
        onSubmit={handleSubmitBuddyCard}
        onClose={() => setBuddyModalOpen(false)}
      />

      {/* Delete Own Message Confirmation Dialog */}
      {deletingTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label="ปิดหน้าต่างยืนยันการลบ"
            onClick={() => setDeletingTarget(null)}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-default"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="relative z-10 w-full max-w-sm rounded-2xl bg-[#0E1729] border border-slate-700/80 p-4 space-y-3.5 shadow-2xl animate-fade-in motion-reduce:animate-none"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-400">
                <Trash2 className="w-4 h-4" aria-hidden="true" />
                <h3 id="delete-dialog-title" className="font-display font-bold text-base text-white">
                  ลบข้อความนี้ใช่ไหม?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                aria-label="ปิดหน้าต่าง"
                className="min-w-[36px] min-h-[36px] p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-[#09101E] border border-slate-800 text-xs text-slate-300 line-clamp-3">
              {deletingTarget.content}
            </div>

            <p className="text-xs text-slate-400">
              ข้อความจะหายออกจากห้องแชทของทุกคนทันที
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submittingDelete}
                onClick={() => setDeletingTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={submittingDelete}
                onClick={handleConfirmDelete}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-display font-bold text-xs transition disabled:opacity-50"
              >
                {submittingDelete ? 'กำลังลบ...' : 'ลบข้อความ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal (zero clickable divs, Escape close, Tab focus loop) */}
      {reportingTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label="ปิดหน้าต่างรายงานข้อความ"
            onClick={() => setReportingTarget(null)}
            className="fixed inset-0 bg-[#070C17]/80 backdrop-blur-sm cursor-default"
          />

          <div
            ref={reportDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-modal-title"
            tabIndex={-1}
            className="relative z-10 w-full max-w-sm rounded-2xl bg-[#0E1729] border border-slate-700/80 p-4 space-y-3 shadow-2xl animate-fade-in motion-reduce:animate-none"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-400">
                <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h3
                  id="report-modal-title"
                  className="font-display font-bold text-base text-white"
                >
                  รายงานข้อความนี้
                </h3>
              </div>
              <button
                ref={reportCloseBtnRef}
                type="button"
                onClick={() => setReportingTarget(null)}
                aria-label="ปิดหน้าต่าง"
                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-2.5 rounded-xl bg-[#09101E] border border-slate-800 text-xs text-slate-300 line-clamp-3">
              <span className="font-semibold text-slate-100">{reportingTarget.nickname}: </span>
              {reportingTarget.content}
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              เลือกเหตุผล (ข้อความที่ถูกรายงานจากผู้ใช้ไม่ซ้ำกันครบ 3 ครั้งจะถูกซ่อนอัตโนมัติ)
            </p>

            <div className="space-y-2">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  disabled={submittingReport}
                  onClick={() => handleConfirmReport(reason)}
                  className="w-full min-h-[42px] text-left px-3.5 py-2.5 rounded-xl bg-[#142038] hover:bg-rose-500/20 border border-slate-700/80 hover:border-rose-400/40 text-xs font-medium text-slate-100 transition disabled:opacity-50"
                >
                  {reason}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
