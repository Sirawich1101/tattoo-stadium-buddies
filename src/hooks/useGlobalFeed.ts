import { useCallback, useEffect, useRef, useState } from 'react';
import { getDemoMessages, subscribeDemoStore } from '../lib/demoStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { ChatMessage, MajorZoneId } from '../types';

export type GlobalFeedTab = 'all' | 'buddy_cards';

const GLOBAL_FEED_PAGE_SIZE = 40;

interface UseGlobalFeedOptions {
  tab: GlobalFeedTab;
  zoneFilter: MajorZoneId | 'ALL';
  enabled?: boolean;
}

function matchesGlobalFilter(
  msg: ChatMessage,
  tab: GlobalFeedTab,
  zoneFilter: MajorZoneId | 'ALL'
): boolean {
  if (msg.is_hidden) return false;
  if (tab === 'buddy_cards' && msg.message_type !== 'buddy_card') return false;
  if (zoneFilter !== 'ALL' && msg.zone_id !== zoneFilter) return false;
  return true;
}

export function useGlobalFeed({ tab, zoneFilter, enabled = true }: UseGlobalFeedOptions) {
  const [items, setItems] = useState<ChatMessage[]>([]);
  const [buddyCardTotal, setBuddyCardTotal] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const tabRef = useRef<GlobalFeedTab>(tab);
  tabRef.current = tab;
  const zoneFilterRef = useRef<MajorZoneId | 'ALL'>(zoneFilter);
  zoneFilterRef.current = zoneFilter;

  const oldestCreatedAtRef = useRef<string | null>(null);
  const requestIdRef = useRef(0);
  const moreRequestIdRef = useRef(0);

  const fetchBuddyCardCount = useCallback(async (targetZone: MajorZoneId | 'ALL') => {
    if (!isSupabaseConfigured || !supabase) {
      const count = getDemoMessages().filter(
        (m) =>
          !m.is_hidden &&
          m.message_type === 'buddy_card' &&
          (targetZone === 'ALL' || m.zone_id === targetZone)
      ).length;
      setBuddyCardTotal(count);
      return;
    }

    try {
      let query = supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('is_hidden', false)
        .eq('message_type', 'buddy_card');

      if (targetZone !== 'ALL') {
        query = query.eq('zone_id', targetZone);
      }

      const { count, error } = await query;
      if (!error && typeof count === 'number') {
        setBuddyCardTotal(count);
      }
    } catch {
      // Retain last known count on transient network hiccup
    }
  }, []);

  const fetchInitial = useCallback(async () => {
    if (!enabled) return;

    const targetTab = tabRef.current;
    const targetZone = zoneFilterRef.current;
    const reqId = ++requestIdRef.current;
    moreRequestIdRef.current += 1;
    setLoadingMore(false);

    if (!isSupabaseConfigured || !supabase) {
      const filtered = getDemoMessages()
        .filter((m) => matchesGlobalFilter(m, targetTab, targetZone))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const slice = filtered.slice(0, GLOBAL_FEED_PAGE_SIZE);
      setItems(slice);
      setHasMore(filtered.length > GLOBAL_FEED_PAGE_SIZE);
      oldestCreatedAtRef.current = slice[slice.length - 1]?.created_at ?? null;
      setLoadError(null);
      setLoading(false);
      void fetchBuddyCardCount(targetZone);
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      let query = supabase
        .from('messages')
        .select('*')
        .eq('is_hidden', false);

      if (targetTab === 'buddy_cards') {
        query = query.eq('message_type', 'buddy_card');
      }
      if (targetZone !== 'ALL') {
        query = query.eq('zone_id', targetZone);
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(GLOBAL_FEED_PAGE_SIZE);

      if (requestIdRef.current !== reqId) return;

      if (error) {
        setLoadError('โหลดฟีดล่าสุดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
        return;
      }

      const rows = (data as ChatMessage[]) ?? [];
      setItems(rows);
      setHasMore(rows.length === GLOBAL_FEED_PAGE_SIZE);
      oldestCreatedAtRef.current = rows[rows.length - 1]?.created_at ?? null;
      setLoadError(null);
      void fetchBuddyCardCount(targetZone);
    } catch {
      if (requestIdRef.current !== reqId) return;
      setLoadError('เกิดข้อผิดพลาดระหว่างโหลดฟีด กรุณาลองใหม่อีกครั้ง');
    } finally {
      if (requestIdRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [enabled, fetchBuddyCardCount]);

  useEffect(() => {
    if (!enabled) return;
    void fetchInitial();

    if (!isSupabaseConfigured || !supabase) {
      return subscribeDemoStore(() => {
        void fetchInitial();
      });
    }
  }, [enabled, tab, zoneFilter, fetchInitial]);

  // Realtime subscription across all 11 zones for live homepage feed updates
  useEffect(() => {
    if (!enabled || !isSupabaseConfigured || !supabase) return;

    const channel = supabase
      .channel('global-homepage-feed')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const incoming = payload.new as ChatMessage;
          if (!incoming || incoming.is_hidden) return;

          if (
            incoming.message_type === 'buddy_card' &&
            (zoneFilterRef.current === 'ALL' || incoming.zone_id === zoneFilterRef.current)
          ) {
            setBuddyCardTotal((c) => c + 1);
          }

          if (!matchesGlobalFilter(incoming, tabRef.current, zoneFilterRef.current)) {
            return;
          }

          setItems((prev) => {
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [incoming, ...prev];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const updated = payload.new as ChatMessage;
          if (!updated) return;

          const visibleHere = matchesGlobalFilter(
            updated,
            tabRef.current,
            zoneFilterRef.current
          );
          setItems((prev) => {
            if (!visibleHere) {
              return prev.filter((m) => m.id !== updated.id);
            }
            return prev.map((m) => (m.id === updated.id ? updated : m));
          });
          void fetchBuddyCardCount(zoneFilterRef.current);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const deletedId = (payload.old as Partial<ChatMessage> | null)?.id;
          if (!deletedId) return;
          setItems((prev) => prev.filter((m) => m.id !== deletedId));
          void fetchBuddyCardCount(zoneFilterRef.current);
        }
      )
      .subscribe();

    return () => {
      void supabase!.removeChannel(channel);
    };
  }, [enabled, fetchBuddyCardCount]);

  const loadMore = useCallback(async () => {
    if (!enabled || loadingMore || !hasMore) return;
    const beforeCursor = oldestCreatedAtRef.current;
    if (!beforeCursor) return;

    const targetTab = tabRef.current;
    const targetZone = zoneFilterRef.current;

    if (!isSupabaseConfigured || !supabase) {
      const older = getDemoMessages()
        .filter(
          (m) =>
            matchesGlobalFilter(m, targetTab, targetZone) && m.created_at < beforeCursor
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const slice = older.slice(0, GLOBAL_FEED_PAGE_SIZE);
      if (slice.length > 0) {
        oldestCreatedAtRef.current = slice[slice.length - 1].created_at;
        setItems((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...slice.filter((m) => !seen.has(m.id))];
        });
      }
      setHasMore(older.length > GLOBAL_FEED_PAGE_SIZE);
      return;
    }

    const reqId = ++moreRequestIdRef.current;
    setLoadingMore(true);

    try {
      let query = supabase
        .from('messages')
        .select('*')
        .eq('is_hidden', false)
        .lt('created_at', beforeCursor);

      if (targetTab === 'buddy_cards') {
        query = query.eq('message_type', 'buddy_card');
      }
      if (targetZone !== 'ALL') {
        query = query.eq('zone_id', targetZone);
      }

      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(GLOBAL_FEED_PAGE_SIZE);

      if (moreRequestIdRef.current !== reqId) return;
      if (error) return;

      const rows = (data as ChatMessage[]) ?? [];
      if (rows.length > 0) {
        oldestCreatedAtRef.current = rows[rows.length - 1].created_at;
        setItems((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          return [...prev, ...rows.filter((m) => !seen.has(m.id))];
        });
      }
      setHasMore(rows.length === GLOBAL_FEED_PAGE_SIZE);
    } catch {
      // Keep current list intact on transient failure
    } finally {
      if (moreRequestIdRef.current === reqId) {
        setLoadingMore(false);
      }
    }
  }, [enabled, loadingMore, hasMore]);

  return {
    items,
    buddyCardTotal,
    loading,
    loadingMore,
    loadError,
    hasMore,
    loadMore,
    retry: fetchInitial,
  };
}
