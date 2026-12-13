import { MajorZoneId } from '../types';
import { ZONE_MAP } from './stadiumData';

export interface SvgBlockShape {
  blockId: string;
  zoneId: MajorZoneId;
  path: string;
  labelX: number;
  labelY: number;
  labelRotation: number;
  fontSize: number;
  color: string;
  textColor: string;
  subLabel?: string;
}

export interface InactiveShape {
  id: string;
  path: string;
}

export interface ZoneBadgeAnchor {
  zoneId: MajorZoneId;
  x: number;
  y: number;
}

export const SVG_VIEWBOX = { x: -18, y: 42, width: 836, height: 736 };
const CX = 400;
const CY = 436;

const DEG2RAD = Math.PI / 180;

function ellipsePoint(rx: number, ry: number, angleDeg: number): [number, number] {
  const rad = angleDeg * DEG2RAD;
  return [
    Number((CX + rx * Math.cos(rad)).toFixed(2)),
    Number((CY + ry * Math.sin(rad)).toFixed(2)),
  ];
}

/**
 * Generates an elliptical annular sector path from angleStart to angleEnd
 * between inner ellipse (rxIn, ryIn) and outer ellipse (rxOut, ryOut).
 */
function buildAnnularWedgePath(
  rxIn: number,
  ryIn: number,
  rxOut: number,
  ryOut: number,
  angleStart: number,
  angleEnd: number,
  steps = 6
): string {
  const outerPts: [number, number][] = [];
  const innerPts: [number, number][] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = angleStart + (angleEnd - angleStart) * t;
    outerPts.push(ellipsePoint(rxOut, ryOut, a));
  }
  for (let i = steps; i >= 0; i--) {
    const t = i / steps;
    const a = angleStart + (angleEnd - angleStart) * t;
    innerPts.push(ellipsePoint(rxIn, ryIn, a));
  }

  const allPts = [...outerPts, ...innerPts];
  return (
    `M ${allPts[0][0]} ${allPts[0][1]} ` +
    allPts
      .slice(1)
      .map(([x, y]) => `L ${x} ${y}`)
      .join(' ') +
    ' Z'
  );
}

/**
 * Compute readable label rotation aligned along the radial spoke of a wedge.
 */
function radialLabelRotation(midDeg: number): number {
  const norm = ((midDeg % 360) + 360) % 360;
  // Left half (90°..270°): flip by 180° so text is always upright
  if (norm > 90 && norm < 270) {
    return Number((norm - 180).toFixed(1));
  }
  return Number((norm > 270 ? norm - 360 : norm).toFixed(1));
}

interface ArcBlockSpec {
  blockId: string;
  weight?: number;
  rxInOffset?: number;
  ryInOffset?: number;
  rxOutOffset?: number;
  ryOutOffset?: number;
  fontSize?: number;
}

function buildArcRingBlocks(
  zoneId: MajorZoneId,
  specs: ArcBlockSpec[],
  startAngle: number,
  endAngle: number,
  rxIn: number,
  ryIn: number,
  rxOut: number,
  ryOut: number,
  gapDeg: number,
  defaultFontSize: number
): SvgBlockShape[] {
  const zone = ZONE_MAP[zoneId];
  const totalWeight = specs.reduce((sum, s) => sum + (s.weight ?? 1), 0);
  const totalSpan = endAngle - startAngle;
  const dir = Math.sign(totalSpan) || 1;
  const shapes: SvgBlockShape[] = [];

  let cursor = startAngle;
  for (const spec of specs) {
    const span = (totalSpan * (spec.weight ?? 1)) / totalWeight;
    const a0 = cursor + dir * (gapDeg / 2);
    const a1 = cursor + span - dir * (gapDeg / 2);
    const mid = (a0 + a1) / 2;

    const rInX = rxIn + (spec.rxInOffset ?? 0);
    const rInY = ryIn + (spec.ryInOffset ?? 0);
    const rOutX = rxOut + (spec.rxOutOffset ?? 0);
    const rOutY = ryOut + (spec.ryOutOffset ?? 0);

    const [lx, ly] = ellipsePoint((rInX + rOutX) / 2, (rInY + rOutY) / 2, mid);

    shapes.push({
      blockId: spec.blockId,
      zoneId,
      path: buildAnnularWedgePath(rInX, rInY, rOutX, rOutY, a0, a1, 5),
      labelX: lx,
      labelY: ly,
      labelRotation: radialLabelRotation(mid),
      fontSize: spec.fontSize ?? defaultFontSize,
      color: zone.color,
      textColor: zone.textColor,
    });

    cursor += span;
  }

  return shapes;
}

