import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  CalendarDays,
  EyeOff,
  Flag,
  IdCard,
  Lock,
  LogOut,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  Shield,
  Trash2,
  UserSearch,
  Users,
  X,
} from 'lucide-react';
import { ALL_ZONE_IDS, ZONE_MAP } from '../data/stadiumData';
import {
  getDemoAnalytics,
  getDemoMessages,
  getDemoReports,
  toggleDemoMessageHidden,
} from '../lib/demoStore';
import { formatContactDisplay, formatThaiTimestamp, getInitials } from '../lib/safety';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  AdminAnalytics,
  AdminChatAccount,
  ChatMessage,
  MajorZoneId,
  SitePauseStatus,
} from '../types';
import { PlatformIcon } from './BuddyContactBar';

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

const THAI_DATETIME_FMT = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatThaiDateLabel(isoDate: string): string {
  const parsed = new Date(`${isoDate}T00:00:00+07:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return THAI_SHORT_DATE_FMT.format(parsed);
}

function formatThaiDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return `${THAI_DATETIME_FMT.format(parsed)} น.`;
}

function shortenClientId(clientId: string): string {
  if (clientId.length <= 12) return clientId;
  return `${clientId.slice(0, 8)}...${clientId.slice(-4)}`;
}

function normalizeAccountRow(raw: AdminChatAccount): AdminChatAccount {
  return {
    ...raw,
    nicknames: Array.isArray(raw.nicknames) ? raw.nicknames : [raw.latest_nickname],
    zones: Array.isArray(raw.zones) ? raw.zones : [],
    message_count: Number(raw.message_count) || 0,
    visible_count: Number(raw.visible_count) || 0,
    hidden_count: Number(raw.hidden_count) || 0,
    reported_count: Number(raw.reported_count) || 0,
  };
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  onBackToApp,
  liveOnlineCount = null,
}) => {
  const [passcodeInput, setPasscodeInput] = useState('');
  const [activePasscode, setActivePasscode] = useState<string | null>(null);
  const [authError, setAuthError] = useState('');
  const [verifying, setVerifying] = useState(false);

  const [tab, setTab] = useState<'reported' | 'recent' | 'accounts'>('reported');
  const [zoneFilter, setZoneFilter] = useState<MajorZoneId | 'ALL'>('ALL');
  const [rows, setRows] = useState<AdminMessageRow[]>([]);
  const [accounts, setAccounts] = useState<AdminChatAccount[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [accountSearch, setAccountSearch] = useState('');
  const [accountMessages, setAccountMessages] = useState<AdminMessageRow[]>([]);
  const [loadingAccountMessages, setLoadingAccountMessages] = useState(false);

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

  const loadDemoAccounts = useCallback((targetZone: MajorZoneId | 'ALL'): AdminChatAccount[] => {
    const filtered = getDemoMessages().filter((m) =>
      targetZone === 'ALL' ? true : m.zone_id === targetZone
    );
    const byClient = new Map<string, ChatMessage[]>();
    filtered.forEach((m) => {
      const list = byClient.get(m.client_id) ?? [];
      list.push(m);
      byClient.set(m.client_id, list);
    });

    const result: AdminChatAccount[] = [];
    byClient.forEach((msgs, clientId) => {
      const sorted = [...msgs].sort((a, b) => b.created_at.localeCompare(a.created_at));
      const latest = sorted[0];
      const oldest = sorted[sorted.length - 1];
      const uniqueNicknames = Array.from(new Set(sorted.map((m) => m.nickname)));
      const uniqueZones = Array.from(new Set(sorted.map((m) => m.zone_id))).sort() as MajorZoneId[];
      result.push({
        client_id: clientId,
        latest_nickname: latest.nickname,
        avatar_color: latest.avatar_color,
        nicknames: uniqueNicknames,
        zones: uniqueZones,
        message_count: sorted.length,
        visible_count: sorted.filter((m) => !m.is_hidden).length,
        hidden_count: sorted.filter((m) => m.is_hidden).length,
        reported_count: sorted.filter((m) => m.report_count > 0).length,
        first_message_at: oldest.created_at,
        last_message_at: latest.created_at,
      });
    });

    return result.sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
  }, []);

  const loadDemoAccountMessages = useCallback(
    (clientId: string, targetZone: MajorZoneId | 'ALL'): AdminMessageRow[] => {
      const reports = getDemoReports();
      return getDemoMessages()
        .filter((m) => m.client_id === clientId)
        .filter((m) => (targetZone === 'ALL' ? true : m.zone_id === targetZone))
        .map((m) => ({
          ...m,
          report_reasons: reports.filter((r) => r.message_id === m.id).map((r) => r.reason),
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    []
  );

  const fetchAccountMessages = useCallback(
    async (
      code: string,
      clientId: string,
      targetZone: MajorZoneId | 'ALL',
      silent = false
    ) => {
      if (!silent) {
        setLoadingAccountMessages(true);
      }
      try {
        if (!isSupabaseConfigured || !supabase) {
          setAccountMessages(loadDemoAccountMessages(clientId, targetZone));
          return;
        }

        const { data, error } = await supabase.rpc('admin_list_account_messages', {
          p_passcode: code,
          p_client_id: clientId,
          p_zone_id: targetZone === 'ALL' ? null : targetZone,
          p_limit: 300,
        });

        if (error) {
          console.error('admin_list_account_messages error:', error);
          const mapped = formatAdminRpcError(error.message);
          if (mapped.isAuthError) {
            setActivePasscode(null);
            setRows([]);
            setAccounts([]);
            setAccountMessages([]);
            setAnalytics(null);
            setSiteStatus(null);
            setAuthError(mapped.message);
          } else if (!silent) {
            setStatusError(mapped.message);
          }
          return;
        }

        setAccountMessages((data as AdminMessageRow[]) ?? []);
      } catch (err) {
        console.error('admin_list_account_messages unexpected error:', err);
        if (!silent) {
          setStatusError('ไม่สามารถโหลดข้อความของแอคเคาท์นี้ได้ กรุณาลองใหม่อีกครั้ง');
        }
      } finally {
        if (!silent) {
          setLoadingAccountMessages(false);
        }
      }
    },
    [loadDemoAccountMessages]
  );

  const fetchAdminData = useCallback(
    async (code: string, includeAnalytics = true, silent = false) => {
      if (!silent) {
        setLoading(true);
        setStatusError('');
      }

      try {
        if (!isSupabaseConfigured || !supabase) {
          if (tab !== 'accounts') {
            setRows(loadDemoRows(tab, zoneFilter));
          }
          const demoAccounts = loadDemoAccounts(zoneFilter);
          setAccounts(demoAccounts);
          if (includeAnalytics) {
            setAnalytics(getDemoAnalytics());
            setLastUpdatedAt(new Date().toISOString());
          }
          return;
        }

        const [msgRes, accountsRes, analyticsRes, statusRes] = await Promise.all([
          tab === 'accounts'
            ? Promise.resolve({ data: null, error: null })
            : supabase.rpc('admin_list_messages', {
                p_passcode: code,
                p_only_reported: tab === 'reported',
                p_zone_id: zoneFilter === 'ALL' ? null : zoneFilter,
                p_limit: 120,
              }),
          supabase.rpc('admin_list_chat_accounts', {
            p_passcode: code,
            p_zone_id: zoneFilter === 'ALL' ? null : zoneFilter,
          }),
          includeAnalytics
            ? supabase.rpc('admin_get_analytics', { p_passcode: code })
            : Promise.resolve({ data: null, error: null }),
          includeAnalytics
            ? supabase.rpc('get_site_status')
            : Promise.resolve({ data: null, error: null }),
        ]);

        const primaryError = msgRes.error ?? accountsRes.error;
        if (primaryError) {
          console.error('admin fetch error:', primaryError);
          const mapped = formatAdminRpcError(primaryError.message);
          if (mapped.isAuthError) {
            setActivePasscode(null);
            setRows([]);
            setAccounts([]);
            setAccountMessages([]);
            setAnalytics(null);
            setSiteStatus(null);
            setAuthError(mapped.message);
          } else if (!silent) {
            setStatusError(mapped.message);
          }
          return;
        }

        if (tab !== 'accounts' && msgRes.data) {
          setRows((msgRes.data as AdminMessageRow[]) ?? []);
        }
        if (accountsRes.data) {
          const normalized = ((accountsRes.data as AdminChatAccount[]) ?? []).map(
            normalizeAccountRow
          );
          setAccounts(normalized);
        }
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
    [tab, zoneFilter, loadDemoRows, loadDemoAccounts]
  );

  useEffect(() => {
    if (!activePasscode) return;
    if (skipNextAutoFetchRef.current) {
      skipNextAutoFetchRef.current = false;
      return;
    }
    fetchAdminData(activePasscode, true);
  }, [activePasscode, fetchAdminData]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (acc) =>
        acc.latest_nickname.toLowerCase().includes(q) ||
        acc.nicknames.some((n) => n.toLowerCase().includes(q)) ||
        acc.client_id.toLowerCase().includes(q) ||
        acc.zones.some((z) => z.toLowerCase().includes(q))
    );
  }, [accounts, accountSearch]);

  // Keep selectedClientId in sync with currently visible filtered accounts on Accounts tab
  useEffect(() => {
    if (tab !== 'accounts') return;
    if (filteredAccounts.length === 0) {
      if (accounts.length === 0) {
        setSelectedClientId(null);
        setAccountMessages([]);
      }
      return;
    }
    if (!selectedClientId || !filteredAccounts.some((a) => a.client_id === selectedClientId)) {
      setSelectedClientId(filteredAccounts[0].client_id);
    }
  }, [tab, accounts.length, filteredAccounts, selectedClientId]);

  // Load selected account's message history whenever selection or zone filter changes
  useEffect(() => {
    if (!activePasscode || tab !== 'accounts' || !selectedClientId) return;
    void fetchAccountMessages(activePasscode, selectedClientId, zoneFilter);
  }, [activePasscode, tab, selectedClientId, zoneFilter, fetchAccountMessages]);

  // Auto-refresh analytics & active moderation view every 15s while admin tab is open
  useEffect(() => {
    if (!activePasscode) return;
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAdminData(activePasscode, true, true);
        if (tab === 'accounts' && selectedClientId) {
          void fetchAccountMessages(activePasscode, selectedClientId, zoneFilter, true);
        }
      }
    }, 15_000);
    return () => window.clearInterval(intervalId);
  }, [activePasscode, fetchAdminData, tab, selectedClientId, zoneFilter, fetchAccountMessages]);

  const selectedAccount = useMemo(
    () => accounts.find((acc) => acc.client_id === selectedClientId) ?? null,
    [accounts, selectedClientId]
  );

  const handleInspectAccount = useCallback((clientId: string) => {
    setAccountSearch('');
    setSelectedClientId(clientId);
    setTab('accounts');
  }, []);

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
      setRows(loadDemoRows(tab === 'accounts' ? 'recent' : tab, zoneFilter));
      setAccounts(loadDemoAccounts(zoneFilter));
      setAnalytics(getDemoAnalytics());
      setActivePasscode(entered);
      setPasscodeInput('');
      return;
    }

    // Production Supabase Mode: verify passcode exclusively via server-side RPC
    setVerifying(true);
    try {
      const [msgRes, accountsRes, analyticsRes, statusRes] = await Promise.all([
        supabase.rpc('admin_list_messages', {
          p_passcode: entered,
          p_only_reported: tab === 'reported',
          p_zone_id: zoneFilter === 'ALL' ? null : zoneFilter,
          p_limit: 120,
        }),
        supabase.rpc('admin_list_chat_accounts', {
          p_passcode: entered,
          p_zone_id: zoneFilter === 'ALL' ? null : zoneFilter,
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
      if (!accountsRes.error && accountsRes.data) {
        setAccounts(((accountsRes.data as AdminChatAccount[]) ?? []).map(normalizeAccountRow));
      }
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
    setAccounts([]);
    setSelectedClientId(null);
    setAccountMessages([]);
    setAccountSearch('');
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
        setAccountMessages((prev) =>
          prev.map((r) => (r.id === msg.id ? { ...r, is_hidden: nextHidden } : r))
        );
        setAccounts((prev) =>
          prev.map((acc) =>
            acc.client_id === msg.client_id
              ? {
                  ...acc,
                  visible_count: Math.max(0, acc.visible_count + (nextHidden ? -1 : 1)),
                  hidden_count: Math.max(0, acc.hidden_count + (nextHidden ? 1 : -1)),
                }
              : acc
          )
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
          setAccounts([]);
          setAccountMessages([]);
          setAuthError(mapped.message);
        } else {
          setStatusError(mapped.message);
        }
        return;
      }

      setRows((prev) =>
        prev.map((r) => (r.id === msg.id ? { ...r, is_hidden: nextHidden } : r))
      );
      setAccountMessages((prev) =>
        prev.map((r) => (r.id === msg.id ? { ...r, is_hidden: nextHidden } : r))
      );
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.client_id === msg.client_id
            ? {
                ...acc,
                visible_count: Math.max(0, acc.visible_count + (nextHidden ? -1 : 1)),
                hidden_count: Math.max(0, acc.hidden_count + (nextHidden ? 1 : -1)),
              }
            : acc
        )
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
              onClick={() => {
                void fetchAdminData(activePasscode, true);
                if (tab === 'accounts' && selectedClientId) {
                  void fetchAccountMessages(activePasscode, selectedClientId, zoneFilter);
                }
              }}
              disabled={loading || loadingAccountMessages}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 text-xs font-medium text-white transition disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 motion-reduce:animate-none ${
                  loading || loadingAccountMessages ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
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
            <button
              type="button"
              aria-pressed={tab === 'accounts'}
              onClick={() => setTab('accounts')}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition tabular-nums ${
                tab === 'accounts'
                  ? 'bg-[#7EC8E3] text-[#0B1221]'
                  : 'bg-[#09101E] text-slate-300 border border-slate-800 hover:border-slate-600'
              }`}
            >
              <UserSearch className="w-3.5 h-3.5" aria-hidden="true" />
              <span>ประวัติตามแอคเคาท์</span>
              <span
                className={
                  tab === 'accounts' ? 'text-[#0B1221]/80 font-bold' : 'text-slate-400'
                }
              >
                ({accounts.length})
              </span>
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

        {/* Content Area: Account Message History vs Reported/Recent Feed */}
        {tab === 'accounts' ? (
          <section
            aria-label="ตรวจสอบข้อความย้อนหลังตามแอคเคาท์"
            className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start"
          >
            {/* Account Selector Column (ONLY accounts with >= 1 chat message) */}
            <div className="lg:col-span-4 surface-panel rounded-2xl p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-bold text-sm text-white">
                  แอคเคาท์ที่พิมพ์แชทแล้ว
                </h2>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {filteredAccounts.length}
                  {accountSearch.trim() ? ` / ${accounts.length}` : ''} แอคเคาท์
                </span>
              </div>

              {/* Search chatter accounts */}
              <div className="relative">
                <label htmlFor="admin-account-search" className="sr-only">
                  ค้นหาแอคเคาท์ด้วยชื่อเล่นหรือรหัสแอคเคาท์
                </label>
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="admin-account-search"
                  type="text"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  placeholder="ค้นหาชื่อเล่น หรือรหัสแอคเคาท์..."
                  className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-xs text-white placeholder-slate-400 focus-visible:outline-none focus-visible:border-[#7EC8E3] focus-visible:ring-2 focus-visible:ring-[#7EC8E3]/40 transition"
                />
                {accountSearch && (
                  <button
                    type="button"
                    onClick={() => setAccountSearch('')}
                    aria-label="ล้างคำค้นหาแอคเคาท์"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Quick Dropdown Selector (always available, especially handy on mobile) */}
              <div className="space-y-1">
                <label htmlFor="admin-account-select" className="text-[11px] text-slate-400 block">
                  เลือกแอคเคาท์ (เฉพาะผู้ที่เคยพิมพ์แชทแล้ว)
                </label>
                <select
                  id="admin-account-select"
                  aria-label="เลือกแอคเคาท์ที่เคยพิมพ์แชท"
                  value={selectedClientId ?? ''}
                  onChange={(e) => setSelectedClientId(e.target.value || null)}
                  disabled={filteredAccounts.length === 0}
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-xs font-medium text-white focus-visible:outline-none focus-visible:border-[#7EC8E3] focus-visible:ring-2 focus-visible:ring-[#7EC8E3]/40 disabled:opacity-50"
                >
                  {filteredAccounts.length === 0 ? (
                    <option value="">ไม่พบแอคเคาท์ที่พิมพ์แชท</option>
                  ) : (
                    filteredAccounts.map((acc) => (
                      <option key={acc.client_id} value={acc.client_id}>
                        {acc.latest_nickname} ({acc.message_count} ข้อความ) [{acc.zones.join(', ')}]
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Scrollable Clickable List (Desktop & Tablet quick browsing) */}
              {loading && accounts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  กำลังโหลดรายชื่อแอคเคาท์...
                </div>
              ) : filteredAccounts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  {accounts.length === 0
                    ? 'ยังไม่มีแอคเคาท์ที่พิมพ์ข้อความในโซนที่เลือก'
                    : 'ไม่พบแอคเคาท์ที่ตรงกับคำค้นหา'}
                </div>
              ) : (
                <div className="hidden lg:block max-h-[480px] overflow-y-auto custom-scrollbar space-y-1.5 pr-1">
                  {filteredAccounts.map((acc) => {
                    const isSelected = acc.client_id === selectedClientId;
                    return (
                      <button
                        key={acc.client_id}
                        type="button"
                        onClick={() => setSelectedClientId(acc.client_id)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full text-left p-2.5 rounded-xl border transition flex items-start gap-2.5 ${
                          isSelected
                            ? 'bg-[#142038] border-[#7EC8E3] text-white'
                            : 'bg-[#09101E] border-slate-800/90 text-slate-200 hover:border-slate-600 hover:bg-[#101A30]'
                        }`}
                      >
                        <span
                          className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-display font-bold shrink-0 mt-0.5 select-none"
                          style={{
                            backgroundColor: acc.avatar_color || '#FCD36A',
                            color: '#0B1221',
                          }}
                          aria-hidden="true"
                        >
                          {getInitials(acc.latest_nickname)}
                        </span>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-xs font-semibold text-white truncate">
                              {acc.latest_nickname}
                            </span>
                            <span className="text-[11px] font-semibold text-[#7EC8E3] tabular-nums shrink-0">
                              {acc.message_count} ข้อความ
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-1.5 text-[11px] text-slate-400">
                            <span className="truncate font-mono text-[10px]">
                              {shortenClientId(acc.client_id)}
                            </span>
                            <span className="tabular-nums shrink-0">
                              {formatThaiTimestamp(acc.last_message_at)}
                            </span>
                          </div>

                          <div className="flex items-center flex-wrap gap-1 pt-0.5">
                            {acc.zones.map((z) => {
                              const zCfg = ZONE_MAP[z];
                              return (
                                <span
                                  key={`${acc.client_id}-${z}`}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-display font-bold"
                                  style={{
                                    backgroundColor: zCfg?.color ?? '#64748B',
                                    color: zCfg?.textColor ?? '#0B1221',
                                  }}
                                >
                                  {z}
                                </span>
                              );
                            })}
                            {acc.reported_count > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-500/20 border border-rose-400/30 text-[10px] font-semibold text-rose-200 tabular-nums">
                                รายงาน {acc.reported_count}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Account's Messages Column */}
            <div className="lg:col-span-8 space-y-3">
              {selectedAccount ? (
                <>
                  {/* Selected Account Summary Card */}
                  <div className="surface-panel rounded-2xl p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-display font-bold shrink-0 select-none"
                          style={{
                            backgroundColor: selectedAccount.avatar_color || '#FCD36A',
                            color: '#0B1221',
                          }}
                          aria-hidden="true"
                        >
                          {getInitials(selectedAccount.latest_nickname)}
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-base text-white truncate">
                            {selectedAccount.latest_nickname}
                          </h3>
                          <p className="text-[11px] text-slate-400 font-mono truncate">
                            Account ID: {selectedAccount.client_id}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center flex-wrap gap-1.5 text-[11px] tabular-nums">
                        <span className="px-2.5 py-1 rounded-lg bg-[#09101E] border border-slate-800 text-slate-200 font-semibold">
                          ทั้งหมด {selectedAccount.message_count} ข้อความ
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-200">
                          แสดงอยู่ {selectedAccount.visible_count}
                        </span>
                        {selectedAccount.hidden_count > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-300">
                            ซ่อน/ลบ {selectedAccount.hidden_count}
                          </span>
                        )}
                        {selectedAccount.reported_count > 0 && (
                          <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-400/30 text-rose-200 font-semibold">
                            ถูกรายงาน {selectedAccount.reported_count}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 border-t border-slate-800/80 text-xs text-slate-400">
                      <div className="flex items-center flex-wrap gap-1">
                        <span>โซนที่พิมพ์:</span>
                        {selectedAccount.zones.map((z) => {
                          const zCfg = ZONE_MAP[z];
                          return (
                            <span
                              key={`sel-${z}`}
                              className="px-1.5 py-0.5 rounded font-display font-bold text-[10px]"
                              style={{
                                backgroundColor: zCfg?.color ?? '#64748B',
                                color: zCfg?.textColor ?? '#0B1221',
                              }}
                            >
                              {z}
                            </span>
                          );
                        })}
                      </div>
                      <span className="tabular-nums">
                        ล่าสุด: {formatThaiDateTime(selectedAccount.last_message_at)}
                      </span>
                      {selectedAccount.nicknames.length > 1 && (
                        <span className="text-slate-300">
                          เคยใช้ชื่ออื่น:{' '}
                          {selectedAccount.nicknames
                            .filter((n) => n !== selectedAccount.latest_nickname)
                            .join(', ')}
                        </span>
                      )}
                      {zoneFilter !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => setZoneFilter('ALL')}
                          className="text-[#7EC8E3] hover:underline font-medium"
                        >
                          แสดงทุกโซนของแอคเคาท์นี้
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Account Message Timeline */}
                  {loadingAccountMessages ? (
                    <div className="surface-panel rounded-2xl p-8 text-center text-sm text-slate-400">
                      กำลังโหลดข้อความของแอคเคาท์นี้...
                    </div>
                  ) : accountMessages.length === 0 ? (
                    <div className="surface-panel rounded-2xl p-8 text-center text-sm text-slate-400">
                      ไม่พบข้อความของแอคเคาท์นี้ในตัวกรองปัจจุบัน
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {accountMessages.map((msg) => {
                        const zone = ZONE_MAP[msg.zone_id];
                        const isBusy = updatingId === msg.id;
                        const roomLabel =
                          msg.sub_block && msg.sub_block !== msg.zone_id
                            ? `${msg.zone_id} / ${msg.sub_block}`
                            : zone && zone.blocks.length > 1
                              ? `โซนใหญ่ ${msg.zone_id}`
                              : msg.zone_id;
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
                                  {roomLabel}
                                </span>
                                <span className="font-semibold text-white">{msg.nickname}</span>
                                <span className="text-slate-400 text-[11px] tabular-nums">
                                  {formatThaiDateTime(msg.created_at)}
                                  {msg.edited_at ? ' (แก้ไขแล้ว)' : ''}
                                </span>
                                {msg.report_count > 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/30 text-[11px] font-semibold text-rose-200 tabular-nums">
                                    <Flag className="w-3 h-3" aria-hidden="true" />
                                    รายงาน {msg.report_count} ครั้ง
                                  </span>
                                )}
                                {msg.deleted_by_author && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-950/70 border border-amber-500/30 text-[11px] text-amber-200">
                                    ผู้ส่งลบเอง
                                  </span>
                                )}
                                {msg.is_hidden && !msg.deleted_by_author && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-[11px] text-slate-300">
                                    <EyeOff className="w-3 h-3" aria-hidden="true" />
                                    ถูกซ่อนแล้ว
                                  </span>
                                )}
                              </div>

                              {(msg.reply_to_nickname || msg.reply_to_preview) && (
                                <div className="px-2.5 py-1.5 rounded-lg bg-[#09101E] border-l-2 border-slate-600 text-[11px] text-slate-400">
                                  <span className="inline-flex items-center gap-1 font-semibold text-slate-300">
                                    <Reply className="w-3 h-3 shrink-0" aria-hidden="true" />
                                    ตอบกลับ {msg.reply_to_nickname || 'ข้อความก่อนหน้า'}
                                  </span>
                                  {msg.reply_to_preview && (
                                    <p className="truncate mt-0.5">{msg.reply_to_preview}</p>
                                  )}
                                </div>
                              )}

                              <p className="text-sm text-slate-100 break-words whitespace-pre-wrap">
                                {msg.content}
                              </p>

                              {msg.message_type === 'buddy_card' &&
                                msg.contact_platform &&
                                msg.contact_handle && (
                                  <div className="inline-flex items-center flex-wrap gap-1.5 px-2.5 py-1 rounded-lg bg-[#09101E] border border-[#FCD36A]/35 text-[11px] text-slate-100">
                                    <IdCard className="w-3.5 h-3.5 text-[#FCD36A] shrink-0" aria-hidden="true" />
                                    <span className="font-semibold text-[#FCD36A]">การ์ดหาเพื่อน</span>
                                    <PlatformIcon
                                      platform={msg.contact_platform}
                                      className="w-3.5 h-3.5 text-slate-300 shrink-0"
                                    />
                                    <span className="font-mono font-semibold text-white">
                                      {formatContactDisplay(
                                        msg.contact_platform,
                                        msg.contact_handle
                                      )}
                                    </span>
                                  </div>
                                )}

                              {msg.report_reasons && msg.report_reasons.length > 0 && (
                                <div className="flex flex-wrap gap-1 pt-0.5">
                                  {msg.report_reasons.map((r, idx) => (
                                    <span
                                      key={`${msg.id}-ar-${idx}`}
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
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div className="surface-panel rounded-2xl p-10 text-center space-y-1">
                  <p className="font-display font-semibold text-base text-white">
                    {accounts.length === 0
                      ? 'ยังไม่มีแอคเคาท์ที่พิมพ์ข้อความในแชท'
                      : 'เลือกแอคเคาท์ด้านซ้ายเพื่อดูข้อความทั้งหมด'}
                  </p>
                  <p className="text-xs text-slate-400">
                    ระบบจะแสดงเฉพาะแอคเคาท์ที่มีการส่งข้อความลงช่องแชทแล้วเท่านั้น
                  </p>
                </div>
              )}
            </div>
          </section>
        ) : (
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
                        <button
                          type="button"
                          onClick={() => handleInspectAccount(msg.client_id)}
                          title="ดูข้อความทั้งหมดของแอคเคาท์นี้"
                          className="inline-flex items-center gap-1 font-semibold text-white hover:text-[#7EC8E3] hover:underline transition"
                        >
                          <span>{msg.nickname}</span>
                          <span className="text-[10px] font-mono text-slate-400">
                            ({shortenClientId(msg.client_id)})
                          </span>
                        </button>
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

                      {msg.message_type === 'buddy_card' &&
                        msg.contact_platform &&
                        msg.contact_handle && (
                          <div className="inline-flex items-center flex-wrap gap-1.5 px-2.5 py-1 rounded-lg bg-[#09101E] border border-[#FCD36A]/35 text-[11px] text-slate-100">
                            <IdCard className="w-3.5 h-3.5 text-[#FCD36A] shrink-0" aria-hidden="true" />
                            <span className="font-semibold text-[#FCD36A]">การ์ดหาเพื่อน</span>
                            <PlatformIcon
                              platform={msg.contact_platform}
                              className="w-3.5 h-3.5 text-slate-300 shrink-0"
                            />
                            <span className="font-mono font-semibold text-white">
                              {formatContactDisplay(msg.contact_platform, msg.contact_handle)}
                            </span>
                          </div>
                        )}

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
        )}
      </div>
    </div>
  );
};

export default AdminPanel;
