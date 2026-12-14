import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Instagram, MessageCircle } from 'lucide-react';
import {
  buildSafeContactUrl,
  copyTextToClipboard,
  formatContactDisplay,
  sanitizeContactHandle,
} from '../lib/safety';
import { ContactPlatform } from '../types';

interface BuddyContactBarProps {
  platform: ContactPlatform;
  handle: string;
  accentColor?: string;
  compact?: boolean;
  onCopied?: (text: string) => void;
}

const PLATFORM_META: Record<
  ContactPlatform,
  {
    label: string;
    openLabel: string;
    copyLabel: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  instagram: {
    label: 'IG',
    openLabel: 'เปิด IG',
    copyLabel: 'คัดลอก ID',
    badgeBg: 'rgba(244, 114, 182, 0.14)',
    badgeText: '#F9A8D4',
  },
  x: {
    label: 'X',
    openLabel: 'เปิด X',
    copyLabel: 'คัดลอก ID',
    badgeBg: 'rgba(226, 232, 240, 0.12)',
    badgeText: '#E2E8F0',
  },
  line: {
    label: 'LINE',
    openLabel: '',
    copyLabel: 'คัดลอก LINE ID',
    badgeBg: 'rgba(52, 211, 153, 0.14)',
    badgeText: '#6EE7B7',
  },
};

export const PlatformIcon: React.FC<{ platform: ContactPlatform; className?: string }> = ({
  platform,
  className = 'w-3.5 h-3.5',
}) => {
  if (platform === 'instagram') {
    return <Instagram className={className} aria-hidden="true" />;
  }
  if (platform === 'x') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }
  return <MessageCircle className={className} aria-hidden="true" />;
};

export const BuddyContactBar: React.FC<BuddyContactBarProps> = ({
  platform,
  handle,
  accentColor = '#FCD36A',
  compact = false,
  onCopied,
}) => {
  const [copied, setCopied] = useState(false);

  const cleanHandle = sanitizeContactHandle(handle);
  if (!cleanHandle) return null;

  const meta = PLATFORM_META[platform];
  const externalUrl = buildSafeContactUrl(platform, cleanHandle);
  const displayText = formatContactDisplay(platform, cleanHandle);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(cleanHandle);
    if (ok) {
      setCopied(true);
      onCopied?.('คัดลอกแล้ว!');
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className={`mt-2.5 pt-2.5 border-t border-slate-700/70 flex flex-wrap items-center justify-between gap-2 ${
        compact ? 'text-[11px]' : 'text-xs'
      }`}
    >
      {/* Formatted Handle Pill */}
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium min-w-0 max-w-full"
        style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
      >
        <PlatformIcon platform={platform} className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate font-semibold select-all">{displayText}</span>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`${meta.copyLabel} ${cleanHandle}`}
          className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#09101E] hover:bg-[#1B2A47] border border-slate-700/80 text-slate-100 text-[11px] font-semibold transition active:scale-95"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="text-emerald-300">คัดลอกแล้ว!</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
              <span>{meta.copyLabel}</span>
            </>
          )}
        </button>

        {externalUrl && meta.openLabel && (
          <a
            href={externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${meta.openLabel} @${cleanHandle} ในแท็บใหม่`}
            className="min-h-[32px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-display font-bold text-[11px] transition hover:brightness-105 active:scale-95"
            style={{ backgroundColor: accentColor, color: '#0B1221' }}
          >
            <span>{meta.openLabel}</span>
            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
};
