import React from 'react';
import {
  AudioLines,
  Disc3,
  Flame,
  Guitar,
  Headphones,
  Mic2,
  Music,
  Radio,
  Star,
  Ticket,
} from 'lucide-react';

interface ConcertAvatarProps {
  seed: string;
  color?: string;
  size?: 'xs' | 'sm' | 'md';
}

const CONCERT_ICONS = [
  Music,
  Mic2,
  Guitar,
  Headphones,
  Disc3,
  Radio,
  Ticket,
  AudioLines,
  Star,
  Flame,
] as const;

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', { circle: string; icon: string }> = {
  xs: { circle: 'w-5 h-5', icon: 'w-3 h-3' },
  sm: { circle: 'w-7 h-7', icon: 'w-3.5 h-3.5' },
  md: { circle: 'w-8 h-8', icon: 'w-4 h-4' },
};

/**
 * Deterministic concert-themed vector avatar derived from client_id.
 * Replaces awkward 2-character Thai initial circles with crisp Lucide icons.
 */
export const ConcertAvatar: React.FC<ConcertAvatarProps> = React.memo(
  ({ seed, color = '#FCD36A', size = 'md' }) => {
    const idx = hashSeed(seed || 'tattoo-fan') % CONCERT_ICONS.length;
    const Icon = CONCERT_ICONS[idx];
    const dims = SIZE_CLASSES[size];

    return (
      <span
        className={`${dims.circle} rounded-full inline-flex items-center justify-center shrink-0 select-none`}
        style={{ backgroundColor: color, color: '#0B1221' }}
        aria-hidden="true"
      >
        <Icon className={dims.icon} strokeWidth={2.2} />
      </span>
    );
  }
);

ConcertAvatar.displayName = 'ConcertAvatar';
