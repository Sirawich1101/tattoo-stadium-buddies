import React, { useEffect, useState } from 'react';
import { Calendar, Edit3, RefreshCw, Users, WifiOff } from 'lucide-react';
import { CONCERT_DATE_ISO } from '../data/stadiumData';
import { ConnectionStatus, UserIdentity } from '../types';
import { ConcertAvatar } from './ConcertAvatar';

interface HeaderProps {
  identity: UserIdentity;
  totalOnline: number;
  isDemoMode: boolean;
  connectionStatus?: ConnectionStatus;
  onOpenNicknameModal: () => void;
}

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isConcertDay: boolean;
  isPast: boolean;
}

function calculateCountdown(): CountdownParts {
  const target = new Date(CONCERT_DATE_ISO).getTime();
  const now = Date.now();
  const diff = target - now;

  if (diff <= 0) {
    const dayAfter = target + 6 * 60 * 60 * 1000;
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      isConcertDay: now <= dayAfter,
      isPast: now > dayAfter,
    };
  }

  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  return { days, hours, minutes, seconds, isConcertDay: false, isPast: false };
}

export const Header: React.FC<HeaderProps> = React.memo(
  ({ identity, totalOnline, isDemoMode, connectionStatus = 'connected', onOpenNicknameModal }) => {
    const [countdown, setCountdown] = useState<CountdownParts>(calculateCountdown);

    useEffect(() => {
      const timer = window.setInterval(() => {
        setCountdown(calculateCountdown());
      }, 1000);
      return () => window.clearInterval(timer);
    }, []);

    return (
      <header className="sticky top-0 z-30 bg-[#0B1221]/90 backdrop-blur-md border-b border-white/[0.06] pt-[env(safe-area-inset-top)]">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5 h-14 flex items-center justify-between gap-2">
          {/* Left: Compact Rajamangala oval mark + clean title */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                className="w-5 h-5 sm:w-[22px] sm:h-[22px] shrink-0"
                aria-hidden="true"
              >
                <ellipse cx="12" cy="12" rx="8.5" ry="10" stroke="#94A3B8" strokeWidth="1.5" />
                <ellipse cx="12" cy="12.5" rx="4.5" ry="5.5" stroke="#475569" strokeWidth="1" />
                <path
                  d="M8.5 5.6C9.5 4.8 10.7 4.4 12 4.4C13.3 4.4 14.5 4.8 15.5 5.6"
                  stroke="#FCD36A"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
              <h1 className="font-display font-bold text-[15px] sm:text-lg tracking-tight text-slate-50 truncate">
                หาเพื่อนไป TATTOO STADIUM
              </h1>
            </div>

            <div className="flex items-center gap-1.5 min-w-0 mt-0.5">
              <span className="text-[11px] text-slate-400 truncate">
                Fan-made Web App ไม่ใช่เว็บไซต์ทางการของผู้จัดงาน
              </span>
              {isDemoMode && (
                <span className="shrink-0 px-1.5 py-px rounded-full bg-sky-500/15 text-[10px] font-medium text-sky-300">
                  Preview
                </span>
              )}
              {!isDemoMode && connectionStatus === 'offline' && (
                <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-px rounded-full bg-rose-500/15 text-[10px] font-medium text-rose-300">
                  <WifiOff className="w-3 h-3" aria-hidden="true" />
                  ออฟไลน์
                </span>
              )}
              {!isDemoMode && connectionStatus === 'reconnecting' && (
                <span className="shrink-0 inline-flex items-center gap-1 px-1.5 py-px rounded-full bg-amber-500/15 text-[10px] font-medium text-amber-300">
                  <RefreshCw
                    className="w-3 h-3 animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  เชื่อมต่อใหม่
                </span>
              )}
            </div>
          </div>

          {/* Right: Soft Borderless Countdown, Live Online Count & Profile Pill */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Desktop Countdown Pill */}
            <div
              className="hidden md:flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/[0.05] text-xs tabular-nums"
              title="นับถอยหลังสู่วันเสาร์ที่ 19 ธันวาคม 2569 ราชมังคลากีฬาสถาน"
            >
              <Calendar className="w-3.5 h-3.5 text-[#FCD36A] shrink-0" aria-hidden="true" />
              {countdown.isPast ? (
                <span className="font-semibold text-slate-300">จบคอนเสิร์ตแล้ว</span>
              ) : countdown.isConcertDay ? (
                <span className="font-bold text-[#FCD36A]">วันนี้วันคอนเสิร์ต</span>
              ) : (
                <div className="flex items-center gap-1 font-display font-bold">
                  <span className="text-slate-400 font-sans font-normal text-[11px] mr-0.5">
                    19 ธ.ค. 69
                  </span>
                  <span className="text-[#FCD36A]">{countdown.days}</span>
                  <span className="text-slate-400 font-sans text-[11px] font-normal">วัน</span>
                  <span className="text-slate-100">{String(countdown.hours).padStart(2, '0')}</span>
                  <span className="text-slate-500">:</span>
                  <span className="text-slate-100">{String(countdown.minutes).padStart(2, '0')}</span>
                  <span className="text-slate-500">:</span>
                  <span className="text-slate-300">{String(countdown.seconds).padStart(2, '0')}</span>
                </div>
              )}
            </div>

            {/* Mobile Compact Countdown Pill */}
            <div
              className="flex md:hidden items-center gap-1 h-8 px-2.5 rounded-full bg-white/[0.06] text-[11px] font-display font-bold tabular-nums whitespace-nowrap"
              title="นับถอยหลังสู่วันเสาร์ที่ 19 ธันวาคม 2569"
            >
              <Calendar className="w-3 h-3 text-[#FCD36A] shrink-0" aria-hidden="true" />
              {countdown.isPast ? (
                <span className="text-slate-300">จบแล้ว</span>
              ) : countdown.isConcertDay ? (
                <span className="text-[#FCD36A]">วันนี้</span>
              ) : (
                <span className="text-[#FCD36A]">อีก {countdown.days} วัน</span>
              )}
            </div>

            {/* Live Online Users Pill */}
            <div
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-full bg-white/[0.05] text-xs font-semibold text-emerald-300 tabular-nums"
              title="จำนวนผู้ใช้งานที่กำลังออนไลน์"
            >
              <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{totalOnline}</span>
            </div>

            {/* Soft Borderless Profile / Edit Nickname Pill */}
            <button
              type="button"
              onClick={onOpenNicknameModal}
              aria-label={`เปลี่ยนชื่อเล่น ปัจจุบันคือ ${identity.nickname}`}
              title={`เปลี่ยนชื่อเล่น (${identity.nickname})`}
              className="min-h-[36px] inline-flex items-center gap-1.5 sm:gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-slate-100 transition active:scale-95 sm:max-w-[184px]"
            >
              <ConcertAvatar seed={identity.clientId} color={identity.avatarColor} size="xs" />
              <span className="hidden sm:inline truncate">{identity.nickname}</span>
              <Edit3 className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
    );
  }
);

Header.displayName = 'Header';
