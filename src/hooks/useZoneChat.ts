import { useCallback, useEffect, useRef, useState } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import { ZONE_MAP } from '../data/stadiumData';
import {
  addDemoMessage,
  deleteDemoMessage,
  editDemoMessage,
  getDemoMessages,
  getDemoZoneRoomCounts,
  reportDemoMessage,
  subscribeDemoStore,
} from '../lib/demoStore';
import { setLastSendTimestamp } from '../lib/identity';
import {
  LINK_BLOCKED_ERROR,
  validateBuddyCardNote,
  validateChatMessage,
  validateContactHandle,
  validateNickname,
} from '../lib/safety';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  BuddyCardInput,
  ChatMessage,
  ConnectionStatus,
  MajorZoneId,
  ReplyTarget,
  UserIdentity,
  ZoneRoomCounts,
} from '../types';

const PAGE_SIZE = 100;
const ROOM_PRESENCE_DEBOUNCE_MS = 350;
const ROOM_COUNTS_DEBOUNCE_MS = 600;

interface UseZoneChatOptions {
  zoneId: MajorZoneId | null;
  subBlock?: string | null;
  identity: UserIdentity;
}

interface SupabaseLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

function createEmptyRoomCounts(): ZoneRoomCounts {
  return { majorCount: 0, blockCounts: {} };
}