// Ring radii (Inner = Tier 1, Middle = Tier 2, Outer = Tier 3)
const R1 = { rxIn: 184, ryIn: 212, rxOut: 228, ryOut: 254 };
const R2 = { rxIn: 235, ryIn: 261, rxOut: 284, ryOut: 308 };
const R3 = { rxIn: 292, ryIn: 316, rxOut: 354, ryOut: 368 };

function generateClickableBlocks(): SvgBlockShape[] {
  const blocks: SvgBlockShape[] = [];

  // 1. STANDING ZONES (Center Field)
  // A1 (left half, with bottom-right FOH cutout)
  const a1Zone = ZONE_MAP.A1;
  blocks.push({
    blockId: 'A1',
    zoneId: 'A1',
    path: 'M 280 348 L 397 348 L 397 446 L 383 446 L 383 460 L 280 460 Z',
    labelX: 336,
    labelY: 400,
    labelRotation: 0,
    fontSize: 22,
    color: a1Zone.color,
    textColor: a1Zone.textColor,
    subLabel: 'STANDING',
  });

  // A2 (right half, with bottom-left FOH cutout)
  const a2Zone = ZONE_MAP.A2;
  blocks.push({
    blockId: 'A2',
    zoneId: 'A2',
    path: 'M 403 348 L 520 348 L 520 460 L 417 460 L 417 446 L 403 446 Z',
    labelX: 464,
    labelY: 400,
    labelRotation: 0,
    fontSize: 22,
    color: a2Zone.color,
    textColor: a2Zone.textColor,
    subLabel: 'STANDING',
  });

  // B (south standing field, rounded bottom curve with top-center FOH cutout)
  const bZone = ZONE_MAP.B;
  blocks.push({
    blockId: 'B',
    zoneId: 'B',
    path: [
      'M 280 466',
      'L 383 466',
      'L 383 479',
      'L 417 479',
      'L 417 466',
      'L 520 466',
      'L 520 532',
      'C 520 594, 466 626, 400 626',
      'C 334 626, 280 594, 280 532',
      'Z',
    ].join(' '),
    labelX: 400,
    labelY: 545,
    labelRotation: 0,
    fontSize: 28,
    color: bZone.color,
    textColor: bZone.textColor,
    subLabel: 'STANDING',
  });

  // 2. EAST STAND (Left side: top ~200° counterclockwise down to ~126°)
  // E1 (14 blocks: E1N top -> E1A bottom, matching poster order)
  const e1Specs: ArcBlockSpec[] = [
    { blockId: 'E1N', weight: 0.95 },
    { blockId: 'E1M', weight: 0.95 },
    { blockId: 'E1L', weight: 0.95 },
    { blockId: 'E1K', weight: 0.95 },
    { blockId: 'E1J', weight: 0.95 },
    { blockId: 'E1I', weight: 0.95 },
    { blockId: 'E1H', weight: 0.95 },
    { blockId: 'E1G', weight: 0.95 },
    { blockId: 'E1F', weight: 0.95 },
    { blockId: 'E1E', weight: 0.95 },
    { blockId: 'E1D', weight: 0.95 },
    { blockId: 'E1C', weight: 1.45, rxInOffset: -6, ryInOffset: -6 },
    { blockId: 'E1B', weight: 1.35, rxInOffset: -4, ryInOffset: -4 },
    { blockId: 'E1A', weight: 0.85, fontSize: 8.5 },
  ];
  blocks.push(
    ...buildArcRingBlocks('E1', e1Specs, 200, 125.5, R1.rxIn, R1.ryIn, R1.rxOut, R1.ryOut, 0.7, 9.5)
  );

  // E2 (15 blocks: E2O top -> E2A bottom)
  const e2Specs: ArcBlockSpec[] = [
    'E2O', 'E2N', 'E2M', 'E2L', 'E2K', 'E2J', 'E2I', 'E2H',
    'E2G', 'E2F', 'E2E', 'E2D', 'E2C', 'E2B', 'E2A',
  ].map((blockId) => ({ blockId, weight: 1 }));
  blocks.push(
    ...buildArcRingBlocks('E2', e2Specs, 200, 124.5, R2.rxIn, R2.ryIn, R2.rxOut, R2.ryOut, 0.65, 9.5)
  );

  // E3 (14 blocks: E3N top -> E3A bottom, tapering near E3B/E3A like Rajamangala upper deck)
  const e3Specs: ArcBlockSpec[] = [
    { blockId: 'E3N', weight: 1.15 },
    { blockId: 'E3M', weight: 1.1 },
    { blockId: 'E3L', weight: 1.1 },
    { blockId: 'E3K', weight: 1.1 },
    { blockId: 'E3J', weight: 1.1 },
    { blockId: 'E3I', weight: 1.1 },
    { blockId: 'E3H', weight: 1.05 },
    { blockId: 'E3G', weight: 1.05 },
    { blockId: 'E3F', weight: 1.0 },
    { blockId: 'E3E', weight: 0.95 },
    { blockId: 'E3D', weight: 0.9, rxOutOffset: -8, ryOutOffset: -8 },
    { blockId: 'E3C', weight: 0.85, rxOutOffset: -16, ryOutOffset: -14 },
    { blockId: 'E3B', weight: 0.75, rxOutOffset: -26, ryOutOffset: -22, fontSize: 8.5 },
    { blockId: 'E3A', weight: 0.72, rxOutOffset: -36, ryOutOffset: -30, fontSize: 8 },
  ];
  blocks.push(
    ...buildArcRingBlocks('E3', e3Specs, 200, 130, R3.rxIn, R3.ryIn, R3.rxOut, R3.ryOut, 0.65, 10)
  );

  // 3. NORTH/SOUTH BOTTOM STAND (left-to-right: 124° down to 56°)
  // N1 (12 blocks: N1L left -> N1A right)
  const n1Specs: ArcBlockSpec[] = [
    'N1L', 'N1K', 'N1J', 'N1I', 'N1H', 'N1G',
    'N1F', 'N1E', 'N1D', 'N1C', 'N1B', 'N1A',
  ].map((blockId) => ({ blockId, weight: 1 }));
  blocks.push(
    ...buildArcRingBlocks('N1', n1Specs, 123.5, 56.5, R1.rxIn, R1.ryIn, R1.rxOut, R1.ryOut, 0.75, 9.5)
  );

  // N2 (12 blocks split by center grey booth: N2L..N2G on left, N2F..N2A on right)
  const n2LeftSpecs: ArcBlockSpec[] = ['N2L', 'N2K', 'N2J', 'N2I', 'N2H', 'N2G'].map((blockId) => ({
    blockId,
    weight: 1,
  }));
  const n2RightSpecs: ArcBlockSpec[] = ['N2F', 'N2E', 'N2D', 'N2C', 'N2B', 'N2A'].map((blockId) => ({
    blockId,
    weight: 1,
  }));
  blocks.push(
    ...buildArcRingBlocks('N2', n2LeftSpecs, 123.5, 97, R2.rxIn, R2.ryIn, R2.rxOut - 2, R2.ryOut - 2, 0.7, 9)
  );
  blocks.push(
    ...buildArcRingBlocks('N2', n2RightSpecs, 83, 56.5, R2.rxIn, R2.ryIn, R2.rxOut - 2, R2.ryOut - 2, 0.7, 9)
  );

  // 4. WEST STAND (Right side: top -20° clockwise down to +54.5°)
  // W1 (16 blocks: W1F, WFG, W1G..W1M, WMN, W1N..W1S)
  // WFG and WMN are styled with a subtle outward offset to mirror the VIP boxes on the chart
  const w1Specs: ArcBlockSpec[] = [
    { blockId: 'W1F', weight: 0.85, fontSize: 8.5 },
    { blockId: 'WFG', weight: 1.0, rxInOffset: 6, rxOutOffset: 4, fontSize: 8.5 },
    { blockId: 'W1G', weight: 0.85, fontSize: 8.5 },
    { blockId: 'W1H', weight: 0.95 },
    { blockId: 'W1I', weight: 0.95 },
    { blockId: 'W1J', weight: 0.95 },
    { blockId: 'W1K', weight: 0.95 },
    { blockId: 'W1L', weight: 0.95 },
    { blockId: 'W1M', weight: 0.85, fontSize: 8.5 },
    { blockId: 'WMN', weight: 1.0, rxInOffset: 6, rxOutOffset: 4, fontSize: 8.5 },
    { blockId: 'W1N', weight: 0.85, fontSize: 8.5 },
    { blockId: 'W1O', weight: 0.95 },
    { blockId: 'W1P', weight: 0.95 },
    { blockId: 'W1Q', weight: 1.4, rxInOffset: -6, ryInOffset: -6 },
    { blockId: 'W1R', weight: 1.3, rxInOffset: -4, ryInOffset: -4 },
    { blockId: 'W1S', weight: 0.85, fontSize: 8.5 },
  ];
  blocks.push(
    ...buildArcRingBlocks('W1', w1Specs, -20, 54.5, R1.rxIn, R1.ryIn, R1.rxOut, R1.ryOut, 0.65, 9)
  );

  // W2 (15 blocks: W2H top -> W2V bottom; W2K/W2L slightly inset on inner edge per reference)
  const w2Specs: ArcBlockSpec[] = [
    { blockId: 'W2H', weight: 1 },
    { blockId: 'W2I', weight: 1 },
    { blockId: 'W2J', weight: 1 },
    { blockId: 'W2K', weight: 1, rxInOffset: 10 },
    { blockId: 'W2L', weight: 1, rxInOffset: 10 },
    { blockId: 'W2M', weight: 1 },
    { blockId: 'W2N', weight: 1 },
    { blockId: 'W2O', weight: 1 },
    { blockId: 'W2P', weight: 1 },
    { blockId: 'W2Q', weight: 1 },
    { blockId: 'W2R', weight: 1 },
    { blockId: 'W2S', weight: 1 },
    { blockId: 'W2T', weight: 1 },
    { blockId: 'W2U', weight: 1 },
    { blockId: 'W2V', weight: 1 },
  ];
  blocks.push(
    ...buildArcRingBlocks('W2', w2Specs, -20, 55.5, R2.rxIn, R2.ryIn, R2.rxOut, R2.ryOut, 0.65, 9.5)
  );

  // W3 (14 blocks: W3F top -> W3S bottom, tapering near W3R/W3S mirroring E3)
  const w3Specs: ArcBlockSpec[] = [
    { blockId: 'W3F', weight: 1.15 },
    { blockId: 'W3G', weight: 1.1 },
    { blockId: 'W3H', weight: 1.1 },
    { blockId: 'W3I', weight: 1.1 },
    { blockId: 'W3J', weight: 1.1 },
    { blockId: 'W3K', weight: 1.1 },
    { blockId: 'W3L', weight: 1.05 },
    { blockId: 'W3M', weight: 1.05 },
    { blockId: 'W3N', weight: 1.0 },
    { blockId: 'W3O', weight: 0.95 },
    { blockId: 'W3P', weight: 0.9, rxOutOffset: -8, ryOutOffset: -8 },
    { blockId: 'W3Q', weight: 0.85, rxOutOffset: -16, ryOutOffset: -14 },
    { blockId: 'W3R', weight: 0.75, rxOutOffset: -26, ryOutOffset: -22, fontSize: 8.5 },
    { blockId: 'W3S', weight: 0.72, rxOutOffset: -36, ryOutOffset: -30, fontSize: 8 },
  ];
  blocks.push(
    ...buildArcRingBlocks('W3', w3Specs, -20, 50, R3.rxIn, R3.ryIn, R3.rxOut, R3.ryOut, 0.65, 10)
  );

  return blocks;
}

