import React, { useEffect, useRef } from 'react';
import { Clock, EyeOff, ShieldAlert, Users } from 'lucide-react';

interface WelcomeModalProps {
  open: boolean;
  onAccept: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({ open, onAccept }) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const acceptBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        acceptBtnRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] bg-[#070C17]/90 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="entry-gate-title"
        aria-describedby="entry-gate-desc"
        tabIndex={-1}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#131C2E] border border-white/[0.08] shadow-2xl overflow-hidden animate-fade-in motion-reduce:animate-none sm:my-auto max-h-[94dvh] flex flex-col"
      >
        {/* Mobile Grab Handle */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        {/* 3px 5-tier concert wristband stripe */}
        <div className="grid grid-cols-5 h-[3px] shrink-0" aria-hidden="true">
          <span className="bg-[#FCD36A]" />
          <span className="bg-[#7EC8E3]" />
          <span className="bg-[#F5A97F]" />
          <span className="bg-[#76C7A3]" />
          <span className="bg-[#D96B6B]" />
        </div>

        <div className="p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-6 space-y-5 overflow-y-auto custom-scrollbar">
          {/* Header */}
          <div>
            <p className="text-xs font-medium text-[#FCD36A]">
              Fan-made Web App กาลครั้ง 6 ราชมังคลากีฬาสถาน
            </p>
            <h2
              id="entry-gate-title"
              className="font-display font-bold text-2xl text-white mt-1 leading-tight"
            >
              ก่อนเข้าหาเพื่อนไป TATTOO STADIUM
            </h2>
            <p
              id="entry-gate-desc"
              className="text-sm text-slate-300 leading-relaxed mt-1.5"
            >
              ไปคอนฯ คนเดียวไม่ต้องเหงา แวะทักเพื่อนโซนเดียวกันไว้ก่อนได้เลย ขอฝากกติกาสั้นๆ 4 ข้อนะ
            </p>
          </div>

          {/* 4 Mandatory Rules — flat softly divided list */}
          <ul className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
            <li className="py-3 flex items-start gap-3">
              <Users className="w-4 h-4 text-[#7EC8E3] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5 text-sm leading-relaxed">
                <p className="font-semibold text-white">เว็บแฟนเมด ไม่ใช่ของผู้จัดงาน</p>
                <p className="text-xs sm:text-sm text-slate-300">
                  แฟนเพลงทำกันเองเพื่อชวนคุยหาเพื่อนไปราชมังฯ ไม่เกี่ยวข้องกับวง ค่าย หรือผู้จัดคอนเสิร์ต
                </p>
              </div>
            </li>

            <li className="py-3 flex items-start gap-3">
              <EyeOff className="w-4 h-4 text-[#76C7A3] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5 text-sm leading-relaxed">
                <p className="font-semibold text-white">ไม่ต้องล็อกอิน ไม่เก็บชื่อจริงและข้อมูลส่วนตัว</p>
                <p className="text-xs sm:text-sm text-slate-300">
                  สุ่มชื่อเล่นเข้าคุยได้ทันที ไม่ต้องสมัครสมาชิก ไม่เก็บชื่อจริง อีเมล หรือข้อมูลระบุตัวตน
                </p>
              </div>
            </li>

            <li className="py-3 flex items-start gap-3">
              <ShieldAlert className="w-4 h-4 text-[#D96B6B] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5 text-sm leading-relaxed">
                <p className="font-semibold text-white">ห้ามซื้อ-ขายบัตรทุกกรณี</p>
                <p className="text-xs sm:text-sm text-slate-300">
                  งดโพสต์ขาย ปล่อย แลกบัตร หรือโอนเงินผ่านแชทเด็ดขาด ระวังมิจฉาชีพ ระบบบล็อกลิงก์อัตโนมัติ
                </p>
              </div>
            </li>

            <li className="py-3 flex items-start gap-3">
              <Clock className="w-4 h-4 text-[#FCD36A] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5 text-sm leading-relaxed">
                <p className="font-semibold text-white">ปิดพักเว็บหลักหลังจบคอนเสิร์ต 19 ธ.ค. 2569</p>
                <p className="text-xs sm:text-sm text-slate-300">
                  เว็บนี้เปิดใช้งานเฉพาะช่วงก่อนและวันงานคอนเสิร์ต หลังจบวันที่ 19 ธันวาคม 2569 จะปิดพักหน้าเว็บหลักชั่วคราว
                </p>
              </div>
            </li>
          </ul>

          {/* Mandatory Primary CTA */}
          <button
            ref={acceptBtnRef}
            type="button"
            onClick={onAccept}
            className="w-full min-h-[48px] px-5 py-3 rounded-full bg-[#FCD36A] text-[#0B1221] font-display font-bold text-base hover:brightness-105 active:scale-[0.99] transition"
          >
            ตกลง / เริ่มใช้งาน
          </button>
        </div>
      </div>
    </div>
  );
};
