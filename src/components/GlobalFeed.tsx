import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  IdCard,
  MessageSquare,
  RefreshCw,
} from 'lucide-react';
import { ALL_ZONE_IDS, ZONE_MAP } from '../data/stadiumData';
import { GlobalFeedTab, useGlobalFeed } from '../hooks/useGlobalFeed';
import { formatThaiRelativeTime } from '../lib/safety';
import { MajorZoneId, ToastMessage } from '../types';
import { BuddyContactBar } from './BuddyContactBar';
import { ConcertAvatar } from './ConcertAvatar';

interface GlobalFeedProps {
  onSelectBlock: (zoneId: MajorZoneId, blockId: string | null) => void;
  onToast: (type: ToastMessage['type'], text: string) => void;
}

export const GlobalFeed: React.FC<GlobalFeedProps> = React.memo(({ onSelectBlock, onToast }) => {
  const [activeTab, setActiveTab] = useState<GlobalFeedTab>('all');
  const [zoneFilter, setZoneFilter] = useState<MajorZoneId | 'ALL'>('ALL');
  const [, setTimeTick] = useState(0);

  const { items, buddyCardTotal, loading, loadingMore, loadError, hasMore, loadMore, retry } =
    useGlobalFeed({
      tab: activeTab,
      zoneFilter,
    });

  // Refresh relative Thai timestamps ("5 นาทีที่แล้ว") once per minute
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTimeTick((n) => n + 1);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <section
      aria-label="ฟีดหาเพื่อนล่าสุดทุกโซน"
      className="bg-[#131C2E] border border-white/[0.06] rounded-3xl overflow-hidden"
    >
      {/* Compact Borderless Sticky-Friendly Filter Header */}
      <div className="px-3.5 sm:px-4 pt-3.5 pb-3 border-b border-white/[0.06] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base sm:text-lg text-white">
              ฟีดหาเพื่อนล่าสุดทุกโซน
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400">
              อัปเดตสดทั้ง 11 โซน คัดลอกคอนแทคหรือกดเข้าห้องโซนได้ทันที
            </p>
          </div>

          <button
            type="button"
            onClick={retry}
            disabled={loading}
            aria-label="รีเฟรชฟีดล่าสุด"
            title="รีเฟรชฟีดล่าสุด"
            className="w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-slate-200 transition active:scale-95 disabled:opacity-50 shrink-0"
          >
            <RefreshCw
              className={`w-4 h-4 motion-reduce:animate-none ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Borderless Segmented Mode Toggle */}
        <div
          role="tablist"
          aria-label="ตัวกรองประเภทฟีด"
          className="inline-flex items-center p-0.5 rounded-full bg-white/[0.05] max-w-full"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'all'}
            onClick={() => setActiveTab('all')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold transition ${
              activeTab === 'all'
                ? 'bg-white/[0.14] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>ทั้งหมด</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'buddy_cards'}
            onClick={() => setActiveTab('buddy_cards')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold transition tabular-nums ${
              activeTab === 'buddy_cards'
                ? 'bg-[#FCD36A] text-[#0B1221] font-bold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <IdCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>การ์ดฝากคอนแทค</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === 'buddy_cards'
                  ? 'bg-[#0B1221]/15 text-[#0B1221]'
                  : 'bg-[#FCD36A]/15 text-[#FCD36A]'
              }`}
            >
              {buddyCardTotal}
            </span>
          </button>
        </div>

        {/* Scrollable Borderless Zone Filter Pills */}
        <div
          role="group"
          aria-label="กรองฟีดตามโซน"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar touch-pan-x pb-0.5"
        >
          <button
            type="button"
            aria-pressed={zoneFilter === 'ALL'}
            onClick={() => setZoneFilter('ALL')}
            className={`min-h-[32px] shrink-0 px-3 py-1 rounded-full text-xs font-semibold transition ${
              zoneFilter === 'ALL'
                ? 'bg-white/[0.15] text-white'
                : 'bg-white/[0.05] text-slate-400 hover:text-slate-200 hover:bg-white/[0.09]'
            }`}
          >
            ทุกโซน
          </button>

          {ALL_ZONE_IDS.map((zId) => {
            const zCfg = ZONE_MAP[zId];
            const isSelected = zoneFilter === zId;
            return (
              <button
                key={zId}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setZoneFilter(isSelected ? 'ALL' : zId)}
                className={`min-h-[32px] shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-display font-bold transition active:scale-95 ${
                  isSelected
                    ? ''
                    : 'bg-white/[0.05] text-slate-200 hover:bg-white/[0.1]'
                }`}
                style={
                  isSelected
                    ? { backgroundColor: zCfg.color, color: zCfg.textColor }
                    : undefined
                }
              >
                {!isSelected && (
                  <span
                    className="w-1.5 h-3.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: zCfg.color }}
                    aria-hidden="true"
                  />
                )}
                <span>{zId}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feed Cards (Soft Borderless Surfaces) */}
      <div className="p-3 sm:p-4 space-y-2.5 bg-[#0B1221]/55">
        {loading ? (
          <div role="status" aria-busy="true" aria-label="กำลังโหลดฟีดล่าสุด" className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="rounded-2xl bg-[#162033] p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="w-12 h-5 rounded-full bg-slate-800 animate-pulse motion-reduce:animate-none" />
                  <div className="w-28 h-4 rounded-full bg-slate-800 animate-pulse motion-reduce:animate-none" />
                </div>
                <div className="h-4 w-4/5 rounded-full bg-slate-800/80 animate-pulse motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        ) : loadError ? (
          <div role="alert" className="py-8 text-center space-y-3">
            <div className="inline-flex items-center gap-2 text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <p className="text-sm font-semibold text-white">{loadError}</p>
            </div>
            <div>
              <button
                type="button"
                onClick={retry}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#FCD36A] text-[#0B1221] font-display font-bold text-xs hover:brightness-105 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                ลองโหลดใหม่
              </button>
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="py-9 text-center space-y-2 px-3">
            <p className="font-display font-semibold text-sm text-white">
              {activeTab === 'buddy_cards'
                ? 'ยังไม่มีการ์ดฝากคอนแทคในโซนที่เลือก'
                : 'ยังไม่มีข้อความในโซนที่เลือก'}
            </p>
            <p className="text-xs text-slate-400">
              ลองดูทุกโซน หรือเข้าห้องโซนของคุณเพื่อแปะการ์ดหาเพื่อนคนแรกได้เลย
            </p>
            {zoneFilter !== 'ALL' && (
              <div className="pt-1 flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    onSelectBlock(
                      zoneFilter,
                      ZONE_MAP[zoneFilter].blocks.length === 1
                        ? ZONE_MAP[zoneFilter].blocks[0]
                        : null
                    )
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-display font-bold text-xs transition hover:brightness-105"
                  style={{
                    backgroundColor: ZONE_MAP[zoneFilter].color,
                    color: ZONE_MAP[zoneFilter].textColor,
                  }}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>เข้าห้องโซน {zoneFilter}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setZoneFilter('ALL')}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-xs font-medium text-slate-200 hover:text-white transition"
                >
                  ดูทุกโซน
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-2.5">
              {items.map((msg) => {
                const zoneCfg = ZONE_MAP[msg.zone_id];
                const isBuddyCard =
                  msg.message_type === 'buddy_card' &&
                  Boolean(msg.contact_platform) &&
                  Boolean(msg.contact_handle);
                const zoneBadgeText =
                  msg.sub_block && msg.sub_block !== msg.zone_id
                    ? `${msg.zone_id} / ${msg.sub_block}`
                    : msg.zone_id;
                const targetBlock =
                  zoneCfg.blocks.length === 1 ? zoneCfg.blocks[0] : msg.sub_block;

                return (
                  <article
                    key={msg.id}
                    className={`rounded-2xl overflow-hidden transition ${
                      isBuddyCard
                        ? 'bg-[#18243A] shadow-sm'
                        : 'bg-[#162033] hover:bg-[#192439]'
                    }`}
                  >
                    {isBuddyCard && (
                      <div
                        className="h-[2.5px]"
                        style={{ backgroundColor: zoneCfg.color }}
                        aria-hidden="true"
                      />
                    )}

                    <div className="p-3.5">
                      {/* Row Header: Zone Pill, ConcertAvatar, Nickname, Relative Time, Enter Room CTA */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                          <span
                            className="px-2 py-0.5 rounded-full font-display font-bold text-[11px] shrink-0"
                            style={{
                              backgroundColor: zoneCfg.color,
                              color: zoneCfg.textColor,
                            }}
                          >
                            {zoneBadgeText}
                          </span>

                          <ConcertAvatar
                            seed={msg.client_id}
                            color={msg.avatar_color || zoneCfg.color}
                            size="xs"
                          />

                          <span className="text-xs font-semibold text-white truncate max-w-[160px] sm:max-w-[220px]">
                            {msg.nickname}
                          </span>

                          {isBuddyCard && (
                            <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-[10px] font-medium text-slate-200 shrink-0">
                              หาเพื่อนร่วมโซน
                            </span>
                          )}

                          <span className="text-[11px] text-slate-400/85 tabular-nums shrink-0">
                            {formatThaiRelativeTime(msg.created_at)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelectBlock(msg.zone_id, targetBlock)}
                          className="min-h-[30px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.07] hover:bg-white/[0.13] text-[11px] font-semibold text-slate-100 transition active:scale-95 shrink-0"
                        >
                          <MessageSquare className="w-3 h-3 text-[#FCD36A] shrink-0" aria-hidden="true" />
                          <span>เข้าห้องโซนนี้</span>
                        </button>
                      </div>

                      {/* Content */}
                      <p className="mt-2 text-sm text-slate-100 leading-relaxed break-words whitespace-pre-wrap">
                        {msg.content}
                      </p>

                      {/* 1-Click Buddy Contact Bar */}
                      {isBuddyCard && msg.contact_platform && msg.contact_handle && (
                        <BuddyContactBar
                          platform={msg.contact_platform}
                          handle={msg.contact_handle}
                          accentColor={zoneCfg.color}
                          compact
                          onCopied={(text) => onToast('success', text)}
                        />
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {hasMore && (
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.13] text-xs font-semibold text-slate-100 transition active:scale-95 disabled:opacity-50"
                >
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  <span>{loadingMore ? 'กำลังโหลดเพิ่มเติม...' : 'โหลดเพิ่มเติม'}</span>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
});

GlobalFeed.displayName = 'GlobalFeed';