function generateInactiveStands(): InactiveShape[] {
  const shapes: InactiveShape[] = [];

  // North behind-stage inactive stands (3 concentric rings from 203° to 337°)
  const addGreyArc = (
    prefix: string,
    count: number,
    startAngle: number,
    endAngle: number,
    rxIn: number,
    ryIn: number,
    rxOut: number,
    ryOut: number,
    gapDeg: number
  ) => {
    const step = (endAngle - startAngle) / count;
    for (let i = 0; i < count; i++) {
      const a0 = startAngle + i * step + gapDeg / 2;
      const a1 = startAngle + (i + 1) * step - gapDeg / 2;
      shapes.push({
        id: `${prefix}-${i}`,
        path: buildAnnularWedgePath(rxIn, ryIn, rxOut, ryOut, a0, a1, 4),
      });
    }
  };

  // Inner north grey ring (split left & right around center behind stage)
  addGreyArc('north-r1-l', 7, 202.5, 255, R1.rxIn, R1.ryIn, R1.rxOut, R1.ryOut, 0.9);
  addGreyArc('north-r1-r', 7, 285, 337.5, R1.rxIn, R1.ryIn, R1.rxOut, R1.ryOut, 0.9);

  // Middle north grey ring
  addGreyArc('north-r2-l', 9, 202.5, 267, R2.rxIn, R2.ryIn, R2.rxOut, R2.ryOut, 0.85);
  addGreyArc('north-r2-r', 9, 273, 337.5, R2.rxIn, R2.ryIn, R2.rxOut, R2.ryOut, 0.85);

  // Outer north grey ring (leaving gap at 261°..279° for SCOREBOARD)
  addGreyArc('north-r3-l', 8, 202.5, 260, R3.rxIn, R3.ryIn, R3.rxOut - 10, R3.ryOut - 12, 0.95);
  addGreyArc('north-r3-r', 8, 280, 337.5, R3.rxIn, R3.ryIn, R3.rxOut - 10, R3.ryOut - 12, 0.95);

  // South center grey booth between N2G and N2F
  shapes.push({
    id: 'south-center-box',
    path: buildAnnularWedgePath(R2.rxIn, R2.ryIn, R2.rxOut - 2, R2.ryOut - 2, 84.2, 95.8, 4),
  });

  return shapes;
}

