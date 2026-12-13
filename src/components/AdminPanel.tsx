import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CalendarDays,
  EyeOff,
  Flag,
  Lock,
  LogOut,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { ALL_ZONE_IDS, ZONE_MAP } from '../data/stadiumData';
import {
  getDemoAnalytics,
  getDemoMessages,
  getDemoReports,
  toggleDemoMessageHidden,
} from '../lib/demoStore';
import { formatThaiTimestamp } from '../lib/safety';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { AdminAnalytics, ChatMessage, MajorZoneId, SitePauseStatus } from '../types';

interface AdminMessageRow extends ChatMessage {
  report_reasons?: string[];
}

interface AdminPanelProps {
  onBackToApp: () => void;
  liveOnlineCount?: number | null;
}

function formatAdminRpcError(rawMessage: string): { isAuthError: boolean; message: string } {
  const lower = rawMessage.toLowerCase();
  if (lower.includes('too many failed') || lower.includes('locked')) {
    return {
      isAuthError: true,
      message: 'กรอกรหัสผ่านผิดหลายครั้ง กรุณารอ 5 นาทีแล้วลองใหม่อีกครั้ง',
    };
  }
  if (lower.includes('unauthorized')) {
    return {
      isAuthError: true,
      message: 'รหัสผ่านผู้ดูแลไม่ถูกต้อง',
    };
  }
  return {
    isAuthError: false,
    message: `ไม่สามารถเชื่อมต่อระบบจัดการได้: ${rawMessage}`,
  };
}

const THAI_SHORT_DATE_FMT = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  year: '2-digit',
});

function formatThaiDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return THAI_SHORT_DATE_FMT.format(parsed);
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  onBackToApp,
  liveOnlineCount = null,
}) => {
  const [passcodeInput, setPasscodeInput] = useState('');
  const [activePasscode, setActivePasscode] = useState<string | null>(null);
  const [authError, setAuthError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [tab, setTab] = useState<'reported' | 'recent'>('reported');
  const [zoneFilter, setZoneFilter] = useState<MajorZoneId | 'ALL'>('ALL');
  const [rows, setRows] = useState<AdminMessageRow[]>([]);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [siteStatus, setSiteStatus] = useState<SitePauseStatus | null>(null);
  const [togglingPause, setTogglingPause] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState('');

  const skipNextAutoFetchRef = useRef(false);

  const loadDemoRows = useCallback(
    (targetTab: 'reported' | 'recent', targetZone: MajorZoneId | 'ALL'): AdminMessageRow[] => {
      const all = getDemoMessages();
      const reports = getDemoReports();
      return all
        .map((m) => ({
          ...m,
          report_reasons: reports.filter((r) => r.message_id === m.id).map((r) => r.reason),
        }))
        .filter((m) => (targetTab === 'reported' ? m.report_count > 0 : true))
        .filter((m) => (targetZone === 'ALL' ? true : m.zone_id === targetZone))
        .sort((a, b) =>
          targetTab === 'reported'
            ? b.report_count - a.report_count || b.created_at.localeCompare(a.created_at)
            : b.created_at.localeCompare(a.created_at)
        );
    },
    []
  );

  const fetchAdminData = useCallback(
    async (code: string, includeAnalytics = true, silent = false) => {
      if (!silent) {
        setLoading(true);
        setStatusError('');
      }

      try {
        if (!isSupabaseConfigured || !supabase) {
          setRows(loadDemoRows(tab, zoneFilter));
          if (includeAnalytics) {
            setAnalytics(getDemoAnalytics());
            setLastUpdatedAt(new Date().toISOString());
          }
          return;
        }

        const [msgRes, analyticsRes, statusRes] = await Promise.all([
          supabase.rpc('admin_list_messages', {
            p_passcode: code,
            p_only_reported: tab === 'reported',
            p_zone_id: zoneFilter === 'ALL' ? null : zoneFilter,
            p_limit: 120,
          }),
          includeAnalytics
            ? supabase.rpc('admin_get_analytics', { p_passcode: code })
            : Promise.resolve({ data: null, error: null }),
          includeAnalytics
            ? supabase.rpc('get_site_status')
            : Promise.resolve({ data: null, error: null }),
        ]);

        if (msgRes.error) {
          console.error('admin_list_messages error:', msgRes.error);
          const mapped = formatAdminRpcError(msgRes.error.message);
          if (mapped.isAuthError) {
            setActivePasscode(null);
            setRows([]);
            setAnalytics(null);
            setSiteStatus(null);
            setAuthError(mapped.message);
          } else if (!silent) {
            setStatusError(mapped.message);
          }
          return;
        }

        setRows((msgRes.data as AdminMessageRow[]) ?? []);
        if (includeAnalytics && !analyticsRes.error && analyticsRes.data) {
          setAnalytics(analyticsRes.data as AdminAnalytics);
          setLastUpdatedAt(new Date().toISOString());
        }
        if (includeAnalytics && !statusRes.error && statusRes.data) {
          setSiteStatus(statusRes.data as SitePauseStatus);
        }
      } catch (err) {
        console.error('admin_list_messages unexpected error:', err);
        if (!silent) {
          setStatusError('เกิดข้อผิดพลาดระหว่างโหลดข้อมูล กรุณาลองใหม่อีกครั้ง');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [tab, zoneFilter, loadDemoRows]
  );

  useEffect(() => {
    if (!activePasscode) return;
    if (skipNextAutoFetchRef.current) {
      skipNextAutoFetchRef.current = false;
      return;
    }
    fetchAdminData(activePasscode, true);
  }, [activePasscode, fetchAdminData]);

  // Auto-refresh analytics & moderation feed every 15s while admin tab is open
  useEffect(() => {
    if (!activePasscode) return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAdminData(activePasscode, true, true);
      }
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [activePasscode, fetchAdminData]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verifying) return;

    const entered = passcodeInput.trim();
    if (!entered) {
      setAuthError('กรุณากรอกรหัสผ่านผู้ดูแล');
      return;
    }

    setAuthError('');

    // Preview Mode strictly uses demo-admin locally
    if (!isSupabaseConfigured || !supabase) {
      if (entered !== 'demo-admin') {
        setAuthError('รหัสผ่านไม่ถูกต้อง (โหมดพรีวิวใช้รหัส demo-admin)');
        return;
      }
      skipNextAutoFetchRef.current = true;
      setRows(loadDemoRows(tab, zoneFilter));
      setAnalytics(getDemoAnalytics());
      setActivePasscode(entered);
      setPasscodeInput('');
      return;
    }

    // Production Supabase Mode: verify passcode exclusively via server-side RPC
    setVerifying(true);
    try {
      const [msgRes, analyticsRes, statusRes] = await Promise.all([
        supabase.rpc('admin_list_messages', {
          p_passcode: entered,
          p_only_reported: tab === 'reported',
          p_zone_id: zoneFilter === 'ALL' ? null : zoneFilter,
          p_limit: 120,
        }),
        supabase.rpc('admin_get_analytics', { p_passcode: entered }),
        supabase.rpc('get_site_status'),
      ]);

      if (msgRes.error) {
        const mapped = formatAdminRpcError(msgRes.error.message);
        setAuthError(mapped.message);
        return;
      }

      skipNextAutoFetchRef.current = true;
      setRows((msgRes.data as AdminMessageRow[]) ?? []);
      if (!analyticsRes.error && analyticsRes.data) {
        setAnalytics(analyticsRes.data as AdminAnalytics);
        setLastUpdatedAt(new Date().toISOString());
      }
      if (!statusRes.error && statusRes.data) {
        setSiteStatus(statusRes.data as SitePauseStatus);
      }
      setActivePasscode(entered);
      setPasscodeInput('');
    } catch (err) {
      console.error('Admin unlock error:', err);
      setAuthError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setVerifying(false);
    }
  };

  const handleSignOut = () => {
    setActivePasscode(null);
    setPasscodeInput('');
    setRows([]);
    setAnalytics(null);
    setSiteStatus(null);
    setStatusError('');
    setAuthError('');
  };

  const handleToggleSitePause = async () => {
    if (!activePasscode || togglingPause || !isSupabaseConfigured || !supabase) return;
    const nextPaused = !(siteStatus?.manual_paused ?? false);
    setTogglingPause(true);
    setStatusError('');
    try {
      const { data, error } = await supabase.rpc('admin_set_site_paused', {
        p_passcode: activePasscode,
        p_paused: nextPaused,
      });
      if (error) {
        const mapped = formatAdminRpcError(error.message);
        setStatusError(mapped.message);
        return;
      }
      if (data) {
        setSiteStatus(data as SitePauseStatus);
      }
    } finally {
      setTogglingPause(false);
    }
  };

  const handleToggleHidden = async (msg: AdminMessageRow) => {
    if (!activePasscode || updatingId) return;
    const nextHidden = !msg.is_hidden;
    setUpdatingId(msg.id);
    setStatusError('');

    try {
      if (!isSupabaseConfigured || !supabase) {
        toggleDemoMessageHidden(msg.id, nextHidden);
        setRows((prev) =>
          prev.map((r) => (r.id === msg.id ? { ...r, is_hidden: nextHidden } : r))
        );
        return;
      }

      const { error } = await supabase.rpc('admin_set_message_hidden', {
        p_passcode: activePasscode,
        p_message_id: msg.id,
        p_is_hidden: nextHidden,
      });

      if (error) {
        const mapped = formatAdminRpcError(error.message);
        if (mapped.isAuthError) {
          setActivePasscode(null);
          setRows([]);
          setAuthError(mapped.message);
        } else {
          setStatusError(mapped.message);
        }
        return;
      }

      setRows((prev) =>
        prev.map((r) => (r.id === msg.id ? { ...r, is_hidden: nextHidden } : r))
      );
    } catch (err) {
      console.error('admin_set_message_hidden error:', err);
      setStatusError('อัปเดตสถานะไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setUpdatingId(null);
    }
  };

  if (!activePasscode) {
    return (
      <div className="min-h-[100dvh] stadium-bg flex items-center justify-center p-4">
        <div className="surface-panel w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl">
          {/* 3px 5-tier concert wristband stripe */}
          <div className="grid grid-cols-5 h-[3px]" aria-hidden="true">
            <span className="bg-[#FCD36A]" />
            <span className="bg-[#7EC8E3]" />
            <span className="bg-[#F5A97F]" />
            <span className="bg-[#76C7A3]" />
            <span className="bg-[#D96B6B]" />
          </div>

          <div className="p-6 space-y-5">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-[#FCD36A] shrink-0" aria-hidden="true" />
                <h1 className="font-display font-bold text-lg text-white">
                  ระบบจัดการข้อความ (Admin)
                </h1>
              </div>
              <p className="text-xs text-slate-400">
                TATTOO STADIUM Buddy Finder
                {!isSupabaseConfigured ? ' (โหมดพรีวิว: รหัส demo-admin)' : ''}
              </p>
            </div>

            <form onSubmit={handleUnlock} className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="admin-passcode" className="text-xs font-medium text-slate-300 block">
                  รหัสผ่านผู้ดูแลระบบ
                </label>
                <input
                  id="admin-passcode"
                  type="password"
                  autoComplete="current-password"
                  value={passcodeInput}
                  onChange={(e) => {
                    setPasscodeInput(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="กรอกรหัสผ่านผู้ดูแล..."
                  autoFocus
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-sm text-white placeholder-slate-400 focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50 transition"
                />
              </div>

              {authError && (
                <p
                  role="alert"
                  className="text-xs text-rose-200 bg-rose-950/80 border border-rose-500/40 rounded-xl px-3 py-2"
                >
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={verifying || !passcodeInput.trim()}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#FCD36A] text-[#0B1221] font-display font-bold text-sm hover:brightness-105 transition disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {verifying ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                    กำลังตรวจสอบรหัสผ่าน...
                  </>
                ) : (
                  'เข้าสู่ระบบจัดการ'
                )}
              </button>
            </form>

            <button
              type="button"
              onClick={onBackToApp}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 text-xs text-slate-400 hover:text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              กลับหน้าผังคอนเสิร์ต
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] stadium-bg text-slate-100">
      <div className="max-w-5xl mx-auto px-4 py-5 space-y-4">
        {/* Top Bar */}
        <div className="surface-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#FCD36A] shrink-0" aria-hidden="true" />
            <div>
              <h1 className="font-display font-bold text-lg text-white">
                หน้าจัดการข้อความ (Moderation)
              </h1>
              <p className="text-xs text-slate-400">
                ตรวจสอบสถิติผู้เข้าชม ข้อความที่ถูกรายงาน และซ่อนสแปมได้ทันที
                {lastUpdatedAt ? ` (อัปเดตอัตโนมัติทุก 15 วิ ล่าสุด ${formatThaiTimestamp(lastUpdatedAt)})` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => fetchAdminData(activePasscode, true)}
              disabled={loading}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 text-xs font-medium text-white transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              รีเฟรช
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-950/70 hover:bg-rose-900/70 border border-rose-500/35 text-xs font-medium text-rose-200 transition"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              ล็อกระบบ
            </button>
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 text-xs font-medium text-white transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              กลับหน้าหลัก
            </button>
          </div>
        </div>

        {/* Site Pause Control Strip */}
        {siteStatus && (
          <div className="surface-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-white">
                สถานะหน้าเว็บหลัก:{' '}
                <span className={siteStatus.paused ? 'text-amber-300' : 'text-emerald-300'}>
                  {siteStatus.paused
                    ? siteStatus.auto_paused
                      ? 'ปิดพักอัตโนมัติ (หลังจบวันที่ 19 ธ.ค. 2569)'
                      : 'ปิดพักการใช้งานชั่วคราว (Manual Pause)'
                    : 'เปิดใช้งานปกติ'}
                </span>
              </p>
              <p className="text-slate-400">
                ระบบจะปิดพักหน้าเว็บหลักอัตโนมัติหลังจบวันที่ 19 ธ.ค. 2569 โดยเก็บประวัติแชทไว้ทั้งหมดไม่ลบ
              </p>
            </div>
            {!siteStatus.auto_paused && (
              <button
                type="button"
                disabled={togglingPause}
                onClick={handleToggleSitePause}
                className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition border disabled:opacity-50 ${
                  siteStatus.manual_paused
                    ? 'bg-emerald-950/70 hover:bg-emerald-900/70 border-emerald-500/40 text-emerald-200'
                    : 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-500/40 text-amber-200'
                }`}
              >
                {siteStatus.manual_paused ? (
                  <>
                    <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    เปิดใช้งานเว็บหลัก
                  </>
                ) : (
                  <>
                    <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    พักการใช้งานเว็บหลัก
                  </>
                )}
              </button>
            )}
          </div>
        )}

        {/* Visitor & Usage Analytics Dashboard */}
        {analytics && (
          <section aria-label="สถิติผู้เข้าใช้งานเว็บไซต์" className="space-y-3">
            {/* 4 Key Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="surface-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>ผู้เข้าใช้งานทั้งหมด</span>
                  <Users className="w-4 h-4 text-[#FCD36A]" aria-hidden="true" />
                </div>
                <p className="font-display font-bold text-2xl text-white tabular-nums">
                  {analytics.total_unique_visitors.toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-400">คนไม่ซ้ำ (นับจากอุปกรณ์)</p>
              </div>

              <div className="surface-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>ผู้เข้าใช้งานวันนี้</span>
                  <CalendarDays className="w-4 h-4 text-[#7EC8E3]" aria-hidden="true" />
                </div>
                <p className="font-display font-bold text-2xl text-white tabular-nums">
                  {analytics.today_unique_visitors.toLocaleString()}
                </p>
                <p className="text-[11px] text-emerald-300 tabular-nums">
                  {liveOnlineCount !== null
                    ? `ออนไลน์สดตอนนี้ ${liveOnlineCount.toLocaleString()} คน (15 นาทีล่าสุด ${Number(analytics.active_last_15m ?? 0).toLocaleString()})`
                    : `ใช้งาน 15 นาทีล่าสุด ${Number(analytics.active_last_15m ?? 0).toLocaleString()} คน`}
                </p>
              </div>

              <div className="surface-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>จำนวนครั้งเข้าชมรวม</span>
                  <Activity className="w-4 h-4 text-[#76C7A3]" aria-hidden="true" />
                </div>
                <p className="font-display font-bold text-2xl text-white tabular-nums">
                  {analytics.total_visits.toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  24 ชม. ล่าสุด {analytics.active_last_24h.toLocaleString()} คน
                </p>
              </div>

              <div className="surface-panel rounded-2xl p-4 space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>ข้อความแชททั้งหมด</span>
                  <BarChart3 className="w-4 h-4 text-[#F5A97F]" aria-hidden="true" />
                </div>
                <p className="font-display font-bold text-2xl text-white tabular-nums">
                  {analytics.visible_messages.toLocaleString()}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  ถูกรายงาน {analytics.reported_messages.toLocaleString()} / ซ่อนแล้ว{' '}
                  {analytics.hidden_messages.toLocaleString()}
                </p>
              </div>
            </div>

            {/* Daily Breakdown + Popular Zones */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="surface-panel rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-white">
                    สถิติผู้เข้าใช้งานรายวัน (14 วันล่าสุด)
                  </h2>
                  <span className="text-[11px] text-slate-400">เวลาไทย</span>
                </div>
                {!Array.isArray(analytics.daily_breakdown) || analytics.daily_breakdown.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">ยังไม่มีสถิติการเข้าชม</p>
                ) : (
                  <div className="divide-y divide-slate-800/80">
                    {analytics.daily_breakdown.slice(0, 7).map((day) => {
                      const maxDaily = Math.max(
                        1,
                        ...analytics.daily_breakdown.map((d) => Number(d.unique_visitors) || 0)
                      );
                      const uniqueCount = Number(day.unique_visitors) || 0;
                      const visitCount = Number(day.visits) || 0;
                      const pct = Math.max(6, Math.round((uniqueCount / maxDaily) * 100));
                      return (
                        <div key={day.visit_date} className="py-2 flex items-center gap-3 text-xs">
                          <span className="w-20 text-slate-300 shrink-0 tabular-nums">
                            {formatThaiDateLabel(day.visit_date)}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-[#09101E] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#7EC8E3]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-white font-semibold tabular-nums shrink-0">
                            {uniqueCount.toLocaleString()} คน
                          </span>
                          <span className="text-slate-400 text-[11px] tabular-nums w-16 text-right shrink-0">
                            {visitCount.toLocaleString()} ครั้ง
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="surface-panel rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-white">
                    สถิติแยกตามโซน (11 โซน)
                  </h2>
                  <span className="text-[11px] text-slate-400">คนเข้าดู / ข้อความ</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {analytics.zone_breakdown.map((item) => {
                    const zoneCfg = ZONE_MAP[item.zone_id];
                    return (
                      <div
                        key={item.zone_id}
                        className="px-2.5 py-2 rounded-xl bg-[#09101E] border border-slate-800/90 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-1 h-4 rounded-[2px] shrink-0"
                            style={{ backgroundColor: zoneCfg?.color ?? '#94A3B8' }}
                            aria-hidden="true"
                          />
                          <span className="font-display font-bold text-white">{item.zone_id}</span>
                        </div>
                        <span className="text-[11px] text-slate-300 tabular-nums shrink-0">
                          {item.visitors.toLocaleString()} / {item.messages.toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Filter Bar */}
        <div className="surface-panel rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              aria-pressed={tab === 'reported'}
              onClick={() => setTab('reported')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                tab === 'reported'
                  ? 'bg-rose-500 text-white'
                  : 'bg-[#09101E] text-slate-300 border border-slate-800 hover:border-slate-600'
              }`}
            >
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              ข้อความที่ถูกรายงาน
            </button>
            <button
              type="button"
              aria-pressed={tab === 'recent'}
              onClick={() => setTab('recent')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                tab === 'recent'
                  ? 'bg-[#FCD36A] text-[#0B1221]'
                  : 'bg-[#09101E] text-slate-300 border border-slate-800 hover:border-slate-600'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              ข้อความล่าสุดทุกโซน
            </button>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="admin-zone-filter" className="text-xs text-slate-400">
              กรองโซน:
            </label>
            <select
              id="admin-zone-filter"
              aria-label="กรองตามโซน"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value as MajorZoneId | 'ALL')}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-xs font-semibold text-white focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50"
            >
              <option value="ALL">ทุกโซน (11)</option>
              {ALL_ZONE_IDS.map((z) => (
                <option key={z} value={z}>
                  โซน {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        {statusError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-950/80 border border-rose-500/40 text-xs text-rose-200"
          >
            {statusError}
          </div>
        )}

        {/* Messages List */}
        <div className="space-y-2.5">
          {loading ? (
            <div className="surface-panel rounded-2xl p-8 text-center text-sm text-slate-400">
              กำลังโหลดข้อมูล...
            </div>
          ) : rows.length === 0 ? (
            <div className="surface-panel rounded-2xl p-10 text-center space-y-1">
              <p className="font-display font-semibold text-base text-white">
                {tab === 'reported'
                  ? 'ไม่มีข้อความที่ถูกรายงานในขณะนี้'
                  : 'ไม่พบข้อความในเงื่อนไขที่เลือก'}
              </p>
              <p className="text-xs text-slate-400">ทุกห้องแชทสงบเรียบร้อยดี</p>
            </div>
          ) : (
            rows.map((msg) => {
              const zone = ZONE_MAP[msg.zone_id];
              const isBusy = updatingId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`surface-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    msg.is_hidden ? 'opacity-65 border-rose-500/35' : ''
                  }`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-2 text-xs">
                      <span
                        className="px-2 py-0.5 rounded-md font-display font-bold text-[11px]"
                        style={{
                          backgroundColor: zone?.color ?? '#64748B',
                          color: zone?.textColor ?? '#0B1221',
                        }}
                      >
                        {msg.zone_id}
                        {msg.sub_block && msg.sub_block !== msg.zone_id ? ` / ${msg.sub_block}` : ''}
                      </span>
                      <span className="font-semibold text-white">{msg.nickname}</span>
                      <span className="text-slate-400 text-[11px] tabular-nums">
                        {formatThaiTimestamp(msg.created_at)}
                      </span>
                      {msg.report_count > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/30 text-[11px] font-semibold text-rose-200 tabular-nums">
                          <Flag className="w-3 h-3" aria-hidden="true" />
                          รายงาน {msg.report_count} ครั้ง
                        </span>
                      )}
                      {msg.is_hidden && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] text-slate-300">
                          <EyeOff className="w-3 h-3" aria-hidden="true" />
                          ถูกซ่อนแล้ว
                        </span>
                      )}
                    </div>

                    <p className="text-sm text-slate-100 break-words whitespace-pre-wrap">
                      {msg.content}
                    </p>

                    {msg.report_reasons && msg.report_reasons.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {msg.report_reasons.map((r, idx) => (
                          <span
                            key={`${msg.id}-r-${idx}`}
                            className="px-2 py-0.5 rounded bg-rose-950/70 border border-rose-500/25 text-[11px] text-rose-200"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleHidden(msg)}
                      className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition border disabled:opacity-50 ${
                        msg.is_hidden
                          ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/35 text-emerald-200'
                          : 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/40 text-rose-200'
                      }`}
                    >
                      {msg.is_hidden ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          กู้คืนข้อความ
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          ซ่อนข้อความ (ลบ)
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;
