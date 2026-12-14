import React, { useEffect, useRef, useState } from 'react';
import { Check, Shuffle, X } from 'lucide-react';
import { AVATAR_COLORS, generateRandomNickname } from '../lib/identity';
import { validateNickname } from '../lib/safety';
import { UserIdentity } from '../types';
import { ConcertAvatar } from './ConcertAvatar';

interface NicknameModalProps {
  open: boolean;
  identity: UserIdentity;
  onSave: (nickname: string, avatarColor: string) => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const NicknameModal: React.FC<NicknameModalProps> = ({
  open,
  identity,
  onSave,
  onClose,
}) => {
  const [nickname, setNickname] = useState(identity.nickname);
  const [avatarColor, setAvatarColor] = useState(identity.avatarColor);
  const [errorText, setErrorText] = useState('');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    setNickname(identity.nickname);
    setAvatarColor(identity.avatarColor);
    setErrorText('');

    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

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
        const active = document.activeElement as HTMLElement | null;

        if (!active || !dialog.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [open, identity, onClose]);

  if (!open) return null;

  const handleRandomize = () => {
    setNickname(generateRandomNickname(nickname));
    setAvatarColor(AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)]);
    setErrorText('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = validateNickname(nickname);
    if (!result.valid) {
      setErrorText(result.error || 'กรุณาตั้งชื่อเล่น 1-20 ตัวอักษร โดยไม่มีลิงก์หรือเบอร์โทร');
      return;
    }
    setErrorText('');
    onSave(result.cleaned, avatarColor);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4">
      <button
        type="button"
        tabIndex={-1}
        aria-label="ปิดหน้าต่างตั้งชื่อเล่น"
        onClick={onClose}
        className="fixed inset-0 bg-[#070C17]/80 backdrop-blur-sm cursor-default"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nickname-modal-title"
        tabIndex={-1}
        className="relative z-10 w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#131C2E] border border-white/[0.08] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:pb-5 space-y-4 shadow-2xl animate-fade-in motion-reduce:animate-none"
      >
        {/* Mobile Grab Handle */}
        <div className="-mt-2 mb-1 flex justify-center sm:hidden" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-white/20" />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ConcertAvatar seed={identity.clientId} color={avatarColor} size="md" />
            <h2 id="nickname-modal-title" className="font-display font-bold text-lg text-white truncate">
              ตั้งชื่อเล่นในแชท
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="w-9 h-9 inline-flex items-center justify-center rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          ไม่ต้องสมัครสมาชิก ไม่เก็บชื่อจริง ชื่อเล่นจะบันทึกไว้บนเครื่องนี้และใช้ได้กับทุกห้องโซน
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="nickname-input" className="text-slate-300 font-medium">
                ชื่อเล่น (สูงสุด 20 ตัวอักษร)
              </label>
              <span className="text-slate-400 tabular-nums">{nickname.length}/20</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                id="nickname-input"
                type="text"
                maxLength={20}
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (errorText) setErrorText('');
                }}
                placeholder="เช่น พกยาดมเข้าสนาม #48"
                className="flex-1 min-h-[44px] px-4 py-2 rounded-full bg-white/[0.07] text-base sm:text-sm text-white placeholder:text-slate-400/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50 transition"
              />
              <button
                type="button"
                onClick={handleRandomize}
                aria-label="สุ่มชื่อเล่นใหม่"
                title="สุ่มชื่อใหม่"
                className="w-11 h-11 inline-flex items-center justify-center rounded-full bg-white/[0.07] hover:bg-white/[0.13] text-slate-100 transition active:scale-95 shrink-0"
              >
                <Shuffle className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            {errorText && (
              <p role="alert" className="text-xs text-rose-300 pt-0.5">
                {errorText}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <span className="text-xs text-slate-300 font-medium block">สีอวาตาร์</span>
            <div className="flex flex-wrap gap-2">
              {AVATAR_COLORS.map((color) => {
                const selected = avatarColor === color;
                return (
                  <button
                    key={color}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAvatarColor(color)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition ${
                      selected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#131C2E] scale-105'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={`เลือกสีอวาตาร์ ${color}`}
                  >
                    {selected && (
                      <Check className="w-4 h-4 text-[#0B1221]" strokeWidth={3} aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-full text-xs font-semibold text-slate-300 hover:bg-white/[0.08] transition"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={!nickname.trim()}
              className="min-h-[44px] px-5 py-2 rounded-full bg-[#FCD36A] hover:brightness-105 text-[#0B1221] font-display font-bold text-sm transition disabled:opacity-40"
            >
              บันทึกชื่อเล่น
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
