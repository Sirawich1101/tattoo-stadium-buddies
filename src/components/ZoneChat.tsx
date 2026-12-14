import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  Check,
  ChevronUp,
  Edit3,
  Flag,
  IdCard,
  Layers,
  MapPin,
  MessageSquarePlus,
  Pencil,
  Plus,
  RefreshCw,
  Reply,
  Send,
  Share2,
  ShieldAlert,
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
  formatThaiDayDivider,
  formatThaiShortTime,
  getThaiDayKey,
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
import { ConcertAvatar } from './ConcertAvatar';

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

const COMPACT_SAFETY_NOTICE = 'ห้ามซื้อ-ขายบัตรหรือโอนเงินผ่านแชท ระวังมิจฉาชีพ';

function computeRemainingCooldown(): number {
  const lastTs = getLastSendTimestamp();
  if (!lastTs) return 0;
  const elapsedSec = (Date.now() - lastTs) / 1000;
  return Math.max(0, Math.ceil(SEND_COOLDOWN_SECONDS - elapsedSec));
}

interface MessageRowProps {
  msg: ChatMessage;
  isOwn: boolean;
  isGrouped: boolean;
  isActionsVisible: boolean;
  isHighlighted: boolean;
  isEditing: boolean;
  editDraft: string;
  savingEdit: boolean;
  alreadyReported: boolean;
  zoneColor: string;
  zoneTextColor: string;
  onToggleActions: (messageId: string) => void;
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
    isGrouped,
    isActionsVisible,
    isHighlighted,
    isEditing,
    editDraft,
    savingEdit,
    alreadyReported,
    zoneColor,
    zoneTextColor,
    onToggleActions,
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
    const shortTime = formatThaiShortTime(msg.created_at);

