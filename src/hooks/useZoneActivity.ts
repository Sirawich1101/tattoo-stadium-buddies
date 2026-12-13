import { useEffect, useRef, useState } from 'react';
import { RealtimeChannel } from '@supabase/supabase-js';
import { ALL_ZONE_IDS, isValidZoneId } from '../data/stadiumData';
import { getDemoActivityMap, subscribeDemoStore } from '../lib/demoStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { ConnectionStatus, MajorZoneId, ZoneActivityMap } from '../types';

const COUNTS_THROTTLE_MS = 2500;
const PRESENCE_SYNC_DEBOUNCE_MS = 450;
const FALLBACK_POLL_BASE_MS = 38_000;
const FALLBACK_POLL_JITTER_MS = 6_000;

type ChannelHealth = 'idle' | 'subscribed' | 'reconnecting';

function createEmptyActivityMap(): ZoneActivityMap {
  return ALL_ZONE_IDS.reduce((acc, zoneId) => {
    acc[zoneId] = { onlineCount: 0, messageCount: 0 };
    return acc;
  }, {} as ZoneActivityMap);
}

function getBrowserOnlineState(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

export function useZoneActivity(
  activeZoneId: MajorZoneId | null,
  clientId: string,
  activeBlockId: string | null = null,
  trackPresence = true
): {
  activityMap: ZoneActivityMap;
  totalOnline: number;
  livePresenceCount: number;
  connectionStatus: ConnectionStatus;
} {
  const [activityMap, setActivityMap] = useState<ZoneActivityMap>(() =>
    isSupabaseConfigured ? createEmptyActivityMap() : getDemoActivityMap(activeZoneId)
  );
  const [totalOnline, setTotalOnline] = useState<number>(1);
  const [livePresenceCount, setLivePresenceCount] = useState<number>(0);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(() =>
    getBrowserOnlineState() ? 'connected' : 'offline'
  );

  const activeZoneRef = useRef<MajorZoneId | null>(activeZoneId);
  activeZoneRef.current = activeZoneId;

  const activeBlockRef = useRef<string | null>(activeBlockId);
  activeBlockRef.current = activeBlockId;

  const presenceChannelRef = useRef<RealtimeChannel | null>(null);
  const presenceSubscribedRef = useRef(false);

  const isOnlineRef = useRef<boolean>(getBrowserOnlineState());
  const countsHealthRef = useRef<ChannelHealth>('idle');
  const presenceHealthRef = useRef<ChannelHealth>('idle');

  const recomputeConnectionStatus = () => {
    if (!isOnlineRef.current) {
      setConnectionStatus('offline');
      return;
    }
    if (countsHealthRef.current === 'reconnecting' || presenceHealthRef.current === 'reconnecting') {
      setConnectionStatus('reconnecting');
      return;
    }
    setConnectionStatus('connected');
  };

  // Track browser online/offline state across both demo and Supabase modes
  useEffect(() => {
    const handleOnline = () => {
      isOnlineRef.current = true;
      recomputeConnectionStatus();
    };
    const handleOffline = () => {
      isOnlineRef.current = false;
      recomputeConnectionStatus();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Demo mode reactive subscription
  useEffect(() => {
    if (isSupabaseConfigured) return;

    const refresh = () => {
      setActivityMap(getDemoActivityMap(activeZoneId));
      setTotalOnline(1);
    };
    refresh();
    return subscribeDemoStore(refresh);
  }, [activeZoneId]);

  // 1. Scalable zone message counts via RPC + throttled Realtime refreshes + visibility-aware fallback poll
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    let isMounted = true;
    let inFlight = false;
    let pendingRefresh = false;
    let lastFetchAt = 0;
    let throttleTimer: number | null = null;
    let pollTimer: number | null = null;
    let hadCountsDisconnect = false;

    const applyCounts = (counts: Record<string, number>) => {
      if (!isMounted) return;
      setActivityMap((prev) => {
        const next = { ...prev };
        for (const z of ALL_ZONE_IDS) {
          next[z] = {
            onlineCount: prev[z]?.onlineCount ?? 0,
            messageCount: counts[z] ?? 0,
          };
        }
        return next;
      });
    };

    const fetchCounts = async () => {
      if (!isMounted || !isOnlineRef.current) return;
      if (inFlight) {
        pendingRefresh = true;
        return;
      }

      inFlight = true;
      lastFetchAt = Date.now();
      try {
        const { data, error } = await supabase!.rpc('get_zone_message_counts');

        if (!isMounted) return;

        if (!error && Array.isArray(data)) {
          const counts: Record<string, number> = {};
          for (const row of data as Array<{ zone_id: string; message_count: number | string }>) {
            if (row?.zone_id) {
              counts[row.zone_id] = Number(row.message_count) || 0;
            }
          }
          applyCounts(counts);
          return;
        }

        // Graceful fallback if the RPC is not yet deployed on an older schema
        const fallback = await supabase!
          .from('messages')
          .select('zone_id')
          .eq('is_hidden', false);

        if (!isMounted || fallback.error || !fallback.data) return;

        const fallbackCounts: Record<string, number> = {};
        for (const row of fallback.data as Array<{ zone_id: string }>) {
          fallbackCounts[row.zone_id] = (fallbackCounts[row.zone_id] ?? 0) + 1;
        }
        applyCounts(fallbackCounts);
      } catch {
        // Keep last known counts on transient network errors
      } finally {
        inFlight = false;
        if (pendingRefresh && isMounted) {
          pendingRefresh = false;
          scheduleThrottledRefresh();
        }
      }
    };

    const scheduleThrottledRefresh = () => {
      if (!isMounted) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      if (throttleTimer !== null) return;

      const elapsed = Date.now() - lastFetchAt;
      const delay = elapsed >= COUNTS_THROTTLE_MS ? 250 : COUNTS_THROTTLE_MS - elapsed;
      throttleTimer = window.setTimeout(() => {
        throttleTimer = null;
        void fetchCounts();
      }, delay);
    };

    const scheduleNextPoll = () => {
      if (!isMounted) return;
      const jitter = Math.floor(Math.random() * FALLBACK_POLL_JITTER_MS);
      pollTimer = window.setTimeout(() => {
        pollTimer = null;
        if (typeof document === 'undefined' || !document.hidden) {
          void fetchCounts();
        }
        scheduleNextPoll();
      }, FALLBACK_POLL_BASE_MS + jitter);
    };

    void fetchCounts();
    scheduleNextPoll();

    const countsChannel = supabase
      .channel('stadium-message-counts')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        () => {
          scheduleThrottledRefresh();
        }
      )
      .subscribe((status) => {
        if (!isMounted) return;
        if (status === 'SUBSCRIBED') {
          countsHealthRef.current = 'subscribed';
          recomputeConnectionStatus();
          if (hadCountsDisconnect) {
            hadCountsDisconnect = false;
            void fetchCounts();
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          hadCountsDisconnect = true;
          countsHealthRef.current = 'reconnecting';
          recomputeConnectionStatus();
        }
      });

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void fetchCounts();
      }
    };

    const handleOnlineReconnect = () => {
      void fetchCounts();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnlineReconnect);

    return () => {
      isMounted = false;
      if (throttleTimer !== null) window.clearTimeout(throttleTimer);
      if (pollTimer !== null) window.clearTimeout(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnlineReconnect);
      countsHealthRef.current = 'idle';
      void supabase!.removeChannel(countsChannel);
    };
  }, []);

  // 2. Global presence channel subscribed ONCE per clientId (no teardown on zone/block switches)
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    let isMounted = true;
    let syncTimer: number | null = null;
    let hasSyncedOnce = false;

    const presenceChannel = supabase.channel('stadium-presence-global', {
      config: {
        presence: {
          key: clientId,
        },
      },
    });
    presenceChannelRef.current = presenceChannel;
    presenceSubscribedRef.current = false;

    const applyPresenceSync = () => {
      if (!isMounted) return;
      const state = presenceChannel.presenceState<{
        zone_id?: string | null;
        sub_block?: string | null;
      }>();
      const onlinePerZone: Record<string, number> = {};
      const uniqueKeys = Object.keys(state);

      for (const key of uniqueKeys) {
        const entries = state[key];
        const latest = entries[entries.length - 1];
        const z = latest?.zone_id;
        if (isValidZoneId(z)) {
          onlinePerZone[z] = (onlinePerZone[z] ?? 0) + 1;
        }
      }

      setLivePresenceCount(uniqueKeys.length);
      setTotalOnline(Math.max(1, uniqueKeys.length));
      setActivityMap((prev) => {
        const next = { ...prev };
        for (const z of ALL_ZONE_IDS) {
          next[z] = {
            onlineCount: onlinePerZone[z] ?? 0,
            messageCount: prev[z]?.messageCount ?? 0,
          };
        }
        return next;
      });
    };

    const handlePresenceSync = () => {
      if (!hasSyncedOnce) {
        hasSyncedOnce = true;
        applyPresenceSync();
        return;
      }
      if (syncTimer !== null) return;
      syncTimer = window.setTimeout(() => {
        syncTimer = null;
        applyPresenceSync();
      }, PRESENCE_SYNC_DEBOUNCE_MS);
    };

    presenceChannel
      .on('presence', { event: 'sync' }, handlePresenceSync)
      .subscribe(async (status) => {
        if (!isMounted) return;
        if (status === 'SUBSCRIBED') {
          presenceSubscribedRef.current = true;
          presenceHealthRef.current = 'subscribed';
          recomputeConnectionStatus();
          if (trackPresence) {
            try {
              await presenceChannel.track({
                zone_id: activeZoneRef.current,
                sub_block: activeBlockRef.current,
                online_at: new Date().toISOString(),
              });
            } catch {
              // Ignore transient presence track error
            }
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          presenceSubscribedRef.current = false;
          presenceHealthRef.current = 'reconnecting';
          recomputeConnectionStatus();
        }
      });

    return () => {
      isMounted = false;
      presenceSubscribedRef.current = false;
      presenceChannelRef.current = null;
      presenceHealthRef.current = 'idle';
      if (syncTimer !== null) window.clearTimeout(syncTimer);
      void supabase!.removeChannel(presenceChannel);
    };
  }, [clientId, trackPresence]);

  // 3. Re-track active zone & sub-block on existing global presence channel without re-subscribing
  useEffect(() => {
    if (!trackPresence || !isSupabaseConfigured || !supabase) return;
    const channel = presenceChannelRef.current;
    if (!channel || !presenceSubscribedRef.current) return;

    channel
      .track({
        zone_id: activeZoneId,
        sub_block: activeBlockId,
        online_at: new Date().toISOString(),
      })
      .catch(() => {
        // Ignore transient track failures during reconnect
      });
  }, [activeZoneId, activeBlockId, trackPresence]);

  return { activityMap, totalOnline, livePresenceCount, connectionStatus };
}
