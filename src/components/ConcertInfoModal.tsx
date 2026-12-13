import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper, ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Map,
  RefreshCw,
  RotateCcw,
  Ticket,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CONCERT_INFO_BY_ID,
  CONCERT_INFO_SECTIONS,
  ConcertInfoTabId,
} from '../data/concertInfo';

interface ConcertInfoModalProps {
  activeTab: ConcertInfoTabId | null;
  onChangeTab: (tab: ConcertInfoTabId) => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const TAB_ICONS: Record<ConcertInfoTabId, React.ComponentType<{ className?: string }>> = {
  agenda: CalendarClock,
  'venue-map': Map,
  'ticket-guide': Ticket,
};

export const ConcertInfoModal: React.FC<ConcertInfoModalProps> = ({
  activeTab,
  onChangeTab,
  onClose,
}) => {
  const open = activeTab !== null;
  const section = activeTab ? CONCERT_INFO_BY_ID[activeTab] : null;

  const [slideIndexByTab, setSlideIndexByTab] = useState<Record<ConcertInfoTabId, number>>({
    agenda: 0,
    'venue-map': 0,
    'ticket-guide': 0,
  });
  const [scale, setScale] = useState(1);
  const [imageStatus, setImageStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retryKey, setRetryKey] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const transformRef = useRef<ReactZoomPanPinchRef | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const activeStepBtnRef = useRef<HTMLButtonElement | null>(null);

  const slides = section?.slides ?? [];
  const rawIndex = activeTab ? slideIndexByTab[activeTab] : 0;
  const slideIndex = slides.length > 0 ? Math.min(rawIndex, slides.length - 1) : 0;
  const currentSlide = slides[slideIndex] ?? null;

  const setCurrentSlideIndex = useCallback(
    (nextIndex: number) => {
      if (!activeTab || slides.length === 0) return;
      const clamped = ((nextIndex % slides.length) + slides.length) % slides.length;
      setSlideIndexByTab((prev) =>
        prev[activeTab] === clamped ? prev : { ...prev, [activeTab]: clamped }
      );
    },
    [activeTab, slides.length]
  );

  // Reset zoom and sync image load state whenever active image changes
  useEffect(() => {
    if (!open || !currentSlide) return;
    setScale(1);
    transformRef.current?.resetTransform(0);

    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
      setImageStatus('loaded');
    } else {
      setImageStatus('loading');
    }
  }, [open, currentSlide, retryKey]);

  // Preload adjacent slides for snappy multi-page switching
  useEffect(() => {
    if (!open || slides.length <= 1) return;
    const neighbors = [
      slides[(slideIndex + 1) % slides.length],
      slides[(slideIndex - 1 + slides.length) % slides.length],
    ];
    neighbors.forEach((slide) => {
      if (!slide) return;
      const preloader = new Image();
      preloader.src = slide.src;
    });
  }, [open, slides, slideIndex]);