function getBrowserOnlineState(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function resolveRoomContext(
  zoneId: MajorZoneId | null,
  subBlock: string | null | undefined
): {
  isMultiBlock: boolean;
  effectiveSubBlock: string | null;
  effectiveRoomKey: string;
} {
  if (!zoneId) {
    return { isMultiBlock: false, effectiveSubBlock: null, effectiveRoomKey: 'NONE' };
  }
  const zoneConfig = ZONE_MAP[zoneId];
  const isMultiBlock = zoneConfig.blocks.length > 1;
  if (!isMultiBlock) {
    return {
      isMultiBlock: false,
      effectiveSubBlock: zoneConfig.blocks[0],
      effectiveRoomKey: zoneId,
    };
  }
  const validSubBlock = subBlock && zoneConfig.blocks.includes(subBlock) ? subBlock : null;
  return {
    isMultiBlock: true,
    effectiveSubBlock: validSubBlock,
    effectiveRoomKey: validSubBlock ?? 'MAJOR',
  };
}

function matchesRoom(
  msg: Pick<ChatMessage, 'zone_id' | 'sub_block'>,
  targetZone: MajorZoneId | null,
  targetIsMultiBlock: boolean,
  targetSubBlock: string | null
): boolean {
  if (!targetZone || msg.zone_id !== targetZone) return false;
  if (!targetIsMultiBlock) return true;
  return targetSubBlock === null ? msg.sub_block === null : msg.sub_block === targetSubBlock;
}

function mapDatabaseError(
  error: SupabaseLikeError | null | undefined,
  context: 'send' | 'report'
): string {
  const combined = `${error?.message ?? ''} ${error?.details ?? ''} ${error?.hint ?? ''}`.toUpperCase();
  const code = error?.code ?? '';

  if (combined.includes('SITE_PAUSED')) {
    return 'เว็บไซต์หลักปิดพักการใช้งานหลังจบคอนเสิร์ตแล้ว';
  }
  if (combined.includes('NOT_MESSAGE_OWNER')) {
    return 'สามารถแก้ไขหรือลบได้เฉพาะข้อความที่ส่งจากอุปกรณ์นี้เท่านั้น';
  }
  if (combined.includes('INVALID_REPLY_TARGET')) {
    return 'ไม่พบข้อความต้นทางที่จะตอบกลับ (อาจถูกซ่อนไปแล้ว)';
  }
  if (combined.includes('RATE_LIMIT_COOLDOWN')) {
    return 'ส่งข้อความเร็วเกินไป กรุณารอสักครู่ (4 วินาที) แล้วลองใหม่';
  }
  if (combined.includes('RATE_LIMIT_BURST')) {
    return 'คุณส่งข้อความถี่เกินไป กรุณารอสักครู่แล้วค่อยส่งใหม่';
  }
  if (combined.includes('DUPLICATE_MESSAGE')) {
    return 'คุณเพิ่งส่งข้อความเดิมไปแล้ว กรุณาเปลี่ยนข้อความหรือรอสักครู่';
  }
  if (combined.includes('CHAT_EXPIRED')) {
    return 'ห้องแชทนี้ปิดรับข้อความแล้ว (หมดเขตหลัง 20 ธ.ค. 2569)';
  }
  if (combined.includes('INVALID_CONTACT_HANDLE')) {
    return 'Username / ID ไม่ถูกต้อง (ใช้ได้เฉพาะอังกฤษ ตัวเลข . _ - ไม่เกิน 35 ตัว และห้ามใส่ลิงก์)';
  }
  if (combined.includes('INVALID_CONTACT_PLATFORM')) {
    return 'กรุณาเลือกช่องทางติดต่อ (IG / X / LINE)';
  }
  if (combined.includes('BLOCKED_CONTENT') || combined.includes('MESSAGES_CONTENT_CHECK')) {
    return LINK_BLOCKED_ERROR;
  }
  if (combined.includes('SELF_REPORT')) {
    return 'ไม่สามารถรายงานข้อความของตัวเองได้';
  }
  if (combined.includes('ALREADY_HIDDEN')) {
    return 'ข้อความนี้ถูกซ่อนไปแล้ว';
  }
  if (combined.includes('RATE_LIMIT_REPORT')) {
    return 'คุณส่งรายงานถี่เกินไป กรุณารอสักครู่แล้วลองใหม่';
  }
  if (code === '23505') {
    return context === 'report'
      ? 'คุณได้รายงานข้อความนี้ไปแล้ว'
      : 'ข้อมูลซ้ำ กรุณาลองใหม่อีกครั้ง';
  }
  if (code === '23514') {
    if (combined.includes('NICKNAME')) {
      return 'ชื่อเล่นไม่ถูกต้องหรือยาวเกิน 20 ตัวอักษร กรุณาตั้งชื่อเล่นใหม่';
    }
    if (combined.includes('CONTENT')) {
      return LINK_BLOCKED_ERROR;
    }
    return 'ข้อมูลข้อความไม่ถูกต้อง กรุณาตรวจสอบและลองใหม่';
  }
  if (code === '42501') {
    return context === 'send'
      ? 'ไม่สามารถส่งข้อความได้ในขณะนี้ (ห้องแชทอาจปิดรับข้อความแล้ว)'
      : 'ไม่สามารถส่งรายงานได้ในขณะนี้';
  }
  if (!getBrowserOnlineState()) {
    return 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต กรุณาตรวจสอบสัญญาณแล้วลองใหม่';
  }

  return context === 'send'
    ? 'ส่งข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
    : 'ไม่สามารถส่งรายงานได้ กรุณาลองใหม่';
}

export function useZoneChat({ zoneId, subBlock = null, identity }: UseZoneChatOptions) {
  const { isMultiBlock, effectiveSubBlock, effectiveRoomKey } = resolveRoomContext(zoneId, subBlock);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [sending, setSending] = useState(false);
  const [roomOnlineCount, setRoomOnlineCount] = useState(1);
  const [roomCounts, setRoomCounts] = useState<ZoneRoomCounts>(() =>
    !isSupabaseConfigured && zoneId ? getDemoZoneRoomCounts(zoneId) : createEmptyRoomCounts()
  );
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(() =>
    getBrowserOnlineState() ? 'connected' : 'offline'
  );

  const activeZoneRef = useRef<MajorZoneId | null>(zoneId);
  activeZoneRef.current = zoneId;

  const activeIsMultiBlockRef = useRef<boolean>(isMultiBlock);
  activeIsMultiBlockRef.current = isMultiBlock;

  const activeSubBlockRef = useRef<string | null>(effectiveSubBlock);
  activeSubBlockRef.current = effectiveSubBlock;

  const activeRoomKeyRef = useRef<string>(effectiveRoomKey);
  activeRoomKeyRef.current = effectiveRoomKey;

  const identityRef = useRef<UserIdentity>(identity);
  identityRef.current = identity;

  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  const oldestTimestampRef = useRef<string | null>(null);
  const loadRequestIdRef = useRef(0);
  const olderRequestIdRef = useRef(0);
  const countsRequestIdRef = useRef(0);

  const presenceChannelRef = useRef<RealtimeChannel | null>(null);
  const presenceSubscribedRef = useRef(false);

  const isOnlineRef = useRef<boolean>(getBrowserOnlineState());
  const dbDisconnectedRef = useRef(false);
  const presenceDisconnectedRef = useRef(false);

  const recomputeConnectionStatus = useCallback(() => {
    if (!isOnlineRef.current) {
      setConnectionStatus('offline');
      return;
    }
    if (dbDisconnectedRef.current || presenceDisconnectedRef.current) {
      setConnectionStatus('reconnecting');
      return;
    }
    setConnectionStatus('connected');
  }, []);

  // Fetch exact per-room message counts (Major Zone vs each Sub-block) inside targetZone
  const fetchZoneRoomCounts = useCallback(async (targetZone: MajorZoneId) => {
    if (!isSupabaseConfigured || !supabase) {
      setRoomCounts(getDemoZoneRoomCounts(targetZone));
      return;
    }

    const reqId = ++countsRequestIdRef.current;
    try {
      const { data, error } = await supabase.rpc('get_zone_room_counts', {
        p_zone_id: targetZone,
      });

      if (activeZoneRef.current !== targetZone || countsRequestIdRef.current !== reqId) {
        return;
      }

      if (!error && Array.isArray(data)) {
        let majorCount = 0;
        const blockCounts: Record<string, number> = {};
        for (const row of data as Array<{ sub_block: string | null; message_count: number | string }>) {
          const count = Number(row?.message_count) || 0;
          if (row?.sub_block === null) {
            majorCount = count;
          } else if (typeof row?.sub_block === 'string') {
            blockCounts[row.sub_block] = count;
          }
        }
        setRoomCounts({ majorCount, blockCounts });
        return;
      }

      // Graceful fallback if get_zone_room_counts RPC is not yet deployed
      const fallback = await supabase
        .from('messages')
        .select('sub_block')
        .eq('zone_id', targetZone)
        .eq('is_hidden', false);

      if (
        activeZoneRef.current !== targetZone ||
        countsRequestIdRef.current !== reqId ||
        fallback.error ||
        !fallback.data
      ) {
        return;
      }

      let majorCount = 0;
      const blockCounts: Record<string, number> = {};
      for (const row of fallback.data as Array<{ sub_block: string | null }>) {
        if (row.sub_block === null) {
          majorCount += 1;
        } else {
          blockCounts[row.sub_block] = (blockCounts[row.sub_block] ?? 0) + 1;
        }
      }
      setRoomCounts({ majorCount, blockCounts });
    } catch {
      // Retain last known counts on transient network failure
    }
  }, []);

  // Fetch the latest page of messages strictly for (targetZone, targetSubBlock)
  const fetchRoomLatest = useCallback(
    async (
      targetZone: MajorZoneId,
      targetSubBlock: string | null,
      mode: 'initial' | 'catchup'
    ) => {
      if (!isSupabaseConfigured || !supabase) return;

      const targetCtx = resolveRoomContext(targetZone, targetSubBlock);
      const reqId = mode === 'initial' ? ++loadRequestIdRef.current : loadRequestIdRef.current;

      if (mode === 'initial') {
        setLoading(true);
        setLoadError(null);
      }

      try {
        let query = supabase
          .from('messages')
          .select('*')
          .eq('zone_id', targetZone)
          .eq('is_hidden', false);

        if (targetCtx.isMultiBlock) {
          query =
            targetCtx.effectiveSubBlock === null
              ? query.is('sub_block', null)
              : query.eq('sub_block', targetCtx.effectiveSubBlock);
        }

        const { data, error } = await query
          .order('created_at', { ascending: false })
          .limit(PAGE_SIZE);

        if (
          activeZoneRef.current !== targetZone ||
          activeRoomKeyRef.current !== targetCtx.effectiveRoomKey ||
          loadRequestIdRef.current !== reqId
        ) {
          return;
        }

        if (error) {
          if (mode === 'initial') {
            setLoadError(
              getBrowserOnlineState()
                ? 'โหลดข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
                : 'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้ กรุณาตรวจสอบสัญญาณแล้วลองใหม่'
            );
          }
          return;
        }

        const rows = (data as ChatMessage[]) ?? [];
        const freshChronological = [...rows].reverse();

        if (mode === 'initial') {
          setMessages(freshChronological);
          setHasMore(rows.length === PAGE_SIZE);
          oldestTimestampRef.current = freshChronological[0]?.created_at ?? null;
          setLoadError(null);
          return;
        }

        // Catch-up mode: merge fresh latest window with any older paginated history so both
        // missed inserts and missed hides/deletes during offline/background gaps are reconciled.
        setMessages((prev) => {
          if (freshChronological.length < PAGE_SIZE) {
            oldestTimestampRef.current = freshChronological[0]?.created_at ?? null;
            return freshChronological;
          }
          const windowStart = freshChronological[0].created_at;
          const freshIds = new Set(freshChronological.map((m) => m.id));
          const preservedOlder = prev.filter(
            (m) => m.created_at < windowStart && !freshIds.has(m.id)
          );
          const merged = [...preservedOlder, ...freshChronological];
          oldestTimestampRef.current = merged[0]?.created_at ?? null;
          return merged;
        });

        if (freshChronological.length < PAGE_SIZE) {
          setHasMore(false);
        }
        setLoadError(null);
      } catch {
        if (
          activeZoneRef.current !== targetZone ||
          activeRoomKeyRef.current !== targetCtx.effectiveRoomKey ||
          loadRequestIdRef.current !== reqId
        ) {
          return;
        }
        if (mode === 'initial') {
          setLoadError(
            getBrowserOnlineState()
              ? 'เกิดข้อผิดพลาดระหว่างโหลดข้อความ กรุณาลองใหม่อีกครั้ง'
              : 'ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้ กรุณาตรวจสอบสัญญาณแล้วลองใหม่'
          );
        }
      } finally {
        if (
          mode === 'initial' &&
          activeZoneRef.current === targetZone &&
          activeRoomKeyRef.current === targetCtx.effectiveRoomKey &&
          loadRequestIdRef.current === reqId
        ) {
          setLoading(false);
        }
      }
    },
    []
  );

  // Effect 1: Load active room messages whenever (zoneId, effectiveSubBlock) changes
  // (Never depends on identity.nickname so editing nickname never wipes or reloads messages.)
  useEffect(() => {
    olderRequestIdRef.current += 1;
    setLoadingMore(false);

    if (!zoneId) {
      loadRequestIdRef.current += 1;
      countsRequestIdRef.current += 1;
      setMessages([]);
      setRoomCounts(createEmptyRoomCounts());
      setLoading(false);
      setLoadError(null);
      setHasMore(false);
      setRoomOnlineCount(1);
      oldestTimestampRef.current = null;
      dbDisconnectedRef.current = false;
      recomputeConnectionStatus();
      return;
    }

    // Demo fallback mode when Supabase env vars are not configured
    if (!isSupabaseConfigured || !supabase) {
      const loadDemo = () => {
        const roomMsgs = getDemoMessages()
          .filter(
            (m) => !m.is_hidden && matchesRoom(m, zoneId, isMultiBlock, effectiveSubBlock)
          )
          .sort((a, b) => a.created_at.localeCompare(b.created_at));
        setMessages(roomMsgs);
        setRoomCounts(getDemoZoneRoomCounts(zoneId));
        setLoading(false);
        setLoadError(null);
        setHasMore(false);
        setRoomOnlineCount(1);
      };

      const handleOnline = () => {
        isOnlineRef.current = true;
        recomputeConnectionStatus();
      };
      const handleOffline = () => {
        isOnlineRef.current = false;
        recomputeConnectionStatus();
      };

      loadDemo();
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      const unsubDemo = subscribeDemoStore(loadDemo);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        unsubDemo();
      };
    }

    setMessages([]);
    setLoadError(null);
    setHasMore(false);
    oldestTimestampRef.current = null;
    void fetchRoomLatest(zoneId, effectiveSubBlock, 'initial');
  }, [zoneId, isMultiBlock, effectiveSubBlock, fetchRoomLatest, recomputeConnectionStatus]);

  // Effect 2: Zone-level DB Realtime subscription + room counts sync (stays connected across
  // Major Zone <-> Sub-block switches within the same zoneId; filters callbacks to active room!)
  useEffect(() => {
    if (!zoneId || !isSupabaseConfigured || !supabase) return;

    let isMounted = true;
    let hadDbDisconnect = false;
    let countsTimer: number | null = null;

    dbDisconnectedRef.current = false;
    recomputeConnectionStatus();
    setRoomCounts(createEmptyRoomCounts());
    void fetchZoneRoomCounts(zoneId);

    const scheduleCountsRefresh = () => {
      if (!isMounted || countsTimer !== null) return;
      countsTimer = window.setTimeout(() => {
        countsTimer = null;
        if (isMounted) {
          void fetchZoneRoomCounts(zoneId);
        }
      }, ROOM_COUNTS_DEBOUNCE_MS);
    };

    const dbChannel = supabase
      .channel(`room-messages-${zoneId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `zone_id=eq.${zoneId}`,
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          if (!incoming) return;
          scheduleCountsRefresh();
          if (incoming.is_hidden) return;
          if (
            !matchesRoom(
              incoming,
              activeZoneRef.current,
              activeIsMultiBlockRef.current,
              activeSubBlockRef.current
            )
          ) {
            return;
          }
          setMessages((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            const next = [...prev, incoming];
            if (!oldestTimestampRef.current) {
              oldestTimestampRef.current = incoming.created_at;
            }
            return next;
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `zone_id=eq.${zoneId}`,
        },
        (payload) => {
          const updated = payload.new as ChatMessage;
          if (!updated) return;
          scheduleCountsRefresh();
          const belongsHere =
            !updated.is_hidden &&
            matchesRoom(
              updated,
              activeZoneRef.current,
              activeIsMultiBlockRef.current,
              activeSubBlockRef.current
            );
          setMessages((prev) => {
            if (!belongsHere) {
              const filtered = prev.filter((m) => m.id !== updated.id);
              oldestTimestampRef.current = filtered[0]?.created_at ?? null;
              return filtered;
            }
            return prev.map((m) => (m.id === updated.id ? updated : m));
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'messages',
          filter: `zone_id=eq.${zoneId}`,
        },
        (payload) => {
          const deletedId = (payload.old as Partial<ChatMessage> | null)?.id;
          scheduleCountsRefresh();
          if (!deletedId) return;
          setMessages((prev) => {
            const filtered = prev.filter((m) => m.id !== deletedId);
            oldestTimestampRef.current = filtered[0]?.created_at ?? null;
            return filtered;
          });
        }
      )
      .subscribe((status) => {
        if (!isMounted) return;
        if (status === 'SUBSCRIBED') {
          dbDisconnectedRef.current = false;
          recomputeConnectionStatus();
          if (hadDbDisconnect) {
            hadDbDisconnect = false;
            void fetchRoomLatest(zoneId, activeSubBlockRef.current, 'catchup');
            void fetchZoneRoomCounts(zoneId);
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          hadDbDisconnect = true;
          dbDisconnectedRef.current = true;
          recomputeConnectionStatus();
        }
      });

    const handleOnline = () => {
      isOnlineRef.current = true;
      recomputeConnectionStatus();
      void fetchRoomLatest(zoneId, activeSubBlockRef.current, 'catchup');
      void fetchZoneRoomCounts(zoneId);
    };

    const handleOffline = () => {
      isOnlineRef.current = false;
      recomputeConnectionStatus();
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden && isOnlineRef.current) {
        void fetchRoomLatest(zoneId, activeSubBlockRef.current, 'catchup');
        void fetchZoneRoomCounts(zoneId);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      dbDisconnectedRef.current = false;
      if (countsTimer !== null) window.clearTimeout(countsTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      void supabase!.removeChannel(dbChannel);
    };
  }, [zoneId, fetchRoomLatest, fetchZoneRoomCounts, recomputeConnectionStatus]);

  // Effect 3: Per-room Realtime Presence (separate Major Zone vs Sub-block online counts;
  // depends on zoneId, effectiveRoomKey, and clientId — never nickname)
  useEffect(() => {
    if (!zoneId || !isSupabaseConfigured || !supabase) return;

    let isMounted = true;
    let syncTimer: number | null = null;
    let hasSyncedOnce = false;

    setRoomOnlineCount(1);

    const presenceChannel = supabase.channel(`room-presence-${zoneId}-${effectiveRoomKey}`, {
      config: {
        presence: {
          key: identity.clientId,
        },
      },
    });
    presenceChannelRef.current = presenceChannel;
    presenceSubscribedRef.current = false;

    const applyCount = () => {
      if (!isMounted) return;
      const state = presenceChannel.presenceState();
      const count = Object.keys(state).length;
      setRoomOnlineCount(Math.max(1, count));
    };

    const handleSync = () => {
      if (!hasSyncedOnce) {
        hasSyncedOnce = true;
        applyCount();
        return;
      }
      if (syncTimer !== null) return;
      syncTimer = window.setTimeout(() => {
        syncTimer = null;
        applyCount();
      }, ROOM_PRESENCE_DEBOUNCE_MS);
    };

    presenceChannel
      .on('presence', { event: 'sync' }, handleSync)
      .subscribe(async (status) => {
        if (!isMounted) return;
        if (status === 'SUBSCRIBED') {
          presenceSubscribedRef.current = true;
          presenceDisconnectedRef.current = false;
          recomputeConnectionStatus();
          try {
            await presenceChannel.track({
              nickname: identityRef.current.nickname,
              joined_at: new Date().toISOString(),
            });
          } catch {
            // Ignore transient presence track error
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          presenceSubscribedRef.current = false;
          presenceDisconnectedRef.current = true;
          recomputeConnectionStatus();
        }
      });

    return () => {
      isMounted = false;
      presenceSubscribedRef.current = false;
      presenceChannelRef.current = null;
      presenceDisconnectedRef.current = false;
      if (syncTimer !== null) window.clearTimeout(syncTimer);
      void supabase!.removeChannel(presenceChannel);
    };
  }, [zoneId, effectiveRoomKey, identity.clientId, recomputeConnectionStatus]);

  // Effect 4: Re-track presence payload when nickname changes without re-subscribing channels
  useEffect(() => {
    if (!zoneId || !isSupabaseConfigured || !supabase) return;
    const channel = presenceChannelRef.current;
    if (!channel || !presenceSubscribedRef.current) return;

    channel
      .track({
        nickname: identity.nickname,
        joined_at: new Date().toISOString(),
      })
      .catch(() => {
        // Ignore transient track failure
      });
  }, [zoneId, effectiveRoomKey, identity.nickname]);

  const retryLoad = useCallback(() => {
    const currentZone = activeZoneRef.current;
    if (!currentZone) return;
    if (!isSupabaseConfigured || !supabase) {
      const roomMsgs = getDemoMessages()
        .filter(
          (m) =>
            !m.is_hidden &&
            matchesRoom(
              m,
              currentZone,
              activeIsMultiBlockRef.current,
              activeSubBlockRef.current
            )
        )
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
      setMessages(roomMsgs);
      setRoomCounts(getDemoZoneRoomCounts(currentZone));
      setLoadError(null);
      return;
    }
    void fetchRoomLatest(currentZone, activeSubBlockRef.current, 'initial');
    void fetchZoneRoomCounts(currentZone);
  }, [fetchRoomLatest, fetchZoneRoomCounts]);

  const loadOlderMessages = useCallback(async () => {
    const targetZone = activeZoneRef.current;
    const targetIsMultiBlock = activeIsMultiBlockRef.current;
    const targetSubBlock = activeSubBlockRef.current;
    const targetRoomKey = activeRoomKeyRef.current;
    const beforeTimestamp = oldestTimestampRef.current;

    if (!targetZone || !hasMore || loadingMore || !beforeTimestamp) return;
    if (!isSupabaseConfigured || !supabase) return;

    const reqId = ++olderRequestIdRef.current;
    setLoadingMore(true);

    try {
      let query = supabase
        .from('messages')
        .select('*')
        .eq('zone_id', targetZone)
        .eq('is_hidden', false)
        .lt('created_at', beforeTimestamp);

      if (targetIsMultiBlock) {
        query =
          targetSubBlock === null
            ? query.is('sub_block', null)
            : query.eq('sub_block', targetSubBlock);
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE);

      if (
        activeZoneRef.current !== targetZone ||
        activeRoomKeyRef.current !== targetRoomKey ||
        olderRequestIdRef.current !== reqId
      ) {
        return;
      }

      if (error) {
        return;
      }

      const rows = (data as ChatMessage[]) ?? [];
      const olderChronological = [...rows].reverse();

      if (olderChronological.length > 0) {
        oldestTimestampRef.current = olderChronological[0].created_at;
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const uniqueOlder = olderChronological.filter((m) => !existingIds.has(m.id));
          return [...uniqueOlder, ...prev];
        });
      }
      setHasMore(rows.length === PAGE_SIZE);
    } catch {
      // Preserve current messages on transient pagination failure
    } finally {
      if (
        activeZoneRef.current === targetZone &&
        activeRoomKeyRef.current === targetRoomKey &&
        olderRequestIdRef.current === reqId
      ) {
        setLoadingMore(false);
      }
    }
  }, [hasMore, loadingMore]);

  const sendMessage = useCallback(
    async (
      content: string,
      subBlockOverride?: string | null,
      replyTo?: ReplyTarget | null
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!zoneId) return { ok: false, error: 'กรุณาเลือกโซนก่อนส่งข้อความ' };

      const contentCheck = validateChatMessage(content);
      if (!contentCheck.valid) {
        return { ok: false, error: contentCheck.error || 'ไม่สามารถส่งข้อความได้' };
      }

      const nicknameCheck = validateNickname(identity.nickname);
      if (!nicknameCheck.valid) {
        return { ok: false, error: nicknameCheck.error || 'กรุณาตรวจสอบชื่อเล่นก่อนส่งข้อความ' };
      }

      const zoneConfig = ZONE_MAP[zoneId];
      const targetSubBlock =
        subBlockOverride !== undefined
          ? isMultiBlock
            ? subBlockOverride && zoneConfig.blocks.includes(subBlockOverride)
              ? subBlockOverride
              : null
            : zoneConfig.blocks[0]
          : isMultiBlock
          ? effectiveSubBlock
          : zoneConfig.blocks[0];

      setSending(true);
      try {
        if (!isSupabaseConfigured || !supabase) {
          addDemoMessage({
            zone_id: zoneId,
            sub_block: targetSubBlock,
            client_id: identity.clientId,
            nickname: nicknameCheck.cleaned,
            avatar_color: identity.avatarColor,
            content: contentCheck.cleaned,
            reply_to_id: replyTo?.id ?? null,
            reply_to_nickname: replyTo?.nickname ?? null,
            reply_to_preview: replyTo?.preview ?? null,
          });
          setLastSendTimestamp();
          return { ok: true };
        }

        const { data, error } = await supabase.rpc('send_chat_message', {
          p_zone_id: zoneId,
          p_sub_block: targetSubBlock,
          p_client_id: identity.clientId,
          p_nickname: nicknameCheck.cleaned,
          p_avatar_color: identity.avatarColor,
          p_content: contentCheck.cleaned,
          p_reply_to_id: replyTo?.id ?? null,
          p_author_secret: identity.authorSecret,
        });

        if (error) {
          return { ok: false, error: mapDatabaseError(error, 'send') };
        }

        if (data) {
          const inserted = data as ChatMessage;
          if (
            matchesRoom(
              inserted,
              activeZoneRef.current,
              activeIsMultiBlockRef.current,
              activeSubBlockRef.current
            )
          ) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === inserted.id)) return prev;
              const next = [...prev, inserted];
              if (!oldestTimestampRef.current) {
                oldestTimestampRef.current = inserted.created_at;
              }
              return next;
            });
          }
          void fetchZoneRoomCounts(zoneId);
        }

        setLastSendTimestamp();
        return { ok: true };
      } catch (err) {
        const message =
          err instanceof Error && err.message && !isSupabaseConfigured
            ? err.message
            : mapDatabaseError(undefined, 'send');
        return { ok: false, error: message };
      } finally {
        setSending(false);
      }
    },
    [zoneId, isMultiBlock, effectiveSubBlock, identity, fetchZoneRoomCounts]
  );

  const sendBuddyCard = useCallback(
    async (
      payload: BuddyCardInput
    ): Promise<{ ok: boolean; error?: string; postedSubBlock?: string | null }> => {
      if (!zoneId) return { ok: false, error: 'กรุณาเลือกโซนก่อนแปะการ์ด' };

      const handleCheck = validateContactHandle(payload.contactHandle);
      if (!handleCheck.valid) {
        return { ok: false, error: handleCheck.error || 'รูปแบบ Username / ID ไม่ถูกต้อง' };
      }

      const noteCheck = validateBuddyCardNote(payload.note);
      if (!noteCheck.valid) {
        return { ok: false, error: noteCheck.error || 'ไม่สามารถส่งข้อความได้' };
      }

      const nicknameCheck = validateNickname(identity.nickname);
      if (!nicknameCheck.valid) {
        return { ok: false, error: nicknameCheck.error || 'กรุณาตรวจสอบชื่อเล่นก่อนส่ง' };
      }

      const zoneConfig = ZONE_MAP[zoneId];
      const targetSubBlock = isMultiBlock
        ? payload.subBlock && zoneConfig.blocks.includes(payload.subBlock)
          ? payload.subBlock
          : null
        : zoneConfig.blocks[0];

      setSending(true);
      try {
        if (!isSupabaseConfigured || !supabase) {
          addDemoMessage({
            zone_id: zoneId,
            sub_block: targetSubBlock,
            client_id: identity.clientId,
            nickname: nicknameCheck.cleaned,
            avatar_color: identity.avatarColor,
            content: noteCheck.cleaned,
            message_type: 'buddy_card',
            contact_platform: payload.contactPlatform,
            contact_handle: handleCheck.cleaned,
          });
          setLastSendTimestamp();
          return { ok: true, postedSubBlock: targetSubBlock };
        }

        const { data, error } = await supabase.rpc('send_chat_message', {
          p_zone_id: zoneId,
          p_sub_block: targetSubBlock,
          p_client_id: identity.clientId,
          p_nickname: nicknameCheck.cleaned,
          p_avatar_color: identity.avatarColor,
          p_content: noteCheck.cleaned,
          p_reply_to_id: null,
          p_author_secret: identity.authorSecret,
          p_message_type: 'buddy_card',
          p_contact_platform: payload.contactPlatform,
          p_contact_handle: handleCheck.cleaned,
        });

        if (error) {
          return { ok: false, error: mapDatabaseError(error, 'send') };
        }

        if (data) {
          const inserted = data as ChatMessage;
          if (
            matchesRoom(
              inserted,
              activeZoneRef.current,
              activeIsMultiBlockRef.current,
              activeSubBlockRef.current
            )
          ) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === inserted.id)) return prev;
              const next = [...prev, inserted];
              if (!oldestTimestampRef.current) {
                oldestTimestampRef.current = inserted.created_at;
              }
              return next;
            });
          }
          void fetchZoneRoomCounts(zoneId);
        }

        setLastSendTimestamp();
        return { ok: true, postedSubBlock: targetSubBlock };
      } catch (err) {
        const message =
          err instanceof Error && err.message && !isSupabaseConfigured
            ? err.message
            : mapDatabaseError(undefined, 'send');
        return { ok: false, error: message };
      } finally {
        setSending(false);
      }
    },
    [zoneId, isMultiBlock, identity, fetchZoneRoomCounts]
  );

  const reportMessage = useCallback(
    async (messageId: string, reason: string): Promise<{ ok: boolean; error?: string }> => {
      const target = messagesRef.current.find((m) => m.id === messageId);
      if (target && target.client_id === identity.clientId) {
        return { ok: false, error: 'ไม่สามารถรายงานข้อความของตัวเองได้' };
      }

      try {
        if (!isSupabaseConfigured || !supabase) {
          const res = reportDemoMessage(messageId, identity.clientId, reason);
          if (!res.ok) {
            return {
              ok: false,
              error:
                res.error ||
                (res.duplicate ? 'คุณได้รายงานข้อความนี้ไปแล้ว' : 'ไม่สามารถส่งรายงานได้'),
            };
          }
          return { ok: true };
        }

        const { error } = await supabase.from('message_reports').insert({
          message_id: messageId,
          reporter_client_id: identity.clientId,
          reason: reason.trim().slice(0, 120) || 'ไม่เหมาะสม',
        });

        if (error) {
          return { ok: false, error: mapDatabaseError(error, 'report') };
        }

        return { ok: true };
      } catch {
        return { ok: false, error: mapDatabaseError(undefined, 'report') };
      }
    },
    [identity.clientId]
  );

  const editMessage = useCallback(
    async (messageId: string, newContent: string): Promise<{ ok: boolean; error?: string }> => {
      const contentCheck = validateChatMessage(newContent);
      if (!contentCheck.valid) {
        return { ok: false, error: contentCheck.error || 'ไม่สามารถแก้ไขข้อความได้' };
      }

      try {
        if (!isSupabaseConfigured || !supabase) {
          const res = editDemoMessage(messageId, identity.clientId, contentCheck.cleaned);
          return res.ok ? { ok: true } : { ok: false, error: res.error };
        }

        const { data, error } = await supabase.rpc('edit_own_message', {
          p_message_id: messageId,
          p_client_id: identity.clientId,
          p_author_secret: identity.authorSecret,
          p_new_content: contentCheck.cleaned,
        });

        if (error) {
          return { ok: false, error: mapDatabaseError(error, 'send') };
        }

        if (data) {
          const updated = data as ChatMessage;
          const nextPreview = updated.content.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 80);
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === updated.id) return updated;
              if (m.reply_to_id === updated.id) return { ...m, reply_to_preview: nextPreview };
              return m;
            })
          );
        }

        return { ok: true };
      } catch {
        return { ok: false, error: 'แก้ไขข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' };
      }
    },
    [identity.clientId, identity.authorSecret]
  );

  const deleteMessage = useCallback(
    async (messageId: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        if (!isSupabaseConfigured || !supabase) {
          const res = deleteDemoMessage(messageId, identity.clientId);
          return res.ok ? { ok: true } : { ok: false, error: res.error };
        }

        const { error } = await supabase.rpc('delete_own_message', {
          p_message_id: messageId,
          p_client_id: identity.clientId,
          p_author_secret: identity.authorSecret,
        });

        if (error) {
          return { ok: false, error: mapDatabaseError(error, 'send') };
        }

        setMessages((prev) =>
          prev
            .filter((m) => m.id !== messageId)
            .map((m) =>
              m.reply_to_id === messageId
                ? { ...m, reply_to_preview: 'ข้อความนี้ถูกลบแล้ว' }
                : m
            )
        );
        if (zoneId) {
          void fetchZoneRoomCounts(zoneId);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'ลบข้อความไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' };
      }
    },
    [identity.clientId, identity.authorSecret, zoneId, fetchZoneRoomCounts]
  );

  return {
    messages,
    loading,
    loadingMore,
    loadError,
    hasMore,
    sending,
    roomOnlineCount,
    roomCounts,
    connectionStatus,
    loadOlderMessages,
    retryLoad,
    sendMessage,
    sendBuddyCard,
    editMessage,
    deleteMessage,
    reportMessage,
  };
}
