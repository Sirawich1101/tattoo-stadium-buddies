import { MajorZoneConfig, MajorZoneId, TicketTierInfo, TicketTierKey } from '../types';

export const CONCERT_DATE_ISO = '2026-12-19T18:00:00+07:00';
export const SITE_PAUSE_DATE_ISO = '2026-12-20T00:00:00+07:00';
export const CHAT_EXPIRY_TEXT = '19 ธันวาคม 2569';

export const TIER_COLORS = {
  GOLD: '#FCD36A',
  SKY: '#7EC8E3',
  PEACH: '#F5A97F',
  MINT: '#76C7A3',
  CORAL: '#D96B6B',
  SLATE: '#475569',
  SLATE_LIGHT: '#94A3B8',
} as const;

export const TICKET_TIERS: TicketTierInfo[] = [
  {
    key: 'standing-2500',
    price: 2500,
    priceLabel: '2,500.-',
    type: 'standing',
    typeLabelTh: 'บัตรยืน 2,500',
    shortLabel: 'ยืน 2,500',
    color: TIER_COLORS.GOLD,
    textColor: '#1E1B12',
    zones: ['A1', 'A2'],
  },
  {
    key: 'standing-2000',
    price: 2000,
    priceLabel: '2,000.-',
    type: 'standing',
    typeLabelTh: 'บัตรยืน 2,000',
    shortLabel: 'ยืน 2,000',
    color: TIER_COLORS.SKY,
    textColor: '#0E1F2A',
    zones: ['B'],
  },
  {
    key: 'seating-3500',
    price: 3500,
    priceLabel: '3,500.-',
    type: 'seating',
    typeLabelTh: 'บัตรนั่ง 3,500',
    shortLabel: 'นั่ง 3,500',
    color: TIER_COLORS.PEACH,
    textColor: '#26140A',
    zones: ['E1', 'N1', 'W1'],
  },
  {
    key: 'seating-3000',
    price: 3000,
    priceLabel: '3,000.-',
    type: 'seating',
    typeLabelTh: 'บัตรนั่ง 3,000',
    shortLabel: 'นั่ง 3,000',
    color: TIER_COLORS.MINT,
    textColor: '#0C241B',
    zones: ['E2', 'N2', 'W2'],
  },
  {
    key: 'seating-1500',
    price: 1500,
    priceLabel: '1,500.-',
    type: 'seating',
    typeLabelTh: 'บัตรนั่ง 1,500',
    shortLabel: 'นั่ง 1,500',
    color: TIER_COLORS.CORAL,
    textColor: '#280C0C',
    zones: ['E3', 'W3'],
  },
];

export const TICKET_TIER_BY_KEY: Record<TicketTierKey, TicketTierInfo> = TICKET_TIERS.reduce(
  (acc, tier) => {
    acc[tier.key] = tier;
    return acc;
  },
  {} as Record<TicketTierKey, TicketTierInfo>
);

