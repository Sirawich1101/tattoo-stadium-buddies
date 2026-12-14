import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, MapPin, MessageCircle, ShieldCheck, Users } from 'lucide-react';
import { ConcertInfoModal } from './components/ConcertInfoModal';
import { GlobalFeed } from './components/GlobalFeed';
import { Header } from './components/Header';
import { NicknameModal } from './components/NicknameModal';
import { QuickZonePicker } from './components/QuickZonePicker';
import { StadiumMap } from './components/StadiumMap';
import { ToastContainer } from './components/ToastContainer';
import { WelcomeModal } from './components/WelcomeModal';
import { ZoneChat } from './components/ZoneChat';
import { ConcertInfoTabId } from './data/concertInfo';
import {
  CHAT_EXPIRY_TEXT,
  MAJOR_ZONES,
  resolveBlockAndZone,
  SITE_PAUSE_DATE_ISO,
  ZONE_MAP,
} from './data/stadiumData';
import { useVisitTracker } from './hooks/useVisitTracker';
import { useZoneActivity } from './hooks/useZoneActivity';
import {
  getOrCreateIdentity,
  hasSeenWelcomeNotice,
  markWelcomeNoticeSeen,
  saveIdentity,
} from './lib/identity';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { MajorZoneId, SitePauseStatus, TicketTierKey, ToastMessage, UserIdentity } from './types';

const AdminPanel = lazy(() => import('./components/AdminPanel'));

const DEFAULT_POPULAR_ZONES: MajorZoneId[] = ['A1', 'B', 'W2', 'E1'];

