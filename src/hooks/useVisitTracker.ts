import { useEffect, useRef } from 'react';
import { recordDemoVisit } from '../lib/demoStore';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { MajorZoneId } from '../types';

const SESSION_RECORDED_KEY = 'tattoo_stadium_visit_session_v1';

function hasRecordedSession(): boolean {
  try {
    return sessionStorage.getItem(SESSION_RECORDED_KEY) === '1';
  } catch {
    return false;
  }
}

function markSessionRecorded(): void {
  try {
    sessionStorage.setItem(SESSION_RECORDED_KEY, '1');
  } catch {
    // ignore storage restrictions
  }
}

/**
 * Privacy-first anonymous visit tracker (uses local UUID only, zero PII/IP/cookies).
 * Records a visit once per browser session and updates last_zone_id when entering a zone.
 */
export function useVisitTracker(
  clientId: string,
  activeZoneId: MajorZoneId | null,
  enabled: boolean
): void {
  const initialRecordedRef = useRef(false);
  const lastReportedZoneRef = useRef<MajorZoneId | null>(null);

  useEffect(() => {
    if (!enabled || !clientId) return;

    const sendPing = (zone: MajorZoneId | null, isNewSession: boolean) => {
      if (!isSupabaseConfigured || !supabase) {
        recordDemoVisit(clientId, zone, isNewSession);
        if (isNewSession) markSessionRecorded();
        return;
      }

      void supabase
        .rpc('record_site_visit', {
          p_client_id: clientId,
          p_zone_id: zone,
          p_is_new_session: isNewSession,
        })
        .then(({ error }) => {
          if (!error && isNewSession) {
            markSessionRecorded();
          }
        });
    };

    const isFirstCall = !initialRecordedRef.current;
    const zoneChanged = activeZoneId !== null && activeZoneId !== lastReportedZoneRef.current;

    if (isFirstCall || zoneChanged) {
      const isNewSession = isFirstCall && !hasRecordedSession();
      initialRecordedRef.current = true;
      if (activeZoneId !== null) {
        lastReportedZoneRef.current = activeZoneId;
      }
      sendPing(activeZoneId, isNewSession);
    }

    // Keep last_seen_at fresh while user stays active (every 5 minutes or on tab return)
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendPing(lastReportedZoneRef.current, false);
      }
    }, 5 * 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        sendPing(lastReportedZoneRef.current, false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [clientId, activeZoneId, enabled]);
}