export const CLICKABLE_SVG_BLOCKS: SvgBlockShape[] = generateClickableBlocks();
export const INACTIVE_SVG_SHAPES: InactiveShape[] = generateInactiveStands();

// Scoreboard polygon at top center (261°..279°)
export const SCOREBOARD_PATH = buildAnnularWedgePath(
  R3.rxIn - 4,
  R3.ryIn - 4,
  R3.rxOut - 6,
  R3.ryOut - 6,
  260.5,
  279.5,
  6
);
export const SCOREBOARD_LABEL_POS = ellipsePoint(
  (R3.rxIn + R3.rxOut - 10) / 2,
  (R3.ryIn + R3.ryOut - 10) / 2,
  270
);

// Stage dome path inside north field
export const STAGE_PATH = 'M 314 334 L 314 282 C 314 252, 344 238, 400 238 C 456 238, 486 252, 486 282 L 486 334 Z';

// Subtle activity badge anchors for all 11 major zone clusters (placed cleanly in open margins with zero block label overlap)
export const ZONE_BADGE_ANCHORS: ZoneBadgeAnchor[] = [
  { zoneId: 'A1', x: 336, y: 438 },
  { zoneId: 'A2', x: 464, y: 438 },
  { zoneId: 'B', x: 400, y: 590 },
  { zoneId: 'E1', x: 249, y: 463 },
  { zoneId: 'E2', x: 185, y: 730 },
  { zoneId: 'E3', x: 20, y: 436 },
  { zoneId: 'N1', x: 400, y: 641 },
  { zoneId: 'N2', x: 400, y: 760 },
  { zoneId: 'W1', x: 551, y: 463 },
  { zoneId: 'W2', x: 615, y: 730 },
  { zoneId: 'W3', x: 780, y: 436 },
];
