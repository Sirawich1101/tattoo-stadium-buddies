import React, { useEffect, useRef, useState } from 'react';
import { Clock, IdCard, Send, X } from 'lucide-react';
import { ZONE_MAP } from '../data/stadiumData';
import {
  formatContactDisplay,
  MAX_BUDDY_NOTE_LENGTH,
  sanitizeContactHandle,
  validateBuddyCardNote,
  validateContactHandle,
} from '../lib/safety';
import { BuddyCardInput, ContactPlatform, MajorZoneId } from '../types';
import { PlatformIcon } from './BuddyContactBar';

interface BuddyCardModalProps {
  open: boolean;
  zoneId: MajorZoneId;
  initialSubBlock: string | null;
  cooldown: number;
  sending: boolean;
  onSubmit: (payload: BuddyCardInput) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const PLATFORM_OPTIONS: Array<{
  id: ContactPlatform;
  label: string;
  placeholder: string;
}> = [
  { id: 'instagram', label: 'Instagram', placeholder: '@username' },
  { id: 'x', label: 'X (Twitter)', placeholder: '@username' },
  { id: 'line', label: 'LINE ID', placeholder: 'line_id' },
];

export const BuddyCardModal: React.FC<BuddyCardModalProps> = ({
  open,
  zoneId,
  initialSubBlock,
  cooldown,
  sending,
  onSubmit,
  onClose,
}) => {
  const zone = ZONE_MAP[zoneId];
  const isMultiBlock = zone.blocks.length > 1;

  const [selectedSubBlock, setSelectedSubBlock] = useState<string>(
    isMultiBlock ? initialSubBlock ?? '' : zone.blocks[0]
  );
  const [platform, setPlatform] = useState<ContactPlatform>('instagram');
  const [handleInput, setHandleInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const handleInputRef = useRef<HTMLInputElement | null>(null);

  // Sync default sub-block whenever modal opens or room changes
  useEffect(() => {
    if (!open) return;
    setSelectedSubBlock(isMultiBlock ? initialSubBlock ?? '' : zone.blocks[0]);
    setErrorMsg('');
  }, [open, zoneId, initialSubBlock, isMultiBlock, zone.blocks]);

  // Escape key + Tab focus trap + focus restore
  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      handleInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab') {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const activePlatformMeta =
    PLATFORM_OPTIONS.find((opt) => opt.id === platform) ?? PLATFORM_OPTIONS[0];
  const cleanedPreview = sanitizeContactHandle(handleInput);
  const remainingNoteChars = MAX_BUDDY_NOTE_LENGTH - noteInput.length;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || cooldown > 0) return;

    const handleCheck = validateContactHandle(handleInput);
    if (!handleCheck.valid) {
      setErrorMsg(handleCheck.error || 'กรุณาตรวจสอบ Username / ID');
      return;
    }

    const noteCheck = validateBuddyCardNote(noteInput);
    if (!noteCheck.valid) {
      setErrorMsg(noteCheck.error || 'กรุณาตรวจสอบข้อความแนะนำตัว');
      return;
    }

    setErrorMsg('');
    const result = await onSubmit({
      contactPlatform: platform,
      contactHandle: handleCheck.cleaned,
      note: noteCheck.cleaned,
      subBlock: isMultiBlock ? (selectedSubBlock || null) : zone.blocks[0],
    });

    if (!result.ok) {
      setErrorMsg(result.error || 'ไม่สามารถแปะการ์ดได้ กรุณาลองใหม่อีกครั้ง');
      return;
    }

    setHandleInput('');
    setNoteInput('');
    setErrorMsg('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center sm:p-4 touch-auto">
      <button
        type="button"
        tabIndex={-1}
        aria-label="ปิดหน้าต่างแปะการ์ดหาเพื่อน"
        onClick={onClose}
        className="fixed inset-0 bg-black/75 backdrop-blur-sm cursor-default"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="buddy-card-modal-title"
        tabIndex={-1}
        className="relative z-10 w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#0E1729] border border-slate-700/80 shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col animate-fade-in motion-reduce:animate-none"
      >
        {/* Zone Tier Accent Top Bar */}
        <div className="h-[3px] shrink-0" style={{ backgroundColor: zone.color }} aria-hidden="true" />

        {/* Modal Header */}
        <div className="px-4 py-3 border-b border-slate-800/90 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <IdCard className="w-4 h-4 shrink-0" style={{ color: zone.color }} aria-hidden="true" />
            <h3
              id="buddy-card-modal-title"
              className="font-display font-bold text-base text-white truncate"
            >
              แปะการ์ดหาเพื่อน ({zone.name})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleFormSubmit}
          className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3.5 overflow-y-auto custom-scrollbar"
        >
          {/* 1. Sub-block Selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="buddy-card-subblock"
              className="text-xs font-medium text-slate-300 block"
            >
              โซน / บล็อกที่นั่งของคุณ
            </label>
            {isMultiBlock ? (
              <select
                id="buddy-card-subblock"
                value={selectedSubBlock}
                onChange={(e) => setSelectedSubBlock(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-sm font-medium text-white focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50"
              >
                <option value="">ห้องรวมโซนใหญ่ {zone.id} (ทุกบล็อกในโซน)</option>
                {zone.blocks.map((blk) => (
                  <option key={blk} value={blk}>
                    บล็อก {blk} (โซน {zone.id})
                  </option>
                ))}
              </select>
            ) : (
              <div
                id="buddy-card-subblock"
                className="min-h-[40px] px-3 py-2 rounded-xl bg-[#09101E] border border-slate-800 flex items-center justify-between text-xs text-slate-200"
              >
                <span className="font-semibold">{zone.thaiLabel}</span>
                <span
                  className="px-2 py-0.5 rounded-md font-display font-bold text-[11px]"
                  style={{ backgroundColor: zone.color, color: zone.textColor }}
                >
                  {zone.id}
                </span>
              </div>
            )}
          </div>

          {/* 2. Contact Platform Segmented Selector */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300 block">
              ช่องทางติดต่อที่สะดวก
            </span>
            <div
              role="radiogroup"
              aria-label="เลือกช่องทางติดต่อ"
              className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#09101E] border border-slate-800"
            >
              {PLATFORM_OPTIONS.map((opt) => {
                const isSelected = platform === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setPlatform(opt.id);
                      if (errorMsg) setErrorMsg('');
                    }}
                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                      isSelected
                        ? 'bg-[#142038] text-white border border-slate-600 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                    style={
                      isSelected
                        ? { borderColor: zone.color, color: '#FFFFFF' }
                        : undefined
                    }
                  >
                    <PlatformIcon platform={opt.id} className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Username / ID Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="buddy-card-handle"
                className="text-xs font-medium text-slate-300"
              >
                Username / ID ({activePlatformMeta.label})
              </label>
              {cleanedPreview && (
                <span className="text-[11px] text-slate-400 truncate max-w-[55%]">
                  แสดงเป็น {formatContactDisplay(platform, cleanedPreview)}
                </span>
              )}
            </div>
            <input
              ref={handleInputRef}
              id="buddy-card-handle"
              type="text"
              maxLength={40}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={handleInput}
              onChange={(e) => {
                setHandleInput(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder={activePlatformMeta.placeholder}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-sm text-white placeholder:text-slate-500/75 focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50 transition"
            />
            <p className="text-[11px] text-slate-400">
              ใส่เฉพาะชื่อบัญชี เช่น <span className="text-slate-300">tattoo_fan99</span> (ไม่ต้องใส่ลิงก์ ระบบตัด @ หน้าชื่อให้อัตโนมัติ)
            </p>
          </div>

          {/* 4. Short Note Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="buddy-card-note"
                className="text-xs font-medium text-slate-300"
              >
                ข้อความสั้นๆ ถึงเพื่อนร่วมโซน
              </label>
              <span
                className={`text-[11px] tabular-nums ${
                  remainingNoteChars <= 25 ? 'text-amber-300 font-semibold' : 'text-slate-400'
                }`}
              >
                {noteInput.length}/{MAX_BUDDY_NOTE_LENGTH}
              </span>
            </div>
            <textarea
              id="buddy-card-note"
              rows={3}
              maxLength={MAX_BUDDY_NOTE_LENGTH}
              value={noteInput}
              onChange={(e) => {
                setNoteInput(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="ไปคนเดียว หาเพื่อนยืนรอเข้างานครับ / ถึงสนามประมาณ 16.00 น."
              className="w-full resize-none px-3.5 py-2.5 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-sm text-white placeholder:text-slate-500/75 focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50 transition"
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-xs text-rose-200 bg-rose-950/80 border border-rose-500/40 rounded-xl px-3 py-2 leading-snug"
            >
              {errorMsg}
            </p>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={sending || cooldown > 0 || !handleInput.trim() || !noteInput.trim()}
              className="min-h-[42px] px-4 py-2 rounded-xl font-display font-bold text-sm inline-flex items-center justify-center gap-1.5 transition hover:brightness-105 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              style={{ backgroundColor: zone.color, color: zone.textColor }}
            >
              {cooldown > 0 ? (
                <>
                  <Clock className="w-4 h-4" aria-hidden="true" />
                  <span className="tabular-nums">รอ {cooldown}s</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{sending ? 'กำลังแปะการ์ด...' : 'แปะการ์ดหาเพื่อน'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