    // Highlighted Buddy Contact Card (soft elevated surface, no border fatigue)
    if (isBuddyCard && msg.contact_platform && msg.contact_handle) {
      const blockLabel = msg.sub_block || msg.zone_id;
      return (
        <div
          data-message-id={msg.id}
          className={`group rounded-2xl bg-[#162033] shadow-sm overflow-hidden animate-fade-in motion-reduce:animate-none transition-colors duration-200 ${
            isHighlighted ? 'ring-2 ring-[#FCD36A]' : ''
          }`}
        >
          {/* Subtle Top Zone Accent Line */}
          <div className="h-[2.5px]" style={{ backgroundColor: zoneColor }} aria-hidden="true" />

          <div className="p-3.5">
            {/* Header: Concert Avatar, Nickname, Zone Pill & Subtle Actions */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ConcertAvatar
                  seed={msg.client_id}
                  color={msg.avatar_color || zoneColor}
                  size="md"
                />

                <div className="min-w-0">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <span className="text-xs font-semibold text-white truncate">
                      {msg.nickname}
                      {isOwn && <span className="text-[11px] text-[#FCD36A] ml-1">(คุณ)</span>}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[10px] font-display font-bold shrink-0"
                      style={{ backgroundColor: zoneColor, color: zoneTextColor }}
                    >
                      {blockLabel}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[10px] font-medium text-slate-300 shrink-0">
                      หาเพื่อนร่วมโซน
                    </span>
                  </div>
                  <span className="block text-[11px] text-slate-400/80 tabular-nums mt-0.5">
                    {shortTime}
                    {msg.edited_at ? ' (แก้ไขแล้ว)' : ''}
                  </span>
                </div>
              </div>

              <div
                className={`flex items-center shrink-0 transition-opacity duration-150 ${
                  isActionsVisible
                    ? 'opacity-100'
                    : 'opacity-30 group-hover:opacity-100 group-focus-within:opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onReply(msg)}
                  title={`ตอบกลับ ${msg.nickname}`}
                  aria-label={`ตอบกลับการ์ดของ ${msg.nickname}`}
                  className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-[#FCD36A] hover:bg-white/[0.08] transition"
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
                      className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-[#7EC8E3] hover:bg-white/[0.08] transition"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDelete(msg)}
                      title="ลบการ์ดนี้"
                      aria-label="ลบการ์ดของคุณ"
                      className="min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition"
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
                    className={`min-w-[30px] min-h-[30px] p-1.5 inline-flex items-center justify-center rounded-full transition ${
                      alreadyReported
                        ? 'text-rose-400/40 cursor-default'
                        : 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/15'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Card Note (or Inline Edit Box) */}
            {isEditing ? (
              <div className="mt-2.5 p-2.5 rounded-2xl bg-[#0B1221] space-y-2">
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
                  className="w-full resize-none px-3 py-2 rounded-xl bg-white/[0.06] text-base sm:text-sm text-white touch-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50"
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
                      className="px-3 py-1 rounded-full text-xs text-slate-300 hover:bg-white/[0.08] transition"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit || !editDraft.trim()}
                      onClick={onSaveEdit}
                      className="px-3.5 py-1 rounded-full bg-[#FCD36A] text-[#0B1221] font-display font-bold text-xs hover:brightness-105 transition disabled:opacity-50"
                    >
                      {savingEdit ? 'กำลังบันทึก...' : 'บันทึก'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-2.5 text-sm text-slate-100 leading-relaxed break-words whitespace-pre-wrap">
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

    // Conversational Chat Bubble (LINE / iMessage / Discord warmth, zero borders)
    return (
      <div
        data-message-id={msg.id}
        className={`group flex items-end gap-2 animate-fade-in motion-reduce:animate-none rounded-2xl transition-colors duration-200 ${
          isOwn ? 'flex-row-reverse' : 'flex-row'
        } ${isGrouped ? 'mt-1' : 'mt-3'} ${
          isHighlighted ? 'bg-[#FCD36A]/15 p-1.5 -m-1.5' : ''
        }`}
      >
        {/* Left Avatar for Other Users (hidden on grouped continuation messages) */}
        {!isOwn && (
          <div className="w-8 shrink-0 flex items-end">
            {!isGrouped && (
              <ConcertAvatar
                seed={msg.client_id}
                color={msg.avatar_color || zoneColor}
                size="md"
              />
            )}
          </div>
        )}

        {/* Bubble Column */}
        <div
          className={`max-w-[80%] sm:max-w-[75%] flex flex-col ${
            isOwn ? 'items-end' : 'items-start'
          }`}
        >
          {/* Nickname (shown for others on first message of a group) */}
          {!isOwn && !isGrouped && (
            <span className="text-[11px] font-medium text-slate-400 mb-1 ml-1 truncate max-w-full">
              {msg.nickname}
            </span>
          )}

          {isEditing ? (
            <div className="w-full min-w-[230px] sm:min-w-[280px] p-2.5 rounded-2xl bg-[#162033] space-y-2">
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
                className="w-full resize-none px-3 py-2 rounded-xl bg-white/[0.06] text-base sm:text-sm text-white touch-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50"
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
                    className="px-3 py-1 rounded-full text-xs text-slate-300 hover:bg-white/[0.08] transition"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="button"
                    disabled={savingEdit || !editDraft.trim()}
                    onClick={onSaveEdit}
                    className="px-3.5 py-1 rounded-full bg-[#FCD36A] text-[#0B1221] font-display font-bold text-xs hover:brightness-105 transition disabled:opacity-50"
                  >
                    {savingEdit ? 'กำลังบันทึก...' : 'บันทึก'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className={`flex items-end gap-1.5 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
              {/* Conversational Bubble (tap on mobile toggles subtle actions) */}
              <div
                className={`px-3.5 py-2 rounded-2xl text-sm leading-relaxed break-words whitespace-pre-wrap transition-colors ${
                  isOwn
                    ? 'bg-[#FCD36A]/[0.17] text-amber-50 rounded-tr-md'
                    : 'bg-[#162033] text-slate-100 rounded-tl-md'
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
                    className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-xl bg-black/25 hover:bg-black/35 border-l-2 transition disabled:cursor-default block"
                    style={{ borderLeftColor: zoneColor }}
                  >
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-200">
                      <Reply
                        className="w-3 h-3 shrink-0"
                        style={{ color: zoneColor }}
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {msg.reply_to_nickname || 'ข้อความก่อนหน้า'}
                      </span>
                    </span>
                    {msg.reply_to_preview && (
                      <span className="block text-[11px] text-slate-300/80 truncate mt-0.5">
                        {msg.reply_to_preview}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleActions(msg.id)}
                  aria-expanded={isActionsVisible}
                  aria-label="แตะเพื่อแสดงปุ่มตอบกลับหรือจัดการข้อความ"
                  className="text-left block w-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCD36A]/60"
                >
                  {msg.content}
                </button>
              </div>

              {/* Timestamp + Ultra-Subtle Actions Column */}
              <div
                className={`flex flex-col shrink-0 gap-0.5 pb-0.5 ${
                  isOwn ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`flex items-center transition-opacity duration-150 ${
                    isActionsVisible
                      ? 'opacity-100'
                      : 'opacity-20 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-within:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onReply(msg)}
                    title={`ตอบกลับ ${msg.nickname}`}
                    aria-label={`ตอบกลับข้อความของ ${msg.nickname}`}
                    className="w-7 h-7 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-[#FCD36A] hover:bg-white/[0.08] transition"
                  >
                    <Reply className="w-3 h-3" aria-hidden="true" />
                  </button>

                  {isOwn ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onStartEdit(msg)}
                        title="แก้ไขข้อความ"
                        aria-label="แก้ไขข้อความของคุณ"
                        className="w-7 h-7 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-[#7EC8E3] hover:bg-white/[0.08] transition"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDelete(msg)}
                        title="ลบข้อความ"
                        aria-label="ลบข้อความของคุณ"
                        className="w-7 h-7 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-rose-400 hover:bg-rose-500/15 transition"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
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
                      className={`w-7 h-7 inline-flex items-center justify-center rounded-full transition ${
                        alreadyReported
                          ? 'text-rose-400/35 cursor-default'
                          : 'text-slate-400 hover:text-rose-400 hover:bg-rose-500/15'
                      }`}
                    >
                      <Flag className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <span className="text-[10px] text-slate-400/75 tabular-nums leading-none px-0.5">
                  {msg.edited_at ? `แก้ไขแล้ว ${shortTime}` : shortTime}
                </span>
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
  const [safetyNoticeDismissed, setSafetyNoticeDismissed] = useState(false);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [unreadNewCount, setUnreadNewCount] = useState(0);
  const [isScrolledUp, setIsScrolledUp] = useState(false);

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

  const scrollToBottom = useCallback((smooth = true) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth && !prefersReduced ? 'smooth' : 'auto',
    });
    setUnreadNewCount(0);
    setIsScrolledUp(false);
  }, []);

  const handleFeedScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const scrolledAway = distanceFromBottom > 180;
    setIsScrolledUp(scrolledAway);
    if (!scrolledAway) {
      setUnreadNewCount(0);
    }
  }, []);

  // Scroll preservation for prepended history + guaranteed initial jump to bottom + unread pill trigger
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

    if (initialScrolledRoomRef.current !== roomKey) {
      initialScrolledRoomRef.current = roomKey;
      lastMessageIdRef.current = lastMsg.id;
      setUnreadNewCount(0);
      setIsScrolledUp(false);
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
        scrollToBottom(true);
      } else {
        setUnreadNewCount((c) => c + 1);
        setIsScrolledUp(true);
      }
    }
  }, [messages, zoneId, isMultiBlock, activeBlockId, identity.clientId, scrollToBottom]);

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
    ? `บล็อก ${activeBlockId}`
    : isMajorZoneRoom
      ? `โซนใหญ่ ${zone.id}`
      : `โซน ${zone.id}`;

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

  // Clear reply/edit/active message state when switching zones or rooms
  useEffect(() => {
    setReplyingTo(null);
    setEditingMsgId(null);
    setEditDraft('');
    setDeletingTarget(null);
    setHighlightedMessageId(null);
    setActiveMessageId(null);
    setUnreadNewCount(0);
    setIsScrolledUp(false);
  }, [zoneId, activeBlockId]);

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

  const handleToggleActions = useCallback((messageId: string) => {
    setActiveMessageId((prev) => (prev === messageId ? null : messageId));
  }, []);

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
      if (
        isMultiBlock &&
        result.postedSubBlock !== undefined &&
        result.postedSubBlock !== activeBlockId
      ) {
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
    setActiveMessageId(null);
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
    setActiveMessageId(null);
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
    setActiveMessageId(null);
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

  const hasDraftText = inputText.trim().length > 0;
  const canSend = hasDraftText && cooldown === 0 && !sending;
  const remainingChars = MAX_MESSAGE_LENGTH - inputText.length;

  return (
    <section
      style={mobileViewportStyle}
      className="fixed inset-x-0 top-0 z-50 h-[100dvh] flex flex-col overflow-hidden overscroll-none touch-none bg-[#0B1221] pt-[env(safe-area-inset-top)] lg:pt-0 lg:static lg:z-auto lg:h-[calc(100dvh-168px)] lg:min-h-[500px] lg:max-h-[760px] lg:rounded-2xl lg:shadow-xl lg:ring-1 lg:ring-white/[0.07] lg:touch-auto"
      aria-label={`ห้อง${roomHeading}`}
    >
      {/* Compact Single-Row Messenger Header (h-14) */}
      <header className="shrink-0 h-14 px-2.5 sm:px-3.5 bg-[#0E1729] border-b border-white/[0.06] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="กลับไปดูผังสนาม"
            title="กลับไปดูผังสนาม"
            className="lg:hidden w-9 h-9 inline-flex items-center justify-center rounded-full text-slate-200 hover:bg-white/[0.08] active:scale-95 transition shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          {/* Compact Zone Badge */}
          <span
            className="h-8 min-w-[32px] px-2 rounded-xl inline-flex items-center justify-center font-display font-bold text-xs shrink-0"
            style={{ backgroundColor: zone.color, color: zone.textColor }}
            aria-hidden="true"
          >
            {isSubBlockRoom ? activeBlockId : zone.id}
          </span>

          <div className="min-w-0 leading-tight">
            <h2 className="font-display font-bold text-[15px] text-white truncate">
              {roomHeading}
            </h2>
            <p className="inline-flex items-center gap-1 text-[11px] text-emerald-400/95 font-medium tabular-nums">
              <Users className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{roomOnlineCount} ออนไลน์</span>
            </p>
          </div>
        </div>

        {/* Right Actions: Profile/Edit Nickname Pill + Compact Icon Share */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenNicknameModal}
            aria-label={`แก้ไขชื่อเล่น ปัจจุบันคือ ${identity.nickname}`}
            title="แตะเพื่อแก้ไขชื่อเล่น"
            className="h-9 max-w-[132px] sm:max-w-[156px] inline-flex items-center gap-1.5 pl-1.5 pr-2.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-slate-200 transition active:scale-95"
          >
            <ConcertAvatar seed={identity.clientId} color={identity.avatarColor} size="xs" />
            <span className="truncate">{identity.nickname}</span>
            <Edit3 className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleShareRoom}
            aria-label={`คัดลอกลิงก์ห้อง${roomHeading}`}
            title="แชร์ลิงก์ห้องนี้"
            className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 transition active:scale-95 shrink-0"
          >
            {copiedShare ? (
              <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Share2 className="w-4 h-4 text-[#FCD36A]" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Borderless Segmented Filter & Room Bar */}
      <div className="shrink-0 px-3 py-1.5 bg-[#0E1729]/95 border-b border-white/[0.05] flex items-center gap-2 overflow-x-auto no-scrollbar touch-pan-x">
        {/* Segmented Content Toggle: ทั้งหมด / การ์ดหาเพื่อน */}
        <div
          role="group"
          aria-label="กรองข้อความในห้องนี้"
          className="inline-flex items-center p-0.5 rounded-full bg-white/[0.05] shrink-0"
        >
          <button
            type="button"
            aria-pressed={chatFilter === 'all'}
            onClick={() => setChatFilter('all')}
            className={`min-h-[28px] px-3 py-1 rounded-full text-xs font-semibold transition ${
              chatFilter === 'all'
                ? 'bg-white/[0.14] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            ทั้งหมด
          </button>

          <button
            type="button"
            aria-pressed={chatFilter === 'buddy_cards'}
            onClick={() => setChatFilter('buddy_cards')}
            className={`min-h-[28px] inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold transition tabular-nums ${
              chatFilter === 'buddy_cards'
                ? 'font-bold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
            style={
              chatFilter === 'buddy_cards'
                ? { backgroundColor: zone.color, color: zone.textColor }
                : undefined
            }
          >
            <IdCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>การ์ดหาเพื่อน</span>
            {buddyCardCount > 0 && <span className="opacity-85">({buddyCardCount})</span>}
          </button>
        </div>

        {/* Seamless Multi-block Room Switcher Pills */}
        {isMultiBlock && (
          <div
            role="navigation"
            aria-label={`สลับห้องแชทโซนใหญ่และบล็อกย่อยใน${zone.name}`}
            className="flex items-center gap-1.5 shrink-0 ml-auto"
          >
            <button
              type="button"
              aria-pressed={isMajorZoneRoom}
              onClick={() => onChangeActiveBlock(null)}
              className={`min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition tabular-nums shrink-0 ${
                isMajorZoneRoom
                  ? 'bg-white/[0.14] text-white'
                  : 'bg-white/[0.05] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>โซนใหญ่ ({roomCounts.majorCount})</span>
            </button>

            {quickSubBlockId && (
              <button
                type="button"
                aria-pressed={isSubBlockRoom}
                onClick={() => onChangeActiveBlock(quickSubBlockId)}
                className={`min-h-[28px] inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition tabular-nums shrink-0 ${
                  isSubBlockRoom
                    ? 'bg-[#FCD36A]/20 text-[#FCD36A]'
                    : 'bg-white/[0.05] text-slate-400 hover:text-slate-200'
                }`}
              >
                <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  {quickSubBlockId} ({roomCounts.blockCounts[quickSubBlockId] ?? 0})
                </span>
              </button>
            )}

            <label htmlFor="sub-block-room-select" className="sr-only">
              เปลี่ยนบล็อกย่อยใน{zone.name}
            </label>
            <select
              ref={subBlockSelectRef}
              id="sub-block-room-select"
              aria-label={`เปลี่ยนบล็อกย่อยใน${zone.name}`}
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  onChangeActiveBlock(e.target.value);
                }
              }}
              className="min-h-[28px] px-2.5 py-0.5 rounded-full bg-white/[0.06] text-base sm:text-[11px] font-medium text-slate-200 touch-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50"
            >
              <option value="" disabled className="bg-[#0E1729] text-slate-300">
                เลือกบล็อก...
              </option>
              {zone.blocks.map((blk) => (
                <option key={blk} value={blk} className="bg-[#0E1729] text-white">
                  {blk} ({roomCounts.blockCounts[blk] ?? 0})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Subtle Realtime Connection Status Strip (only when reconnecting/offline) */}
      {isSupabaseConfigured && connectionStatus !== 'connected' && (
        <div
          role="status"
          aria-live="polite"
          className={`shrink-0 px-3.5 py-1.5 flex items-center justify-center gap-2 text-xs font-medium ${
            connectionStatus === 'offline'
              ? 'bg-rose-950/90 text-rose-200'
              : 'bg-amber-950/90 text-amber-200'
          }`}
        >
          {connectionStatus === 'offline' ? (
            <>
              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>ขณะนี้ออฟไลน์ กรุณาตรวจสอบอินเทอร์เน็ต</span>
            </>
          ) : (
            <>
              <RefreshCw
                className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none shrink-0"
                aria-hidden="true"
              />
              <span>กำลังเชื่อมต่อห้องแชทใหม่อัตโนมัติ...</span>
            </>
          )}
        </div>
      )}

      {/* Scrollable Chat Canvas (relative wrapper for floating "ข้อความใหม่" pill) */}
      <div className="relative flex-1 min-h-0 flex flex-col bg-[#0B1221]">
        <div
          ref={scrollContainerRef}
          onScroll={handleFeedScroll}
          role="log"
          aria-live="polite"
          aria-label={`ข้อความในห้อง${roomHeading}`}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y custom-scrollbar px-3 sm:px-4 pt-4 pb-4"
        >
          {/* Single-Line Dismissible Anti-Scam Notice (scrolls naturally with feed) */}
          {!safetyNoticeDismissed && (
            <div className="mb-3 flex justify-center">
              <div className="inline-flex items-center gap-2 max-w-full px-3 py-1.5 rounded-full bg-amber-400/[0.09] text-amber-200/90 text-[11px] leading-tight">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="truncate">{COMPACT_SAFETY_NOTICE}</span>
                <button
                  type="button"
                  onClick={() => setSafetyNoticeDismissed(true)}
                  aria-label="ซ่อนข้อความแจ้งเตือน"
                  className="w-5 h-5 inline-flex items-center justify-center rounded-full text-amber-200/70 hover:text-amber-100 hover:bg-amber-400/15 transition shrink-0"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Truthful Preview Mode Notice */}
          {!isSupabaseConfigured && (
            <p className="mb-3 text-[11px] text-slate-400 text-center px-3 py-1.5 rounded-full bg-white/[0.04]">
              โหมดพรีวิว: ข้อความตัวอย่างบนเครื่องนี้เท่านั้น
            </p>
          )}

          {/* Load Older Pagination Button */}
          {hasMore && !loadError && (
            <div className="flex justify-center pb-3">
              <button
                type="button"
                onClick={handleLoadOlder}
                disabled={loadingMore}
                className="min-h-[32px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-slate-200 transition disabled:opacity-50"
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
              className="space-y-4 py-4"
            >
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-end gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-slate-800 shrink-0 animate-pulse motion-reduce:animate-none" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-28 rounded-full bg-slate-800 animate-pulse motion-reduce:animate-none" />
                    <div className="h-11 w-3/4 rounded-2xl bg-slate-800/80 animate-pulse motion-reduce:animate-none" />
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
                className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FCD36A] text-[#0B1221] font-display font-bold text-sm hover:brightness-105 transition active:scale-95"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                ลองโหลดใหม่
              </button>
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-10 space-y-3">
              <div className="inline-flex items-center gap-2">
                {chatFilter === 'buddy_cards' ? (
                  <IdCard
                    className="w-5 h-5 shrink-0"
                    style={{ color: zone.color }}
                    aria-hidden="true"
                  />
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
                      ? `ยังไม่มีข้อความในบล็อก ${activeBlockId}`
                      : isMajorZoneRoom
                        ? `ยังไม่มีข้อความในโซนใหญ่ ${zone.id}`
                        : `ยังไม่มีข้อความในโซน ${zone.id}`}
                </p>
              </div>
              <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                {chatFilter === 'buddy_cards'
                  ? 'กด "+ ฝากคอนแทค" ด้านล่างเพื่อแปะ IG / X / LINE ให้เพื่อนร่วมโซนทักมาคุยต่อได้เลย'
                  : 'เริ่มทักทายหาเพื่อนไปคอนเสิร์ตคนแรกได้เลย หรือแตะปุ่มข้อความด่วนด้านล่าง'}
              </p>

              {chatFilter === 'buddy_cards' ? (
                <button
                  type="button"
                  onClick={() => setBuddyModalOpen(true)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-display font-bold text-xs transition hover:brightness-105 active:scale-95"
                  style={{ backgroundColor: zone.color, color: zone.textColor }}
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>ฝากคอนแทคคนแรก</span>
                </button>
              ) : (
                isSubBlockRoom && (
                  <button
                    type="button"
                    onClick={() => onChangeActiveBlock(null)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-slate-100 transition active:scale-95"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#FCD36A]" aria-hidden="true" />
                    <span>ไปห้องโซนใหญ่ {zone.id} ({roomCounts.majorCount})</span>
                  </button>
                )
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {visibleMessages.map((msg, index) => {
                const prevMsg = index > 0 ? visibleMessages[index - 1] : null;
                const currentDayKey = getThaiDayKey(msg.created_at);
                const prevDayKey = prevMsg ? getThaiDayKey(prevMsg.created_at) : '';
                const showDayDivider = Boolean(currentDayKey && currentDayKey !== prevDayKey);

                const isWithinGroupWindow =
                  Boolean(prevMsg) &&
                  !showDayDivider &&
                  prevMsg!.client_id === msg.client_id &&
                  prevMsg!.message_type !== 'buddy_card' &&
                  msg.message_type !== 'buddy_card' &&
                  new Date(msg.created_at).getTime() - new Date(prevMsg!.created_at).getTime() <
                    5 * 60_000;

                return (
                  <React.Fragment key={msg.id}>
                    {showDayDivider && (
                      <div className="py-2.5 flex justify-center">
                        <span className="px-3 py-1 rounded-full bg-white/[0.06] text-[11px] font-medium text-slate-400">
                          {formatThaiDayDivider(msg.created_at)}
                        </span>
                      </div>
                    )}

                    <MessageRow
                      msg={msg}
                      isOwn={msg.client_id === identity.clientId}
                      isGrouped={isWithinGroupWindow}
                      isActionsVisible={activeMessageId === msg.id}
                      isHighlighted={highlightedMessageId === msg.id}
                      isEditing={editingMsgId === msg.id}
                      editDraft={editingMsgId === msg.id ? editDraft : ''}
                      savingEdit={savingEdit}
                      alreadyReported={reportedIds.has(msg.id)}
                      zoneColor={zone.color}
                      zoneTextColor={zone.textColor}
                      onToggleActions={handleToggleActions}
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
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating "ข้อความใหม่" Scroll-to-Bottom Pill */}
        {isScrolledUp && visibleMessages.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center z-20 px-4">
            <button
              type="button"
              onClick={() => scrollToBottom(true)}
              className="pointer-events-auto min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1B2A47] hover:bg-[#233558] text-xs font-semibold text-white shadow-lg ring-1 ring-white/10 transition active:scale-95"
            >
              <ArrowDown className="w-3.5 h-3.5 text-[#FCD36A] shrink-0" aria-hidden="true" />
              <span>
                {unreadNewCount > 0 ? `ข้อความใหม่ (${unreadNewCount})` : 'ไปข้อความล่าสุด'}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Unified Warm Bottom Composer (#111827, zero border fatigue) */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#111827] border-t border-white/[0.06] space-y-2"
      >
        {/* Active Reply Preview Pill */}
        {replyingTo && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl bg-white/[0.05]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-1 h-7 rounded-full shrink-0"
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
              className="w-7 h-7 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition shrink-0 inline-flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Slim Borderless Quick Chips (hidden automatically once user starts typing) */}
        {!hasDraftText && !replyingTo && (
          <div
            aria-label="ข้อความด่วนสำหรับเริ่มบทสนทนา"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x"
          >
            {QUICK_CHAT_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => handleQuickChipClick(chip)}
                className="shrink-0 px-3 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-slate-300 hover:text-white text-xs transition active:scale-95"
              >
                {chip}
              </button>
            ))}
          </div>
        )}

        {/* Unified Single Input Row: [+ ฝากคอนแทค] [Soft Pill Input] [Circular Send] */}
        <div className="flex items-end gap-2">
          <button
            type="button"
            onClick={() => setBuddyModalOpen(true)}
            aria-label="แปะการ์ดฝากคอนแทค IG, X หรือ LINE"
            title="ฝาก IG / X / LINE"
            style={{ backgroundColor: 'rgba(252, 211, 106, 0.16)' }}
            className="min-h-[40px] py-2 px-3 rounded-full hover:brightness-110 text-[#FCD36A] text-xs font-semibold inline-flex items-center gap-1 transition active:scale-95 shrink-0"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">ฝากคอนแทค</span>
          </button>

          <div className="relative flex-1 min-w-0">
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
              placeholder="พิมพ์คุย หรือกดฝาก IG/LINE..."
              className="w-full min-h-[40px] max-h-24 resize-none px-4 py-2.5 rounded-[22px] bg-white/[0.07] text-base sm:text-sm leading-snug text-white placeholder:text-slate-400/70 touch-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50 transition"
            />
            {remainingChars <= 40 && hasDraftText && (
              <span
                className={`absolute right-3 bottom-1 text-[10px] tabular-nums pointer-events-none ${
                  remainingChars <= 20 ? 'text-amber-300 font-semibold' : 'text-slate-400'
                }`}
              >
                {remainingChars}
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={!canSend}
            aria-label={cooldown > 0 ? `รอส่งอีกครั้งใน ${cooldown} วินาที` : 'ส่งข้อความ'}
            title={cooldown > 0 ? `รอ ${cooldown} วินาที` : 'ส่งข้อความ'}
            className={`w-10 h-10 rounded-full inline-flex items-center justify-center transition active:scale-95 shrink-0 ${
              canSend
                ? 'shadow-sm hover:brightness-105 cursor-pointer'
                : 'bg-white/[0.08] text-slate-400 cursor-not-allowed'
            }`}
            style={
              canSend
                ? { backgroundColor: zone.color, color: zone.textColor }
                : undefined
            }
          >
            {cooldown > 0 ? (
              <span className="text-xs font-display font-bold tabular-nums">{cooldown}s</span>
            ) : (
              <Send className="w-4 h-4 -ml-0.5" aria-hidden="true" />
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

      {/* Delete Own Message Confirmation Bottom Sheet / Dialog */}
      {deletingTarget && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 touch-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="ปิดหน้าต่างยืนยันการลบ"
            onClick={() => setDeletingTarget(null)}
            className="fixed inset-0 bg-[#070C17]/80 backdrop-blur-sm cursor-default"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            className="relative z-10 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#131C2E] border border-white/[0.08] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 shadow-2xl animate-fade-in motion-reduce:animate-none"
          >
            <div className="-mt-2 mb-1 flex justify-center sm:hidden" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-400" aria-hidden="true" />
                <h3
                  id="delete-dialog-title"
                  className="font-display font-bold text-base text-white"
                >
                  ลบข้อความนี้?
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDeletingTarget(null)}
                aria-label="ปิด"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="px-3.5 py-2.5 rounded-2xl bg-[#0B1221] text-xs text-slate-300 break-words whitespace-pre-wrap max-h-28 overflow-y-auto">
              {deletingTarget.content}
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              ข้อความนี้จะถูกซ่อนออกจากห้องแชททันที และไม่สามารถกู้คืนเองได้
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submittingDelete}
                onClick={() => setDeletingTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-full text-xs font-medium text-slate-300 hover:bg-white/[0.08] transition"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={submittingDelete}
                onClick={handleConfirmDelete}
                className="min-h-[42px] px-5 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-white font-display font-bold text-xs transition disabled:opacity-50"
              >
                {submittingDelete ? 'กำลังลบ...' : 'ยืนยันการลบ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Bottom Sheet / Dialog */}
      {reportingTarget && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 touch-auto">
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
            aria-labelledby="report-dialog-title"
            tabIndex={-1}
            className="relative z-10 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#131C2E] border border-white/[0.08] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 shadow-2xl animate-fade-in motion-reduce:animate-none"
          >
            <div className="-mt-2 mb-1 flex justify-center sm:hidden" aria-hidden="true">
              <span className="w-10 h-1 rounded-full bg-white/20" />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-rose-400" aria-hidden="true" />
                <h3 id="report-dialog-title" className="font-display font-bold text-base text-white">
                  รายงานข้อความไม่เหมาะสม
                </h3>
              </div>
              <button
                ref={reportCloseBtnRef}
                type="button"
                onClick={() => setReportingTarget(null)}
                aria-label="ปิดหน้าต่างรายงานข้อความ"
                className="w-9 h-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#0B1221] text-xs text-slate-300 space-y-1">
              <p className="font-semibold text-white">{reportingTarget.nickname}</p>
              <p className="line-clamp-3 break-words">{reportingTarget.content}</p>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-400">เลือกเหตุผลที่ต้องการรายงาน:</p>
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  disabled={submittingReport}
                  onClick={() => handleConfirmReport(reason)}
                  className="w-full min-h-[44px] text-left px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-rose-500/20 text-xs font-medium text-slate-100 transition disabled:opacity-50"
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
