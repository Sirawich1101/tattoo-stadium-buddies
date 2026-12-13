import React, { useRef, useState } from 'react';
import { TransformWrapper, TransformComponent, ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import {
  CalendarClock,
  Hand,
  Layers,
  Map,
  MapPin,
  MessageCircle,
  RotateCcw,
  Ticket,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ConcertInfoTabId } from '../data/concertInfo';
import {
  CLICKABLE_SVG_BLOCKS,
  INACTIVE_SVG_SHAPES,
  SCOREBOARD_LABEL_POS,
  SCOREBOARD_PATH,
  STAGE_PATH,
  SVG_VIEWBOX,
  ZONE_BADGE_ANCHORS,
} from '../data/stadiumSvgGeometry';
import { TICKET_TIER_BY_KEY, TICKET_TIERS, TIER_COLORS, ZONE_MAP } from '../data/stadiumData';
import { MajorZoneId, TicketTierKey, ZoneActivityMap } from '../types';

interface StadiumMapProps {
  selectedZoneId: MajorZoneId | null;
  selectedBlockId: string | null;
  activeTierFilter: TicketTierKey | null;
  activityMap: ZoneActivityMap;
  onSelectBlock: (zoneId: MajorZoneId, blockId: string | null) => void;
  onToggleTierFilter: (tier: TicketTierKey | null) => void;
  onOpenConcertInfo: (tab: ConcertInfoTabId) => void;
}

type HoveredMapTarget =
  | { kind: 'subblock'; blockId: string; zoneId: MajorZoneId }
  | { kind: 'major'; zoneId: MajorZoneId };

export const StadiumMap: React.FC<StadiumMapProps> = React.memo(
  ({
    selectedZoneId,
    selectedBlockId,
    activeTierFilter,
    activityMap,
    onSelectBlock,
    onToggleTierFilter,
    onOpenConcertInfo,
  }) => {
    const transformRef = useRef<ReactZoomPanPinchRef | null>(null);
    const pointerDownPos = useRef<{ x: number; y: number } | null>(null);
    const [hasInteracted, setHasInteracted] = useState(false);
    const [hoveredTarget, setHoveredTarget] = useState<HoveredMapTarget | null>(null);

    const handlePointerDown = (e: React.PointerEvent) => {
      pointerDownPos.current = { x: e.clientX, y: e.clientY };
    };

    const handleBlockTap = (e: React.MouseEvent, zoneId: MajorZoneId, blockId: string | null) => {
      if (pointerDownPos.current) {
        const dx = Math.abs(e.clientX - pointerDownPos.current.x);
        const dy = Math.abs(e.clientY - pointerDownPos.current.y);
        if (dx > 8 || dy > 8) return; // Ignore drags/pans
      }
      onSelectBlock(zoneId, blockId);
    };

    const hoveredZoneConfig = hoveredTarget ? ZONE_MAP[hoveredTarget.zoneId] : null;
    const hoveredStats = hoveredTarget ? activityMap[hoveredTarget.zoneId] : null;
    const activeTierInfo = activeTierFilter ? TICKET_TIER_BY_KEY[activeTierFilter] : null;
    const isMajorRoomSelected = selectedZoneId !== null && selectedBlockId === null;

    return (
      <div className="surface-panel rounded-2xl overflow-hidden flex flex-col">
        {/* Top Toolbar */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-800/90 bg-[#0B1221]">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-xs sm:text-sm text-slate-100 font-display font-semibold truncate">
              ผังราชมังคลากีฬาสถาน
            </h2>
            {activeTierInfo && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#142038] border border-slate-700/80 text-[11px] font-medium text-slate-200 shrink-0">
                <span
                  className="w-2 h-2 rounded-[2px] shrink-0"
                  style={{ backgroundColor: activeTierInfo.color }}
                  aria-hidden="true"
                />
                {activeTierInfo.shortLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setHasInteracted(true);
                transformRef.current?.zoomIn(0.4);
              }}
              className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] p-2 sm:p-1.5 inline-flex items-center justify-center rounded-lg bg-[#142038] hover:bg-[#1B2A47] text-slate-200 border border-slate-700/80 transition active:scale-95"
              aria-label="ซูมเข้า"
              title="ซูมเข้า"
            >
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setHasInteracted(true);
                transformRef.current?.zoomOut(0.4);
              }}
              className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] p-2 sm:p-1.5 inline-flex items-center justify-center rounded-lg bg-[#142038] hover:bg-[#1B2A47] text-slate-200 border border-slate-700/80 transition active:scale-95"
              aria-label="ซูมออก"
              title="ซูมออก"
            >
              <ZoomOut className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => transformRef.current?.resetTransform()}
              className="min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#142038] hover:bg-[#1B2A47] text-xs font-medium text-slate-200 border border-slate-700/80 transition active:scale-95"
              aria-label="รีเซ็ตมุมมองผังสนาม"
              title="รีเซ็ตมุมมอง"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">รีเซ็ต</span>
            </button>
          </div>
        </div>

        {/* Concert Info Quick Popup Strip */}
        <div className="px-3.5 py-2 border-b border-slate-800/80 bg-[#09101E] flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] font-medium text-slate-400 mr-0.5 shrink-0">
            ข้อมูลวันงาน:
          </span>
          <button
            type="button"
            onClick={() => onOpenConcertInfo('agenda')}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 hover:border-slate-500 text-xs font-medium text-slate-100 transition active:scale-95"
          >
            <CalendarClock className="w-3.5 h-3.5 text-[#FCD36A] shrink-0" aria-hidden="true" />
            <span>กำหนดการ</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenConcertInfo('venue-map')}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 hover:border-slate-500 text-xs font-medium text-slate-100 transition active:scale-95"
          >
            <Map className="w-3.5 h-3.5 text-[#76C7A3] shrink-0" aria-hidden="true" />
            <span>ผังบริเวณงาน</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenConcertInfo('ticket-guide')}
            className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#142038] hover:bg-[#1B2A47] border border-slate-700/80 hover:border-slate-500 text-xs font-medium text-slate-100 transition active:scale-95"
          >
            <Ticket className="w-3.5 h-3.5 text-[#7EC8E3] shrink-0" aria-hidden="true" />
            <span>วิธีใช้บัตร</span>
          </button>
        </div>

        {/* Interactive SVG Map Viewport */}
        <div
          className="relative w-full aspect-[1/0.98] sm:aspect-[1/0.94] lg:aspect-auto lg:flex-1 lg:min-h-[500px] bg-gradient-to-b from-[#080E1B] via-[#0B1425] to-[#09101E] overflow-hidden select-none"
          onPointerDown={handlePointerDown}
        >
          <TransformWrapper
            ref={transformRef}
            initialScale={1}
            minScale={0.85}
            maxScale={4.2}
            centerOnInit
            wheel={{ step: 0.14 }}
            pinch={{ step: 5 }}
            doubleClick={{ mode: 'zoomIn', step: 0.7 }}
            onZoomStart={() => setHasInteracted(true)}
            onPanningStart={() => setHasInteracted(true)}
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
              <svg
                viewBox={`${SVG_VIEWBOX.x} ${SVG_VIEWBOX.y} ${SVG_VIEWBOX.width} ${SVG_VIEWBOX.height}`}
                className="w-full h-full max-h-[600px] touch-none"
                role="group"
                aria-label="ผังที่นั่งและโซนยืน ราชมังคลากีฬาสถาน กาลครั้ง 6 TATTOO STADIUM"
              >
                <defs>
                  <filter id="block-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow
                      dx="0"
                      dy="0"
                      stdDeviation="4"
                      floodColor="#FFFFFF"
                      floodOpacity="0.8"
                    />
                  </filter>
                  <radialGradient id="field-glow" cx="50%" cy="48%" r="48%">
                    <stop offset="0%" stopColor="#1E293B" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#09101E" stopOpacity="0.1" />
                  </radialGradient>
                  <linearGradient id="stage-grad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#94A3B8" />
                    <stop offset="100%" stopColor="#64748B" />
                  </linearGradient>
                </defs>

                {/* Subtle Stadium Arena Halo */}
                <ellipse
                  cx="400"
                  cy="436"
                  rx="368"
                  ry="382"
                  fill="url(#field-glow)"
                  stroke="rgba(148,163,184,0.14)"
                  strokeWidth="1.5"
                />

                {/* Inner Field Oval */}
                <ellipse
                  cx="400"
                  cy="436"
                  rx="174"
                  ry="202"
                  fill="#0D1628"
                  stroke="rgba(148,163,184,0.18)"
                  strokeWidth="1.2"
                />

                {/* Inactive North Behind-Stage Stands & South Center Booth */}
                <g opacity="0.62" aria-hidden="true">
                  {INACTIVE_SVG_SHAPES.map((shape) => (
                    <path
                      key={shape.id}
                      d={shape.path}
                      fill={TIER_COLORS.SLATE}
                      stroke="#09101E"
                      strokeWidth="1.4"
                    />
                  ))}
                </g>

                {/* SCOREBOARD */}
                <g aria-hidden="true">
                  <path
                    d={SCOREBOARD_PATH}
                    fill="#64748B"
                    stroke="#94A3B8"
                    strokeWidth="1.2"
                  />
                  <text
                    x={SCOREBOARD_LABEL_POS[0]}
                    y={SCOREBOARD_LABEL_POS[1] + 3}
                    textAnchor="middle"
                    fill="#0B1221"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="Kanit, sans-serif"
                    letterSpacing="0.6"
                  >
                    SCOREBOARD
                  </text>
                </g>

                {/* STAGE */}
                <g aria-hidden="true">
                  <path
                    d={STAGE_PATH}
                    fill="url(#stage-grad)"
                    stroke="#CBD5E1"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                  <text
                    x="400"
                    y="296"
                    textAnchor="middle"
                    fill="#0B1221"
                    fontSize="24"
                    fontWeight="700"
                    fontFamily="Kanit, sans-serif"
                    letterSpacing="1.8"
                  >
                    STAGE
                  </text>
                </g>

                {/* FOH Sound Control Box between A1/A2 and B */}
                <g aria-hidden="true">
                  <rect
                    x="387"
                    y="450"
                    width="26"
                    height="24"
                    rx="3"
                    fill="#1E293B"
                    stroke="#475569"
                    strokeWidth="1.2"
                  />
                  <text
                    x="400"
                    y="465"
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="7"
                    fontWeight="700"
                    fontFamily="Kanit, sans-serif"
                  >
                    FOH
                  </text>
                </g>

                {/* Clickable Sub-blocks (All 115 blocks across 11 major zones) */}
                <g>
                  {CLICKABLE_SVG_BLOCKS.map((block) => {
                    const zoneConfig = ZONE_MAP[block.zoneId];
                    const isTierDimmed =
                      activeTierFilter !== null && zoneConfig.tierKey !== activeTierFilter;
                    const isSelectedBlock = selectedBlockId === block.blockId;
                    const isSelectedZone = selectedZoneId === block.zoneId;
                    const isMajorHighlighted = isMajorRoomSelected && isSelectedZone;
                    const isHoveredSubblock =
                      hoveredTarget?.kind === 'subblock' && hoveredTarget.blockId === block.blockId;
                    const isHoveredMajor =
                      hoveredTarget?.kind === 'major' && hoveredTarget.zoneId === block.zoneId;

                    const fillOpacity = isTierDimmed
                      ? 0.22
                      : isSelectedBlock || isHoveredSubblock
                        ? 1
                        : isMajorHighlighted || isHoveredMajor
                          ? 0.96
                          : isSelectedZone
                            ? 0.84
                            : 0.88;

                    const isStanding = zoneConfig.blocks.length === 1;

                    return (
                      <g
                        key={block.blockId}
                        className="stadium-block cursor-pointer transition-opacity duration-150"
                        onClick={(e) => handleBlockTap(e, block.zoneId, block.blockId)}
                        onMouseEnter={() =>
                          setHoveredTarget({
                            kind: 'subblock',
                            blockId: block.blockId,
                            zoneId: block.zoneId,
                          })
                        }
                        onMouseLeave={() => setHoveredTarget(null)}
                        role="button"
                        tabIndex={0}
                        aria-label={
                          isStanding
                            ? `เข้าห้องแชทโซนยืน ${block.blockId} ราคา ${zoneConfig.price.toLocaleString()} บาท`
                            : `เข้าห้องแชทโซนย่อย ${block.blockId} (${zoneConfig.name}) ราคา ${zoneConfig.price.toLocaleString()} บาท`
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectBlock(block.zoneId, block.blockId);
                          }
                        }}
                      >
                        <path
                          d={block.path}
                          fill={block.color}
                          fillOpacity={fillOpacity}
                          stroke={
                            isSelectedBlock || isHoveredSubblock
                              ? '#FFFFFF'
                              : isMajorHighlighted || isHoveredMajor
                                ? 'rgba(255,255,255,0.75)'
                                : '#09101E'
                          }
                          strokeWidth={
                            isSelectedBlock
                              ? 2.6
                              : isHoveredSubblock
                                ? 2
                                : isMajorHighlighted || isHoveredMajor
                                  ? 1.6
                                  : 1.3
                          }
                          filter={isSelectedBlock ? 'url(#block-glow)' : undefined}
                        />

                        {block.subLabel ? (
                          <g pointerEvents="none" opacity={isTierDimmed ? 0.35 : 1}>
                            <text
                              x={block.labelX}
                              y={block.labelY - 5}
                              textAnchor="middle"
                              fill={block.textColor}
                              fontSize={block.fontSize}
                              fontWeight="700"
                              fontFamily="Kanit, sans-serif"
                            >
                              {block.blockId}
                            </text>
                            <text
                              x={block.labelX}
                              y={block.labelY + 13}
                              textAnchor="middle"
                              fill={block.textColor}
                              fontSize="11.5"
                              fontWeight="700"
                              fontFamily="Kanit, sans-serif"
                              letterSpacing="0.8"
                            >
                              {block.subLabel}
                            </text>
                          </g>
                        ) : (
                          <text
                            x={block.labelX}
                            y={block.labelY}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={block.textColor}
                            fontSize={block.fontSize}
                            fontWeight="700"
                            fontFamily="Kanit, sans-serif"
                            opacity={isTierDimmed ? 0.32 : 0.96}
                            transform={
                              block.labelRotation !== 0
                                ? `rotate(${block.labelRotation} ${block.labelX} ${block.labelY})`
                                : undefined
                            }
                            pointerEvents="none"
                          >
                            {block.blockId}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </g>

                {/* Major Zone Activity Badges (Click to enter Major Zone room) */}
                <g>
                  {ZONE_BADGE_ANCHORS.map((anchor) => {
                    const zone = ZONE_MAP[anchor.zoneId];
                    const stats = activityMap[anchor.zoneId] ?? { onlineCount: 0, messageCount: 0 };
                    const isTierDimmed =
                      activeTierFilter !== null && zone.tierKey !== activeTierFilter;
                    const isSingleBlock = zone.blocks.length === 1;
                    const isThisMajorActive = isSingleBlock
                      ? selectedZoneId === anchor.zoneId
                      : isMajorRoomSelected && selectedZoneId === anchor.zoneId;
                    const isHoveredBadge =
                      hoveredTarget?.kind === 'major' && hoveredTarget.zoneId === anchor.zoneId;
                    const activeCount = stats.onlineCount > 0 ? stats.onlineCount : stats.messageCount;
                    const hasActivity = activeCount > 0;
                    const defaultBlock = isSingleBlock ? zone.blocks[0] : null;

                    const badgeText = hasActivity
                      ? `${anchor.zoneId} (${activeCount})`
                      : anchor.zoneId;
                    const pillWidth = hasActivity ? Math.max(48, badgeText.length * 6.2 + 12) : 34;
                    const pillHeight = 16;

                    return (
                      <g
                        key={`badge-${anchor.zoneId}`}
                        transform={`translate(${anchor.x}, ${anchor.y})`}
                        className="stadium-badge cursor-pointer"
                        opacity={isTierDimmed ? 0.25 : 0.98}
                        role="button"
                        tabIndex={0}
                        aria-label={
                          isSingleBlock
                            ? `เข้าห้องแชทโซนยืน ${zone.id} ออนไลน์ ${stats.onlineCount} คน แชท ${stats.messageCount} ข้อความ`
                            : `เข้าห้องแชทโซนใหญ่ ${zone.id} (ห้องรวมทั้งโซน) ออนไลน์ ${stats.onlineCount} คน แชท ${stats.messageCount} ข้อความ`
                        }
                        onMouseEnter={() =>
                          setHoveredTarget({ kind: 'major', zoneId: anchor.zoneId })
                        }
                        onMouseLeave={() => setHoveredTarget(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleBlockTap(e, anchor.zoneId, defaultBlock);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelectBlock(anchor.zoneId, defaultBlock);
                          }
                        }}
                      >
                        <rect
                          x={-pillWidth / 2}
                          y={-pillHeight / 2}
                          width={pillWidth}
                          height={pillHeight}
                          rx="4"
                          fill={isThisMajorActive ? zone.color : 'rgba(9, 16, 30, 0.92)'}
                          stroke={isThisMajorActive || isHoveredBadge ? '#FFFFFF' : zone.color}
                          strokeWidth={isThisMajorActive ? 2 : isHoveredBadge ? 1.8 : 1.1}
                          filter={isThisMajorActive ? 'url(#block-glow)' : undefined}
                        />
                        <text
                          x={0}
                          y={0.5}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={
                            isThisMajorActive
                              ? zone.textColor
                              : stats.onlineCount > 0
                                ? '#A7F3D0'
                                : '#F8FAFC'
                          }
                          fontSize="8.5"
                          fontWeight="700"
                          fontFamily="IBM Plex Sans Thai, sans-serif"
                        >
                          {badgeText}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </TransformComponent>
          </TransformWrapper>

          {/* Desktop Hover Tooltip (Distinguishes Major Zone Room vs Sub-block Room) */}
          {hoveredTarget && hoveredZoneConfig && (
            <div className="hidden sm:flex items-center gap-2.5 absolute top-3 left-3 pointer-events-none overlay-surface px-3 py-2 rounded-xl shadow-lg animate-fade-in motion-reduce:animate-none">
              <span
                className="w-1.5 h-10 rounded-[2px] shrink-0"
                style={{ backgroundColor: hoveredZoneConfig.color }}
                aria-hidden="true"
              />
              <div className="leading-tight space-y-0.5">
                <div className="flex items-center gap-1.5">
                  {hoveredTarget.kind === 'major' && hoveredZoneConfig.blocks.length > 1 ? (
                    <>
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-display font-bold bg-[#142038] text-slate-100"
                        style={{ border: `1px solid ${hoveredZoneConfig.color}` }}
                      >
                        <Layers
                          className="w-2.5 h-2.5"
                          style={{ color: hoveredZoneConfig.color }}
                          aria-hidden="true"
                        />
                        โซนใหญ่
                      </span>
                      <span className="font-display font-bold text-sm text-white">
                        {hoveredZoneConfig.id} (ห้องรวม)
                      </span>
                    </>
                  ) : (
                    <>
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-display font-bold"
                        style={{
                          backgroundColor: hoveredZoneConfig.color,
                          color: hoveredZoneConfig.textColor,
                        }}
                      >
                        <MapPin className="w-2.5 h-2.5" aria-hidden="true" />
                        {hoveredZoneConfig.blocks.length === 1 ? 'โซนยืน' : 'โซนย่อย'}
                      </span>
                      <span className="font-display font-bold text-sm text-white">
                        {hoveredTarget.kind === 'subblock'
                          ? hoveredTarget.blockId
                          : hoveredZoneConfig.id}
                      </span>
                    </>
                  )}
                  <span className="text-[11px] text-slate-300 tabular-nums">
                    ({hoveredZoneConfig.price.toLocaleString()}.-)
                  </span>
                </div>

                <p className="text-[11px] text-[#FCD36A]">
                  {hoveredTarget.kind === 'major' && hoveredZoneConfig.blocks.length > 1
                    ? 'แตะเพื่อเข้าแชทโซนใหญ่'
                    : hoveredZoneConfig.blocks.length === 1
                      ? 'แตะเพื่อเข้าแชทโซนยืน'
                      : 'แตะเพื่อเข้าแชทเฉพาะบล็อก'}
                </p>

                <div className="flex items-center gap-2.5 text-[11px] text-slate-400 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                    ออนไลน์ {hoveredStats?.onlineCount ?? 0}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MessageCircle className="w-3 h-3 text-sky-400" aria-hidden="true" />
                    แชททั้งโซน {hoveredStats?.messageCount ?? 0}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Mobile-only Pinch Hint (top-right empty corner, auto-hides after first zoom/pan) */}
          {!hasInteracted && (
            <div
              className="lg:hidden absolute top-2.5 right-2.5 pointer-events-none flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#09101E]/90 border border-slate-700/80 text-[11px] text-slate-300"
              aria-hidden="true"
            >
              <Hand className="w-3 h-3 text-[#FCD36A]" />
              <span>2 นิ้วซูม / ลากเลื่อนผัง</span>
            </div>
          )}
        </div>

        {/* Single Clickable 5-Tier Ticket Price Legend & Filter Bar */}
        <div className="px-3 py-2.5 border-t border-slate-800/90 bg-[#0B1221]">
          <div className="flex flex-wrap items-center justify-center sm:justify-between gap-1.5">
            {activeTierFilter !== null && (
              <button
                type="button"
                onClick={() => onToggleTierFilter(null)}
                aria-label="แสดงทุกโซน"
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-[#0B1221] border border-white transition active:scale-95"
              >
                ทุกโซน
              </button>
            )}
            {TICKET_TIERS.map((tier) => {
              const isSelected = activeTierFilter === tier.key;
              return (
                <button
                  key={tier.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggleTierFilter(isSelected ? null : tier.key)}
                  className={`min-h-[36px] inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition border active:scale-95 ${
                    isSelected
                      ? 'bg-[#1D2D4C] border-slate-300 text-white'
                      : 'bg-[#0E1729] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                    style={{ backgroundColor: tier.color }}
                    aria-hidden="true"
                  />
                  <span>{tier.typeLabelTh}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }
);

StadiumMap.displayName = 'StadiumMap';