export const MAJOR_ZONES: MajorZoneConfig[] = [
  {
    id: 'A1',
    name: 'โซน A1',
    thaiLabel: 'บัตรยืน A1 (ซ้ายหน้าเวที)',
    tierKey: 'standing-2500',
    price: 2500,
    type: 'standing',
    color: TIER_COLORS.GOLD,
    textColor: '#1E1B12',
    blocks: ['A1'],
  },
  {
    id: 'A2',
    name: 'โซน A2',
    thaiLabel: 'บัตรยืน A2 (ขวาหน้าเวที)',
    tierKey: 'standing-2500',
    price: 2500,
    type: 'standing',
    color: TIER_COLORS.GOLD,
    textColor: '#1E1B12',
    blocks: ['A2'],
  },
  {
    id: 'B',
    name: 'โซน B',
    thaiLabel: 'บัตรยืน B (กลางสนาม)',
    tierKey: 'standing-2000',
    price: 2000,
    type: 'standing',
    color: TIER_COLORS.SKY,
    textColor: '#0E1F2A',
    blocks: ['B'],
  },
  {
    id: 'E1',
    name: 'โซน E1',
    thaiLabel: 'อัฒจันทร์ฝั่ง E ชั้น 1',
    tierKey: 'seating-3500',
    price: 3500,
    type: 'seating',
    color: TIER_COLORS.PEACH,
    textColor: '#26140A',
    blocks: [
      'E1A', 'E1B', 'E1C', 'E1D', 'E1E', 'E1F', 'E1G',
      'E1H', 'E1I', 'E1J', 'E1K', 'E1L', 'E1M', 'E1N',
    ],
  },
  {
    id: 'E2',
    name: 'โซน E2',
    thaiLabel: 'อัฒจันทร์ฝั่ง E ชั้น 2',
    tierKey: 'seating-3000',
    price: 3000,
    type: 'seating',
    color: TIER_COLORS.MINT,
    textColor: '#0C241B',
    blocks: [
      'E2A', 'E2B', 'E2C', 'E2D', 'E2E', 'E2F', 'E2G', 'E2H',
      'E2I', 'E2J', 'E2K', 'E2L', 'E2M', 'E2N', 'E2O',
    ],
  },
  {
    id: 'E3',
    name: 'โซน E3',
    thaiLabel: 'อัฒจันทร์ฝั่ง E ชั้น 3',
    tierKey: 'seating-1500',
    price: 1500,
    type: 'seating',
    color: TIER_COLORS.CORAL,
    textColor: '#280C0C',
    blocks: [
      'E3A', 'E3B', 'E3C', 'E3D', 'E3E', 'E3F', 'E3G',
      'E3H', 'E3I', 'E3J', 'E3K', 'E3L', 'E3M', 'E3N',
    ],
  },
  {
    id: 'N1',
    name: 'โซน N1',
    thaiLabel: 'อัฒจันทร์ฝั่ง N ชั้น 1',
    tierKey: 'seating-3500',
    price: 3500,
    type: 'seating',
    color: TIER_COLORS.PEACH,
    textColor: '#26140A',
    blocks: [
      'N1A', 'N1B', 'N1C', 'N1D', 'N1E', 'N1F',
      'N1G', 'N1H', 'N1I', 'N1J', 'N1K', 'N1L',
    ],
  },
  {
    id: 'N2',
    name: 'โซน N2',
    thaiLabel: 'อัฒจันทร์ฝั่ง N ชั้น 2',
    tierKey: 'seating-3000',
    price: 3000,
    type: 'seating',
    color: TIER_COLORS.MINT,
    textColor: '#0C241B',
    blocks: [
      'N2A', 'N2B', 'N2C', 'N2D', 'N2E', 'N2F',
      'N2G', 'N2H', 'N2I', 'N2J', 'N2K', 'N2L',
    ],
  },
  {
    id: 'W1',
    name: 'โซน W1',
    thaiLabel: 'อัฒจันทร์ฝั่ง W ชั้น 1',
    tierKey: 'seating-3500',
    price: 3500,
    type: 'seating',
    color: TIER_COLORS.PEACH,
    textColor: '#26140A',
    blocks: [
      'W1F', 'WFG', 'W1G', 'W1H', 'W1I', 'W1J', 'W1K', 'W1L',
      'W1M', 'WMN', 'W1N', 'W1O', 'W1P', 'W1Q', 'W1R', 'W1S',
    ],
  },
  {
    id: 'W2',
    name: 'โซน W2',
    thaiLabel: 'อัฒจันทร์ฝั่ง W ชั้น 2',
    tierKey: 'seating-3000',
    price: 3000,
    type: 'seating',
    color: TIER_COLORS.MINT,
    textColor: '#0C241B',
    blocks: [
      'W2H', 'W2I', 'W2J', 'W2K', 'W2L', 'W2M', 'W2N', 'W2O',
      'W2P', 'W2Q', 'W2R', 'W2S', 'W2T', 'W2U', 'W2V',
    ],
  },
  {
    id: 'W3',
    name: 'โซน W3',
    thaiLabel: 'อัฒจันทร์ฝั่ง W ชั้น 3',
    tierKey: 'seating-1500',
    price: 1500,
    type: 'seating',
    color: TIER_COLORS.CORAL,
    textColor: '#280C0C',
    blocks: [
      'W3F', 'W3G', 'W3H', 'W3I', 'W3J', 'W3K', 'W3L',
      'W3M', 'W3N', 'W3O', 'W3P', 'W3Q', 'W3R', 'W3S',
    ],
  },
];

export const ZONE_MAP: Record<MajorZoneId, MajorZoneConfig> = MAJOR_ZONES.reduce(
  (acc, zone) => {
    acc[zone.id] = zone;
    return acc;
  },
  {} as Record<MajorZoneId, MajorZoneConfig>
);

export const ALL_ZONE_IDS: MajorZoneId[] = MAJOR_ZONES.map((z) => z.id);

export interface SubBlockLookup {
  blockId: string;
  zoneId: MajorZoneId;
  tierKey: TicketTierKey;
  price: number;
  type: 'standing' | 'seating';
  color: string;
  textColor: string;
}

export const ALL_SUB_BLOCKS: SubBlockLookup[] = MAJOR_ZONES.flatMap((zone) =>
  zone.blocks.map((blockId) => ({
    blockId,
    zoneId: zone.id,
    tierKey: zone.tierKey,
    price: zone.price,
    type: zone.type,
    color: zone.color,
    textColor: zone.textColor,
  }))
);

export const SUB_BLOCK_TO_ZONE: Record<string, MajorZoneId> = ALL_SUB_BLOCKS.reduce(
  (acc, item) => {
    acc[item.blockId.toUpperCase()] = item.zoneId;
    return acc;
  },
  {} as Record<string, MajorZoneId>
);

export function isValidZoneId(value: string | null | undefined): value is MajorZoneId {
  if (!value) return false;
  return Object.prototype.hasOwnProperty.call(ZONE_MAP, value.toUpperCase());
}

export function resolveBlockAndZone(
  zoneParam: string | null,
  blockParam: string | null
): { zoneId: MajorZoneId | null; blockId: string | null } {
  const upperBlock = blockParam?.trim().toUpperCase() || null;
  const upperZone = zoneParam?.trim().toUpperCase() || null;

  if (upperBlock && SUB_BLOCK_TO_ZONE[upperBlock]) {
    const resolvedZone = SUB_BLOCK_TO_ZONE[upperBlock];
    return { zoneId: resolvedZone, blockId: upperBlock };
  }

  if (isValidZoneId(upperZone)) {
    const zone = ZONE_MAP[upperZone];
    // For standing zones with a single block (A1, A2, B), select that block by default
    const defaultBlock = zone.blocks.length === 1 ? zone.blocks[0] : null;
    return { zoneId: upperZone, blockId: defaultBlock };
  }

  return { zoneId: null, blockId: null };
}