  // Keep active slide step button scrolled into view in horizontal strip
  useEffect(() => {
    if (!open || slides.length <= 1) return;
    activeStepBtnRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [open, slideIndex, slides.length]);

  // Keyboard shortcuts (Escape, ArrowLeft/Right, +/-/0 zoom) + Focus trap & restore
  useEffect(() => {
    if (!open) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (slides.length > 1 && e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentSlideIndex(slideIndex + 1);
        return;
      }

      if (slides.length > 1 && e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentSlideIndex(slideIndex - 1);
        return;
      }

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        transformRef.current?.zoomIn(0.45);
        return;
      }

      if (e.key === '-') {
        e.preventDefault();
        transformRef.current?.zoomOut(0.45);
        return;
      }

      if (e.key === '0') {
        e.preventDefault();
        transformRef.current?.resetTransform();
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
  }, [open, onClose, slides.length, slideIndex, setCurrentSlideIndex]);

  if (!open || !section || !currentSlide) return null;

  const isMultiSlide = slides.length > 1;
  const zoomPercent = Math.round(scale * 100);
  const isZoomed = zoomPercent > 102;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="concert-info-dialog-title"
      tabIndex={-1}
      className="fixed inset-0 z-[70] h-[100dvh] w-screen flex flex-col overflow-hidden overscroll-none touch-none bg-[#070C17]/98 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] animate-fade-in motion-reduce:animate-none"
    >
      <h2 id="concert-info-dialog-title" className="sr-only">
        ข้อมูลคอนเสิร์ต กาลครั้ง 6 TATTOO STADIUM {section.label}
      </h2>

      {/* Top Navigation & Close Bar */}
      <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#0E1729] border-b border-slate-800/90 flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="หมวดข้อมูลคอนเสิร์ต"
          className="flex items-center gap-1.5 min-w-0 overflow-x-auto touch-pan-x no-scrollbar"
        >
          {CONCERT_INFO_SECTIONS.map((tab) => {
            const Icon = TAB_ICONS[tab.id];
            const isSelected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onChangeTab(tab.id)}
                className={`min-h-[38px] shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition border active:scale-95 ${
                  isSelected
                    ? 'bg-[#FCD36A] text-[#0B1221] border-[#FCD36A]'
                    : 'bg-[#142038] text-slate-200 border-slate-700/80 hover:border-slate-500 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">{tab.shortLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
                {tab.slides.length > 1 && (
                  <span
                    className={`text-[11px] tabular-nums ${
                      isSelected ? 'text-[#0B1221]/80' : 'text-slate-400'
                    }`}
                  >
                    ({tab.slides.length})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          ref={closeBtnRef}
          type="button"
          onClick={onClose}
          aria-label="ปิดหน้าต่างข้อมูลคอนเสิร์ต"
          className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 rounded-xl bg-[#142038] hover:bg-[#1B2A47] text-slate-100 border border-slate-700/80 text-xs font-semibold transition active:scale-95 shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">ปิด</span>
        </button>
      </div>

      {/* Interactive Zoomable Image Canvas (Background completely locked) */}
      <div className="relative flex-1 min-h-0 overflow-hidden overscroll-none touch-none select-none bg-[#070C17]">
        {/* Floating Zoom Controls (Top Right) */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1 p-1 rounded-xl bg-[#0E1729]/95 border border-slate-700/80 shadow-lg">
          <button
            type="button"
            onClick={() => transformRef.current?.zoomOut(0.45)}
            disabled={!isZoomed}
            aria-label="ซูมออก"
            title="ซูมออก"
            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-200 hover:bg-[#1B2A47] transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ZoomOut className="w-4 h-4" aria-hidden="true" />
          </button>

          <span className="px-1.5 text-[11px] font-semibold text-slate-200 tabular-nums min-w-[42px] text-center">
            {zoomPercent}%
          </span>

          <button
            type="button"
            onClick={() => transformRef.current?.zoomIn(0.45)}
            disabled={zoomPercent >= 495}
            aria-label="ซูมเข้า"
            title="ซูมเข้า"
            className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-200 hover:bg-[#1B2A47] transition active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>

          {isZoomed && (
            <button
              type="button"
              onClick={() => transformRef.current?.resetTransform()}
              aria-label="รีเซ็ตขนาดภาพเป็น 100%"
              title="รีเซ็ตขนาดภาพ"
              className="min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-[#FCD36A] hover:bg-[#1B2A47] transition active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Multi-Slide Prev / Next Navigation Buttons */}
        {isMultiSlide && (
          <>
            <button
              type="button"
              onClick={() => setCurrentSlideIndex(slideIndex - 1)}
              aria-label="รูปก่อนหน้า"
              className="absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-20 min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] rounded-full bg-[#0E1729]/90 hover:bg-[#1B2A47] border border-slate-700/80 text-white shadow-lg inline-flex items-center justify-center transition active:scale-95"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setCurrentSlideIndex(slideIndex + 1)}
              aria-label="รูปถัดไป"
              className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-20 min-w-[40px] min-h-[40px] sm:min-w-[44px] sm:min-h-[44px] rounded-full bg-[#0E1729]/90 hover:bg-[#1B2A47] border border-slate-700/80 text-white shadow-lg inline-flex items-center justify-center transition active:scale-95"
            >
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </>
        )}

        {/* Image Loading Overlay */}
        {imageStatus === 'loading' && (
          <div
            role="status"
            aria-label="กำลังโหลดรูปภาพ"
            className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0E1729]/90 border border-slate-700/80 text-xs text-slate-200">
              <RefreshCw
                className="w-4 h-4 text-[#FCD36A] animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>กำลังโหลดรูปภาพ...</span>
            </div>
          </div>
        )}

        {/* Image Error Fallback */}
        {imageStatus === 'error' ? (
          <div
            role="alert"
            className="h-full flex flex-col items-center justify-center text-center px-6 space-y-3"
          >
            <AlertTriangle className="w-6 h-6 text-amber-300" aria-hidden="true" />
            <p className="text-sm font-medium text-white">ไม่สามารถโหลดรูปภาพนี้ได้</p>
            <button
              type="button"
              onClick={() => {
                setImageStatus('loading');
                setRetryKey((k) => k + 1);
              }}
              className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FCD36A] text-[#0B1221] font-display font-bold text-sm hover:brightness-105 transition active:scale-95"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              ลองโหลดใหม่
            </button>
          </div>
        ) : (
          <TransformWrapper
            key={`${currentSlide.id}-${retryKey}`}
            ref={transformRef}
            initialScale={1}
            minScale={1}
            maxScale={5}
            centerOnInit
            centerZoomedOut
            wheel={{ step: 0.18 }}
            pinch={{ step: 5 }}
            doubleClick={{ mode: 'toggle', step: 2.2 }}
            panning={{ velocityDisabled: false }}
            onTransformed={(_, state) => setScale(state.scale)}
          >
            <TransformComponent
              wrapperStyle={{ width: '100%', height: '100%' }}
              contentStyle={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <img
                ref={imgRef}
                src={currentSlide.src}
                alt={currentSlide.alt}
                draggable={false}
                onLoad={() => setImageStatus('loaded')}
                onError={() => setImageStatus('error')}
                className={`max-w-full max-h-full object-contain px-2 py-2 sm:px-6 sm:py-4 transition-opacity duration-200 ${
                  imageStatus === 'loaded' ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </TransformComponent>
          </TransformWrapper>
        )}
      </div>

      {/* Bottom Caption, Step Switcher & Attribution */}
      <div className="shrink-0 px-3 sm:px-4 py-2.5 bg-[#0E1729] border-t border-slate-800/90 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-medium text-slate-100 leading-snug">
              {isMultiSlide && (
                <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded-md bg-[#142038] border border-slate-700/80 text-[11px] font-semibold text-[#FCD36A] tabular-nums">
                  {slideIndex + 1}/{slides.length}
                </span>
              )}
              {currentSlide.title}
            </p>
          </div>

          {section.sourceUrl && (
            <a
              href={section.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[34px] shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 text-[11px] font-medium text-slate-200 transition"
            >
              <span>โพสต์ต้นฉบับ</span>
              <ExternalLink className="w-3 h-3 shrink-0 text-[#FCD36A]" aria-hidden="true" />
            </a>
          )}
        </div>

        {/* Multi-Slide Step Selector for Ticket Guide */}
        {isMultiSlide && (
          <div
            role="navigation"
            aria-label="เลือกหน้าคู่มือวิธีใช้บัตร"
            className="flex items-center gap-1.5 overflow-x-auto touch-pan-x overscroll-x-contain pb-0.5"
          >
            {slides.map((slide, idx) => {
              const isCurrent = idx === slideIndex;
              const modeTag =
                slide.group === 'online'
                  ? 'Online'
                  : slide.group === 'offline'
                    ? 'Offline'
                    : null;
              return (
                <button
                  key={slide.id}
                  ref={isCurrent ? activeStepBtnRef : null}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => setCurrentSlideIndex(idx)}
                  className={`min-h-[32px] shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition border tabular-nums ${
                    isCurrent
                      ? 'bg-[#FCD36A] text-[#0B1221] border-[#FCD36A] font-semibold'
                      : 'bg-[#09101E] text-slate-300 border-slate-700/80 hover:border-slate-500 hover:text-white'
                  }`}
                >
                  <span>{idx + 1}</span>
                  {slide.shortLabel && <span>{slide.shortLabel}</span>}
                  {modeTag && (
                    <span
                      className={`text-[10px] ${
                        isCurrent
                          ? 'text-[#0B1221]/75'
                          : slide.group === 'online'
                            ? 'text-[#7EC8E3]'
                            : 'text-[#76C7A3]'
                      }`}
                    >
                      {modeTag}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
