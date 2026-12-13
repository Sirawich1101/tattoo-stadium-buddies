import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Layers, MapPin, MessageCircle, Search, Users, X } from 'lucide-react';
import { ALL_SUB_BLOCKS, MAJOR_ZONES, ZONE_MAP } from '../data/stadiumData';
import { MajorZoneId, TicketTierKey, ZoneActivityMap } from '../types';

interface QuickZonePickerProps {
  selectedZoneId: MajorZoneId | null;
  selectedBlockId: string | null;
  activeTierFilter: TicketTierKey | null;
  activityMap: ZoneActivityMap;
  onSelectBlock: (zoneId: MajorZoneId, blockId: string | null) => void;
}

export const QuickZonePicker: React.FC<QuickZonePickerProps> = React.memo(
  ({ selectedZoneId, selectedBlockId, activeTierFilter, activityMap, onSelectBlock }) => {
    const [query, setQuery] = useState('');
    const [expandedZoneId, setExpandedZoneId] = useState<MajorZoneId | null>(null);

    const normalizedQuery = query.trim().toUpperCase();

    const matchingMajorZones = useMemo(() => {
      if (!normalizedQuery) return [];
      return MAJOR_ZONES.filter((zone) => {
        if (zone.blocks.length <= 1) return false;
        return (
          zone.id.includes(normalizedQuery) ||
          zone.blocks.some((b) => b.includes(normalizedQuery)) ||
          zone.price.toString().includes(normalizedQuery) ||
          normalizedQuery.includes('โซนใหญ่') ||
          normalizedQuery.includes('นั่ง')
        );
      });
    }, [normalizedQuery]);

    const searchResults = useMemo(() => {
      if (!normalizedQuery) return [];
      return ALL_SUB_BLOCKS.filter((item) => {
        const zone = ZONE_MAP[item.zoneId];
        return (
          item.blockId.includes(normalizedQuery) ||
          item.zoneId.includes(normalizedQuery) ||
          zone.price.toString().includes(normalizedQuery) ||
          (normalizedQuery.includes('ยืน') && item.type === 'standing') ||
          (normalizedQuery.includes('นั่ง') && item.type === 'seating') ||
          (normalizedQuery.includes('โซนย่อย') && zone.blocks.length > 1)
        );
      }).slice(0, 24);
    }, [normalizedQuery]);

    const totalSearchHits = matchingMajorZones.length + searchResults.length;

    const filteredZones = useMemo(() => {
      if (!activeTierFilter) return MAJOR_ZONES;
      return MAJOR_ZONES.filter((z) => z.tierKey === activeTierFilter);
    }, [activeTierFilter]);

    const activeExpandedZone =
      expandedZoneId && filteredZones.some((z) => z.id === expandedZoneId)
        ? ZONE_MAP[expandedZoneId]
        : null;

    return (
      <div className="surface-panel rounded-2xl p-3 sm:p-3.5 space-y-2.5">
        {/* Search Bar */}
        <div className="relative">
          <label htmlFor="zone-search-input" className="sr-only">
            ค้นหาโซนใหญ่หรือบล็อกโซนย่อย
          </label>
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="zone-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="ค้นหาโซนใหญ่หรือบล็อกโซนย่อย"
            placeholder="ค้นหาโซนใหญ่หรือบล็อก เช่น W2, W2J, A1, E1C..."
            className="w-full min-h-[42px] pl-10 pr-10 py-2 rounded-xl bg-[#09101E] border border-slate-700/80 text-base sm:text-sm text-white placeholder-slate-400 focus-visible:outline-none focus-visible:border-[#FCD36A] focus-visible:ring-2 focus-visible:ring-[#FCD36A]/50 transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              aria-label="ล้างคำค้นหา"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Instant Search Results (Separated Major Zone Rooms vs Sub-block Rooms) */}
        {normalizedQuery ? (
          <div className="space-y-2.5 animate-fade-in motion-reduce:animate-none">
            <div className="flex items-center justify-between text-xs text-slate-400 px-0.5">
              <span>ผลการค้นหา ({totalSearchHits})</span>
              <span>เลือกเข้าห้องโซนใหญ่หรือโซนย่อย</span>
            </div>

            {totalSearchHits > 0 ? (
              <div className="space-y-2.5 max-h-52 overflow-y-auto custom-scrollbar pr-1">
                {/* Major Zone Room Matches */}
                {matchingMajorZones.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                      <Layers className="w-3 h-3 text-slate-300" aria-hidden="true" />
                      ห้องแชทโซนใหญ่ (รวมทุกบล็อก)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {matchingMajorZones.map((zone) => {
                        const stats = activityMap[zone.id];
                        const isMajorSelected =
                          selectedZoneId === zone.id && selectedBlockId === null;
                        return (
                          <button
                            key={`major-${zone.id}`}
                            type="button"
                            onClick={() => {
                              onSelectBlock(zone.id, null);
                              setQuery('');
                            }}
                            className={`min-h-[38px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition border active:scale-95 ${
                              isMajorSelected
                                ? 'bg-[#1D2D4C] border-slate-300 text-white'
                                : 'bg-[#09101E] border-slate-700 hover:border-slate-500 text-slate-100'
                            }`}
                          >
                            <span
                              className="w-1.5 h-3.5 rounded-[2px] shrink-0"
                              style={{ backgroundColor: zone.color }}
                              aria-hidden="true"
                            />
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-display font-bold bg-[#142038] text-slate-100"
                              style={{ border: `1px solid ${zone.color}` }}
                            >
                              โซนใหญ่
                            </span>
                            <span className="font-display font-bold">
                              {zone.id} (ห้องรวม)
                            </span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {zone.price.toLocaleString()}.-
                            </span>
                            {stats?.onlineCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-400 tabular-nums">
                                <Users className="w-3 h-3" aria-hidden="true" />
                                {stats.onlineCount}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Sub-block / Standing Room Matches */}
                {searchResults.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-slate-300" aria-hidden="true" />
                      ห้องแชทโซนย่อย / โซนยืน (แยกห้องเฉพาะบล็อก)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {searchResults.map((item) => {
                        const zone = ZONE_MAP[item.zoneId];
                        const isStanding = zone.blocks.length === 1;
                        const isSelected = selectedBlockId === item.blockId;
                        return (
                          <button
                            key={item.blockId}
                            type="button"
                            onClick={() => {
                              onSelectBlock(item.zoneId, item.blockId);
                              setQuery('');
                            }}
                            className={`min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold transition border active:scale-95 ${
                              isSelected
                                ? 'bg-[#1D2D4C] border-slate-300 text-white'
                                : 'bg-[#09101E] border-slate-800 hover:border-slate-500 text-slate-100'
                            }`}
                          >
                            <span
                              className="w-1.5 h-3.5 rounded-[2px] shrink-0"
                              style={{ backgroundColor: item.color }}
                              aria-hidden="true"
                            />
                            <span
                              className="px-1 py-0.5 rounded text-[10px] font-display font-bold leading-none"
                              style={{ backgroundColor: item.color, color: item.textColor }}
                            >
                              {isStanding ? 'โซนยืน' : 'โซนย่อย'}
                            </span>
                            <span className="font-display tracking-wide">{item.blockId}</span>
                            <span className="text-[11px] text-slate-400 tabular-nums">
                              {item.price.toLocaleString()}.-
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400 py-2 text-center">
                ไม่พบโซนหรือบล็อก &quot;{query}&quot; ลองพิมพ์เช่น W2, W2J, A1, B, E1C หรือ N2G
              </p>
            )}
          </div>
        ) : (
          <>
            {/* 11 Major Zone Quick Jump Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              {filteredZones.map((zone) => {
                const stats = activityMap[zone.id] ?? { onlineCount: 0, messageCount: 0 };
                const isExpanded = expandedZoneId === zone.id;
                const isSelected = selectedZoneId === zone.id;
                const isSingleBlock = zone.blocks.length === 1;

                return (
                  <button
                    key={zone.id}
                    type="button"
                    aria-expanded={!isSingleBlock ? isExpanded : undefined}
                    aria-pressed={isSingleBlock ? isSelected : undefined}
                    onClick={() => {
                      if (isSingleBlock) {
                        onSelectBlock(zone.id, zone.blocks[0]);
                        setExpandedZoneId(null);
                      } else {
                        setExpandedZoneId(isExpanded ? null : zone.id);
                      }
                    }}
                    className={`min-h-[36px] shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium transition border active:scale-95 ${
                      isSelected || isExpanded
                        ? 'bg-[#1B2B49] border-slate-400/70 text-white'
                        : 'bg-[#09101E] border-slate-800 text-slate-200 hover:border-slate-600'
                    }`}
                  >
                    <span
                      className="w-1.5 h-3.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: zone.color }}
                      aria-hidden="true"
                    />
                    <span className="font-display font-bold">{zone.id}</span>
                    {stats.onlineCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-400 tabular-nums">
                        <Users className="w-3 h-3" aria-hidden="true" />
                        {stats.onlineCount}
                      </span>
                    ) : stats.messageCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-400 tabular-nums">
                        <MessageCircle className="w-3 h-3" aria-hidden="true" />
                        {stats.messageCount}
                      </span>
                    ) : null}
                    {!isSingleBlock &&
                      (isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      ))}
                  </button>
                );
              })}
            </div>

            {/* 2nd Tap: Clearly Separated Major Zone vs Sub-block Drawer */}
            {activeExpandedZone && (
              <div className="p-3 rounded-xl bg-[#09101E] border border-slate-800 space-y-3 animate-fade-in motion-reduce:animate-none">
                {/* Section 1: Primary Major Zone Room Entry */}
                <button
                  type="button"
                  onClick={() => {
                    onSelectBlock(activeExpandedZone.id, null);
                    setExpandedZoneId(null);
                  }}
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition border active:scale-[0.99] ${
                    selectedZoneId === activeExpandedZone.id && selectedBlockId === null
                      ? 'bg-[#1D2D4C] border-white text-white'
                      : 'bg-[#142038] hover:bg-[#1B2A47] border-slate-700/80 text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-display font-bold bg-[#09101E] text-slate-100 shrink-0"
                      style={{ border: `1px solid ${activeExpandedZone.color}` }}
                    >
                      <Layers
                        className="w-3 h-3 shrink-0"
                        style={{ color: activeExpandedZone.color }}
                        aria-hidden="true"
                      />
                      โซนใหญ่
                    </span>
                    <span className="text-xs sm:text-sm font-semibold truncate">
                      เข้าแชทโซนใหญ่ {activeExpandedZone.id} (ห้องรวมทั้งโซน)
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                    {activeExpandedZone.price.toLocaleString()}.-
                  </span>
                </button>

                {/* Section 2: Sub-block Rooms Grid */}
                <div className="pt-2.5 border-t border-slate-800/90 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                      <MapPin
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: activeExpandedZone.color }}
                        aria-hidden="true"
                      />
                      หรือเข้าแชทโซนย่อย (แยกห้องตามบล็อก)
                    </p>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {activeExpandedZone.blocks.length} บล็อก
                    </span>
                  </div>
                  <div className="grid grid-cols-5 sm:grid-cols-8 gap-1.5">
                    {activeExpandedZone.blocks.map((blockId) => {
                      const isCurrent = selectedBlockId === blockId;
                      return (
                        <button
                          key={blockId}
                          type="button"
                          onClick={() => {
                            onSelectBlock(activeExpandedZone.id, blockId);
                            setExpandedZoneId(null);
                          }}
                          className={`min-h-[36px] py-1.5 px-1 rounded-lg text-xs font-display font-bold text-center transition border active:scale-95 ${
                            isCurrent
                              ? 'text-[#0B1221] border-white'
                              : 'bg-[#142038] border-slate-700/70 text-slate-100 hover:border-slate-500'
                          }`}
                          style={
                            isCurrent ? { backgroundColor: activeExpandedZone.color } : undefined
                          }
                        >
                          {blockId}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    );
  }
);

QuickZonePicker.displayName = 'QuickZonePicker';