function readInitialRoute(): {
  isAdmin: boolean;
  zoneId: MajorZoneId | null;
  blockId: string | null;
  hasInvalidParams: boolean;
} {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname === '/admin') {
    return { isAdmin: true, zoneId: null, blockId: null, hasInvalidParams: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawZone = params.get('zone');
  const rawBlock = params.get('block');
  const { zoneId, blockId } = resolveBlockAndZone(rawZone, rawBlock);

  const expectedParams = new URLSearchParams();
  if (zoneId) {
    expectedParams.set('zone', zoneId);
    if (blockId) expectedParams.set('block', blockId);
  }
  const hasInvalidParams =
    (rawZone !== null || rawBlock !== null) &&
    params.toString() !== expectedParams.toString();

  return { isAdmin: false, zoneId, blockId, hasInvalidParams };
}

function buildRoomUrl(zoneId: MajorZoneId | null, blockId: string | null): string {
  const url = new URL(window.location.href);
  url.pathname = '/';
  url.search = '';
  if (zoneId) {
    url.searchParams.set('zone', zoneId);
    if (blockId) {
      url.searchParams.set('block', blockId);
    }
  }
  return `${url.pathname}${url.search}`;
}

export function App() {
  const initialRoute = useMemo(() => readInitialRoute(), []);
  const [isAdminRoute, setIsAdminRoute] = useState(initialRoute.isAdmin);
  const [selectedZoneId, setSelectedZoneId] = useState<MajorZoneId | null>(initialRoute.zoneId);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(initialRoute.blockId);
  const [activeTierFilter, setActiveTierFilter] = useState<TicketTierKey | null>(null);

  const [identity, setIdentity] = useState<UserIdentity>(() => getOrCreateIdentity());
  const [nicknameModalOpen, setNicknameModalOpen] = useState(false);
  const [concertInfoTab, setConcertInfoTab] = useState<ConcertInfoTabId | null>(null);
  const [welcomeOpen, setWelcomeOpen] = useState(
    () => !initialRoute.isAdmin && !hasSeenWelcomeNotice()
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [sitePaused, setSitePaused] = useState<boolean>(
    () => Date.now() >= new Date(SITE_PAUSE_DATE_ISO).getTime()
  );

  const appShellRef = useRef<HTMLDivElement | null>(null);
  const selectedZoneRef = useRef<MajorZoneId | null>(selectedZoneId);
  selectedZoneRef.current = selectedZoneId;

  // Check server-side pause status (auto-paused after Dec 19, 2026 ICT or manually paused via /admin)
  useEffect(() => {
    if (isAdminRoute) return;

    const checkLocalClock = () => {
      if (Date.now() >= new Date(SITE_PAUSE_DATE_ISO).getTime()) {
        setSitePaused(true);
      }
    };
    checkLocalClock();
    const clockTimer = window.setInterval(checkLocalClock, 30_000);

    if (isSupabaseConfigured && supabase) {
      void supabase.rpc('get_site_status').then(({ data, error }) => {
        if (!error && data) {
          const status = data as SitePauseStatus;
          setSitePaused(Boolean(status.paused));
        }
      });
    }

    return () => window.clearInterval(clockTimer);
  }, [isAdminRoute]);

  const { activityMap, totalOnline, livePresenceCount, connectionStatus } = useZoneActivity(
    sitePaused ? null : selectedZoneId,
    identity.clientId,
    sitePaused ? null : selectedBlockId,
    !isAdminRoute && !sitePaused
  );

  // Privacy-first anonymous visit tracking (skips /admin route and paused state)
  useVisitTracker(identity.clientId, selectedZoneId, !isAdminRoute && !sitePaused);

  // Clean invalid URL query params on mount
  useEffect(() => {
    if (!initialRoute.isAdmin && initialRoute.hasInvalidParams) {
      const cleanUrl = buildRoomUrl(initialRoute.zoneId, initialRoute.blockId);
      window.history.replaceState(window.history.state, '', cleanUrl);
    }
  }, [initialRoute]);

  // Track mobile breakpoint for scroll lock coordination
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const handleChange = () => setIsMobileViewport(mq.matches);
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const isMobileChatOpen = isMobileViewport && selectedZoneId !== null;
  const isConcertInfoOpen = concertInfoTab !== null;

  // Bulletproof iOS Safari + Android scroll lock while mobile chat sheet or modal is open
  useEffect(() => {
    const shouldLockScroll =
      welcomeOpen || nicknameModalOpen || isConcertInfoOpen || isMobileChatOpen;
    if (!shouldLockScroll) return;

    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPosition = body.style.position;
    const prevBodyTop = body.style.top;
    const prevBodyLeft = body.style.left;
    const prevBodyRight = body.style.right;
    const prevBodyWidth = body.style.width;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = isMobileChatOpen ? '0px' : `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';

    if (isMobileChatOpen) {
      window.scrollTo(0, 0);
    }

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overflow = prevBodyOverflow;
      body.style.position = prevBodyPosition;
      body.style.top = prevBodyTop;
      body.style.left = prevBodyLeft;
      body.style.right = prevBodyRight;
      body.style.width = prevBodyWidth;
      body.style.overscrollBehavior = prevBodyOverscroll;
      window.scrollTo(0, scrollY);
    };
  }, [welcomeOpen, nicknameModalOpen, isConcertInfoOpen, isMobileChatOpen]);

  // Make background shell inert while full-screen modal gate or viewer is open
  useEffect(() => {
    const el = appShellRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (el) {
      el.inert = welcomeOpen || isConcertInfoOpen;
    }
  }, [welcomeOpen, isConcertInfoOpen]);

  // Dynamic document.title per active view/room (Major Zone vs Sub-block)
  useEffect(() => {
    if (isAdminRoute) {
      document.title = 'Admin Moderation | หาเพื่อนไป TATTOO STADIUM';
      return;
    }
    if (selectedZoneId) {
      const zone = ZONE_MAP[selectedZoneId];
      const isMultiBlock = zone.blocks.length > 1;
      if (isMultiBlock && selectedBlockId) {
        document.title = `แชทโซนย่อย ${selectedBlockId} (${zone.name}) | หาเพื่อนไป TATTOO STADIUM`;
      } else if (isMultiBlock) {
        document.title = `แชทโซนใหญ่ ${zone.id} | หาเพื่อนไป TATTOO STADIUM`;
      } else {
        document.title = `แชทโซน ${zone.id} | หาเพื่อนไป TATTOO STADIUM`;
      }
      return;
    }
    document.title = 'หาเพื่อนไป TATTOO STADIUM | กาลครั้ง 6 ราชมังคลากีฬาสถาน';
  }, [isAdminRoute, selectedZoneId, selectedBlockId]);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Handle browser back/forward navigation cleanly
  useEffect(() => {
    const handlePopState = () => {
      const next = readInitialRoute();
      setIsAdminRoute(next.isAdmin);
      setSelectedZoneId(next.zoneId);
      setSelectedBlockId(next.blockId);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Open zone/block: pushState({ fromMap: true }) on null -> zone so mobile Back returns to map
  const handleSelectBlock = useCallback((zoneId: MajorZoneId, blockId: string | null) => {
    const wasOnMap = selectedZoneRef.current === null;
    const nextUrl = buildRoomUrl(zoneId, blockId);
    setSelectedZoneId(zoneId);
    setSelectedBlockId(blockId);

    if (wasOnMap) {
      window.history.pushState({ fromMap: true }, '', nextUrl);
    } else {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
  }, []);

  const handleChangeActiveBlock = useCallback((blockId: string | null) => {
    setSelectedBlockId(blockId);
    const nextUrl = buildRoomUrl(selectedZoneRef.current, blockId);
    window.history.replaceState(window.history.state, '', nextUrl);
  }, []);

  // Close mobile chat: pop pushed map state if opened from map, else clear URL without leaving app
  const handleCloseMobileChat = useCallback(() => {
    const state = window.history.state as { fromMap?: boolean } | null;
    if (state?.fromMap) {
      window.history.back();
      return;
    }
    setSelectedZoneId(null);
    setSelectedBlockId(null);
    window.history.replaceState(null, '', '/');
  }, []);

  const handleOpenNicknameModal = useCallback(() => {
    setNicknameModalOpen(true);
  }, []);

  const handleSaveIdentity = useCallback(
    (nickname: string, avatarColor: string) => {
      setIdentity((prev) => {
        const updated = saveIdentity({ ...prev, nickname, avatarColor });
        pushToast('success', `อัปเดตชื่อเล่นเป็น "${updated.nickname}" แล้ว`);
        return updated;
      });
    },
    [pushToast]
  );

  const handleOpenConcertInfo = useCallback((tab: ConcertInfoTabId) => {
    setConcertInfoTab(tab);
  }, []);

  const handleCloseConcertInfo = useCallback(() => {
    setConcertInfoTab(null);
  }, []);

  const handleAcceptWelcome = useCallback(() => {
    markWelcomeNoticeSeen();
    setWelcomeOpen(false);
  }, []);

  const handleBackFromAdmin = useCallback(() => {
    window.history.pushState(null, '', '/');
    setIsAdminRoute(false);
  }, []);

  // Top 4 active zones for concise desktop empty state (no duplicate 11-zone grid)
  const highlightedZones = useMemo(() => {
    const withScore = MAJOR_ZONES.map((z) => {
      const stats = activityMap[z.id] ?? { onlineCount: 0, messageCount: 0 };
      return {
        zone: z,
        stats,
        score: stats.onlineCount * 10 + stats.messageCount,
      };
    });
    const anyActive = withScore.some((item) => item.score > 0);
    if (!anyActive) {
      return DEFAULT_POPULAR_ZONES.map((id) => ({
        zone: ZONE_MAP[id],
        stats: activityMap[id] ?? { onlineCount: 0, messageCount: 0 },
      }));
    }
    return withScore
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map(({ zone, stats }) => ({ zone, stats }));
  }, [activityMap]);

  if (isAdminRoute) {
    return (
      <Suspense
        fallback={
          <div className="min-h-[100dvh] stadium-bg flex items-center justify-center p-4 text-sm text-slate-300">
            กำลังเปิดหน้าจัดการข้อความ...
          </div>
        }
      >
        <AdminPanel
          onBackToApp={handleBackFromAdmin}
          liveOnlineCount={isSupabaseConfigured ? livePresenceCount : null}
        />
      </Suspense>
    );
  }

  if (sitePaused) {
    return (
      <div className="min-h-[100dvh] stadium-bg relative flex items-center justify-center p-4">
        <div
          className="starfield-layer fixed inset-0 pointer-events-none opacity-50"
          aria-hidden="true"
        />
        <main className="relative z-10 w-full max-w-md rounded-2xl bg-[#0E1729] border border-slate-700/80 shadow-2xl overflow-hidden">
          <div className="grid grid-cols-5 h-[3px]" aria-hidden="true">
            <span className="bg-[#FCD36A]" />
            <span className="bg-[#7EC8E3]" />
            <span className="bg-[#F5A97F]" />
            <span className="bg-[#76C7A3]" />
            <span className="bg-[#D96B6B]" />
          </div>
          <div className="p-6 sm:p-7 space-y-4 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#142038] border border-slate-700/80 flex items-center justify-center">
              <Clock className="w-6 h-6 text-[#FCD36A]" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#FCD36A]">
                กาลครั้ง 6 TATTOO STADIUM ราชมังคลากีฬาสถาน
              </p>
              <h1 className="font-display font-bold text-2xl text-white">
                ปิดพักการใช้งานเว็บไซต์ชั่วคราว
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed pt-1">
                ขอบคุณชาวนัวทุกคนที่แวะมาหาเพื่อนไปคอนเสิร์ตด้วยกันในวันเสาร์ที่ 19 ธันวาคม 2569 หวังว่าทุกคนจะสนุกและมีความสุขกับโชว์ที่ราชมังฯ ครับ
              </p>
            </div>
            <div className="pt-3 border-t border-slate-800/90 text-xs text-slate-400 space-y-1">
              <p>เว็บไซต์หลักปิดพักการใช้งานหลังจบงานคอนเสิร์ต</p>
              <p>เว็บแฟนเมด ไม่ใช่เว็บไซต์ทางการของผู้จัดงาน</p>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] stadium-bg relative flex flex-col">
      {/* Subtle Starfield Overlay */}
      <div
        className="starfield-layer fixed inset-0 pointer-events-none opacity-50"
        aria-hidden="true"
      />

      <div
        ref={appShellRef}
        aria-hidden={welcomeOpen || isConcertInfoOpen || undefined}
        className="relative z-10 flex flex-col min-h-[100dvh]"
      >
        {!isMobileChatOpen && (
          <Header
            identity={identity}
            totalOnline={totalOnline}
            isDemoMode={!isSupabaseConfigured}
            connectionStatus={connectionStatus}
            onOpenNicknameModal={handleOpenNicknameModal}
          />
        )}

        {/* Main Responsive Layout: Mobile Stacked / Desktop Split-Screen */}
        <main
          className={
            isMobileChatOpen
              ? 'flex-1 w-full'
              : 'flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 py-3 sm:py-4'
          }
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Column: Quick Search + Custom SVG Stadium Map (hidden on mobile while chat is open so it never peeks behind) */}
            <div className={isMobileChatOpen ? 'hidden lg:block lg:col-span-7 space-y-3' : 'lg:col-span-7 space-y-3'}>
              <QuickZonePicker
                selectedZoneId={selectedZoneId}
                selectedBlockId={selectedBlockId}
                activeTierFilter={activeTierFilter}
                activityMap={activityMap}
                onSelectBlock={handleSelectBlock}
              />

              <StadiumMap
                selectedZoneId={selectedZoneId}
                selectedBlockId={selectedBlockId}
                activeTierFilter={activeTierFilter}
                activityMap={activityMap}
                onSelectBlock={handleSelectBlock}
                onToggleTierFilter={setActiveTierFilter}
                onOpenConcertInfo={handleOpenConcertInfo}
              />

              <GlobalFeed onSelectBlock={handleSelectBlock} onToast={pushToast} />
            </div>

            {/* Right Column: Chat Room (Desktop docked / Mobile full-screen sheet) */}
            <div className="lg:col-span-5 xl:col-span-5 lg:sticky lg:top-[80px]">
              {selectedZoneId ? (
                <ZoneChat
                  zoneId={selectedZoneId}
                  activeBlockId={selectedBlockId}
                  identity={identity}
                  onChangeActiveBlock={handleChangeActiveBlock}
                  onCloseMobile={handleCloseMobileChat}
                  onOpenNicknameModal={handleOpenNicknameModal}
                  onToast={pushToast}
                />
              ) : (
                /* Focused Desktop Empty State */
                <div className="hidden lg:flex flex-col justify-between surface-panel rounded-2xl p-6 min-h-[480px] h-[calc(100dvh-168px)] max-h-[760px]">
                  <div className="flex-1 flex flex-col justify-center space-y-6 max-w-md mx-auto w-full">
                    <div className="space-y-2">
                      <div className="inline-flex items-center gap-2 text-[#FCD36A]">
                        <MapPin className="w-5 h-5 shrink-0" aria-hidden="true" />
                        <span className="text-xs font-semibold">
                          ราชมังคลากีฬาสถาน
                        </span>
                      </div>
                      <h2 className="font-display font-bold text-2xl text-white">
                        เลือกโซนบนผังเพื่อเริ่มคุย
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        แตะป้ายโซนใหญ่บนผังเพื่อเข้าห้องรวม หรือแตะบล็อกย่อยเพื่อเข้าห้องเฉพาะบล็อก เช่น{' '}
                        <span className="text-[#76C7A3] font-semibold">W2J</span>,{' '}
                        <span className="text-[#FCD36A] font-semibold">A1</span>,{' '}
                        <span className="text-[#F5A97F] font-semibold">E1C</span>
                      </p>
                    </div>

                    {/* Top 4 Active / Popular Zones */}
                    <div className="space-y-2.5">
                      <p className="text-xs font-medium text-slate-400">ห้องโซนที่กำลังคึกคัก</p>
                      <div className="grid grid-cols-2 gap-2">
                        {highlightedZones.map(({ zone, stats }) => (
                          <button
                            key={zone.id}
                            type="button"
                            onClick={() =>
                              handleSelectBlock(
                                zone.id,
                                zone.blocks.length === 1 ? zone.blocks[0] : null
                              )
                            }
                            className="min-h-[56px] px-3 py-2.5 rounded-xl bg-[#09101E] hover:bg-[#142038] border border-slate-800 hover:border-slate-600 transition flex items-center justify-between gap-2 text-left active:scale-[0.98]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-1.5 h-6 rounded-[2px] shrink-0"
                                style={{ backgroundColor: zone.color }}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <div className="font-display font-bold text-sm text-white">
                                  {zone.name}
                                </div>
                                <div className="text-[11px] text-slate-400 tabular-nums">
                                  {zone.price.toLocaleString()}.-
                                </div>
                              </div>
                            </div>

                            <span className="text-xs text-slate-400 inline-flex items-center gap-1 tabular-nums shrink-0">
                              {stats.onlineCount > 0 ? (
                                <>
                                  <Users className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                                  <span className="text-emerald-300 font-medium">
                                    {stats.onlineCount}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{stats.messageCount}</span>
                                </>
                              )}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-800/90 space-y-2 text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                      <span>ห้ามซื้อ-ขายบัตรหรือโอนเงินผ่านแชท มีระบบบล็อกลิงก์และรายงานสแปม</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#FCD36A] shrink-0" aria-hidden="true" />
                      <span>เว็บไซต์หลักจะปิดพักการใช้งานหลังจบคอนเสิร์ตวันที่ {CHAT_EXPIRY_TEXT}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Subtle Legal & Fan-made Footer (hidden on mobile while full-screen chat is open) */}
        {!isMobileChatOpen && (
          <footer className="mt-auto border-t border-slate-800/90 bg-[#09101E]/95 px-4 py-3 text-center text-xs text-slate-400 space-y-1">
            <p className="font-medium text-slate-300">
              เว็บแฟนเมดสำหรับแฟนเพลง ไม่ใช่เว็บไซต์ทางการของผู้จัดงาน กาลครั้ง 6 TATTOO STADIUM (19 ธ.ค. 2569)
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <span>ห้ามซื้อ-ขายบัตร ปิดพักเว็บหลักหลังจบงานวันที่ {CHAT_EXPIRY_TEXT}</span>
              <button
                type="button"
                onClick={() => setWelcomeOpen(true)}
                className="text-[#FCD36A] hover:underline font-medium"
              >
                กติกาการใช้งาน
              </button>
            </div>
          </footer>
        )}
      </div>

      {/* Modals & Toasts */}
      <NicknameModal
        open={nicknameModalOpen}
        identity={identity}
        onSave={handleSaveIdentity}
        onClose={() => setNicknameModalOpen(false)}
      />

      <WelcomeModal open={welcomeOpen} onAccept={handleAcceptWelcome} />

      <ConcertInfoModal
        activeTab={concertInfoTab}
        onChangeTab={handleOpenConcertInfo}
        onClose={handleCloseConcertInfo}
      />

      <ToastContainer toasts={toasts} />
    </div>
  );
}

export default App;
