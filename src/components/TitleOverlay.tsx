import React, { useState } from 'react';
import { CAREER_CALENDAR, CareerState, UPGRADE_COSTS } from '../game/career';
import { COMPOUND_SPECS } from '../game/physics';
import { F1_TEAMS, F1TeamId } from '../game/teams';
import { TRACK_DEFINITIONS, TRACK_LIST } from '../game/track';
import type { CareerUpgrades, TrackId, TyreCompound, WeatherMode } from '../game/types';

interface TitleOverlayProps {
  modeTab: 'QUICK' | 'CAREER';
  onChangeModeTab: (tab: 'QUICK' | 'CAREER') => void;
  selectedTrack: TrackId;
  onSelectTrack: (trackId: TrackId) => void;
  selectedTeam: F1TeamId;
  selectedDriverSlot: 0 | 1;
  onSelectTeam: (teamId: F1TeamId) => void;
  onSelectDriverSlot: (slot: 0 | 1) => void;
  selectedCompound: TyreCompound;
  onSelectCompound: (compound: TyreCompound) => void;
  selectedWeather: WeatherMode;
  onSelectWeather: (weather: WeatherMode) => void;
  steeringSensitivity: number;
  onChangeSteeringSensitivity: (value: number) => void;
  careerState: CareerState;
  onPurchaseUpgrade: (key: keyof CareerUpgrades) => void;
  onResetCareer: (teamId: F1TeamId, driverSlot: 0 | 1) => void;
  onStartQuickRace: () => void;
  onStartCareerRound: () => void;
}

const COMPOUNDS: TyreCompound[] = ['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'];
const WEATHER_MODES: Array<{ id: WeatherMode; label: string; badge: string }> = [
  { id: 'DYNAMIC', label: 'AUTO', badge: 'Live' },
  { id: 'DRY', label: 'DRY', badge: 'Clear' },
  { id: 'DRIZZLE', label: 'DRIZZLE', badge: 'Damp' },
  { id: 'RAIN', label: 'RAIN', badge: 'Wet' },
  { id: 'STORM', label: 'STORM', badge: 'Heavy' },
];

const UPGRADE_META: Array<{ key: keyof CareerUpgrades; label: string; effect: string }> = [
  { key: 'powerUnit', label: 'Power Unit', effect: '+2.5% Engine Torque / Lvl' },
  { key: 'aero', label: 'Aero Package', effect: '+3.0% Corner Downforce / Lvl' },
  { key: 'chassis', label: 'Carbon Chassis', effect: '-9 kg Weight Reduction / Lvl' },
  { key: 'tyreManagement', label: 'Tyre Cooling', effect: '-6% Thermal Wear / Lvl' },
];

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  modeTab,
  onChangeModeTab,
  selectedTrack,
  onSelectTrack,
  selectedTeam,
  selectedDriverSlot,
  onSelectTeam,
  onSelectDriverSlot,
  selectedCompound,
  onSelectCompound,
  selectedWeather,
  onSelectWeather,
  steeringSensitivity,
  onChangeSteeringSensitivity,
  careerState,
  onPurchaseUpgrade,
  onResetCareer,
  onStartQuickRace,
  onStartCareerRound,
}) => {
  const [careerSubTab, setCareerSubTab] = useState<'RND' | 'WDC' | 'WCC'>('RND');

  const activeMeta = TRACK_LIST.find((t) => t.id === selectedTrack) ?? TRACK_LIST[0];
  const activeTeam = F1_TEAMS.find((t) => t.id === selectedTeam) ?? F1_TEAMS[0];
  const activeDriver = activeTeam.drivers[selectedDriverSlot] ?? activeTeam.drivers[0];

  const careerTrackId = CAREER_CALENDAR[careerState.currentRound] ?? CAREER_CALENDAR[0];
  const careerTrackMeta = TRACK_DEFINITIONS[careerTrackId].meta;
  const careerTeam = F1_TEAMS.find((t) => t.id === careerState.playerTeamId) ?? F1_TEAMS[0];
  const careerDriver = careerTeam.drivers[careerState.playerDriverSlot] ?? careerTeam.drivers[0];

  const swatchOf = (team: typeof activeTeam) =>
    team.primaryColor === '#09090b' || team.primaryColor === '#0f172a'
      ? team.accentColor
      : team.primaryColor;

  return (
    <div className="fixed inset-0 pointer-events-none flex flex-col justify-between p-4 md:p-6 z-10">
      {/* Top-Left Brand Emblem + Compact Pre-Race / Career 2026 Paddock Panel */}
      <div className="max-w-[505px] w-full pointer-events-auto flex flex-col max-h-[calc(100vh-58px)]">
        <div className="flex items-end justify-between gap-3 shrink-0">
          <svg
            viewBox="0 0 420 88"
            className="w-[225px] md:w-[270px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)]"
            aria-label="APEX 26 Formula 1 Grand Prix"
          >
            <path d="M4 10 L146 10 L134 17 L4 17 Z" fill={swatchOf(activeTeam)} />
            <path d="M154 10 L210 10 L198 17 L142 17 Z" fill={activeTeam.accentColor} opacity="0.95" />
            <text
              x="4"
              y="62"
              fill="#f8fafc"
              stroke="#0b0f17"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontStyle="italic"
              fontSize="54"
              letterSpacing="-2"
            >
              APEX
            </text>
            <text
              x="166"
              y="62"
              fill="#e11d48"
              stroke="#0b0f17"
              strokeWidth="6"
              paintOrder="stroke fill"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontStyle="italic"
              fontSize="54"
              letterSpacing="-2"
            >
              26
            </text>
            <text
              x="6"
              y="82"
              fill="#f1f5f9"
              stroke="#0b0f17"
              strokeWidth="4"
              paintOrder="stroke fill"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="800"
              fontSize="11.5"
              letterSpacing="3.8"
            >
              2026 FORMULA 1 WORLD CHAMPIONSHIP
            </text>
          </svg>

          {/* Mode Tabs: QUICK RACE | CAREER 2026 */}
          <div className="flex bg-[#0b0f17]/95 border border-white/15 rounded-sm p-0.5 shrink-0 mb-1">
            <button
              type="button"
              data-testid="tab-quick-race"
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeModeTab('QUICK');
              }}
              className={`px-3 py-1.5 text-[10px] font-black tracking-[0.14em] uppercase rounded-xs cursor-pointer transition-colors ${
                modeTab === 'QUICK' ? 'bg-[#e11d48] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Quick Race
            </button>
            <button
              type="button"
              data-testid="tab-career-mode"
              onClick={(e) => {
                e.currentTarget.blur();
                onChangeModeTab('CAREER');
              }}
              className={`px-3 py-1.5 text-[10px] font-black tracking-[0.14em] uppercase rounded-xs cursor-pointer transition-colors ${
                modeTab === 'CAREER' ? 'bg-[#e11d48] text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Career 2026
            </button>
          </div>
        </div>

        {/* Main Card Container */}
        <div className="mt-2 bg-[#0b0f17]/92 border border-white/15 p-3 rounded-sm shadow-2xl overflow-y-auto">
          {modeTab === 'QUICK' ? (
            <>
              {/* 2026 11 Constructors + 2 Drivers Selector */}
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold tracking-[0.16em] text-slate-300 uppercase">
                  2026 Grid · 11 Teams / 22 Drivers
                </span>
                <span className="text-[10px] font-bold tracking-wider text-slate-200 truncate">
                  #{activeDriver.carNumber} {activeDriver.driverName} · {activeTeam.constructorName}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1">
                {F1_TEAMS.map((team) => {
                  const active = selectedTeam === team.id;
                  const swatch = swatchOf(team);
                  return (
                    <button
                      key={team.id}
                      type="button"
                      data-team={team.id}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectTeam(team.id);
                      }}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-sm border transition-colors cursor-pointer text-left ${
                        active
                          ? 'bg-white/15 border-white text-white'
                          : 'bg-black/45 border-white/12 text-slate-300 hover:border-white/35'
                      }`}
                    >
                      <span className="w-1.5 h-3 rounded-xs shrink-0" style={{ backgroundColor: swatch }} />
                      <span className="text-[10px] font-black tracking-wider truncate">{team.shortCode}</span>
                    </button>
                  );
                })}
              </div>

              {/* Driver Seat Selection for Chosen Constructor */}
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {activeTeam.drivers.map((drv, idx) => {
                  const slot = idx as 0 | 1;
                  const active = selectedDriverSlot === slot;
                  return (
                    <button
                      key={drv.id}
                      type="button"
                      data-testid={`driver-slot-${slot}`}
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onSelectDriverSlot(slot);
                      }}
                      className={`flex items-center justify-between px-2.5 py-1 rounded-sm border text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-white/15 border-white/80 text-white'
                          : 'bg-black/45 border-white/12 text-slate-300 hover:border-white/35'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: drv.helmetColor }}
                        />
                        <span className="text-[10px] font-black tracking-wide">{drv.driverName}</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold text-slate-400">#{drv.carNumber}</span>
                    </button>
                  );
                })}
              </div>

              {/* 12 Real World F1 Circuits */}
              <div className="mt-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold tracking-[0.16em] text-slate-300 uppercase">
                    World Circuits ({TRACK_LIST.length})
                  </span>
                  <span className="text-[10px] font-bold tracking-wider text-slate-400">
                    {activeMeta.country} · {activeMeta.topSpeedKmh} KM/H · {activeMeta.laps} LAPS
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {TRACK_LIST.map((t) => {
                    const active = selectedTrack === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        data-track={t.id}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSelectTrack(t.id);
                        }}
                        className={`flex flex-col items-start px-2 py-1 rounded-sm border transition-colors cursor-pointer text-left ${
                          active
                            ? 'bg-[#e11d48]/24 border-[#e11d48] text-white'
                            : 'bg-black/45 border-white/12 text-slate-300 hover:border-white/35'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full gap-1">
                          <span className="text-[10px] font-black tracking-wide truncate">{t.name}</span>
                          <span className="text-[8px] font-bold text-slate-400 shrink-0">{t.corners}T</span>
                        </div>
                        <span className="text-[8px] text-slate-400 truncate w-full">{t.country}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-1 text-[10px] text-slate-300/90 leading-snug truncate">
                  {activeMeta.circuitName} — <span className="text-slate-400">{activeMeta.characteristics}</span>
                </div>
              </div>
            </>
          ) : (
            /* CAREER 2026 TAB */
            <div>
              <div className="flex items-center justify-between bg-black/50 border border-white/12 px-2.5 py-2 rounded-sm">
                <div>
                  <div className="text-[9px] font-black tracking-[0.18em] text-[#e11d48] uppercase">
                    {careerState.seasonCompleted
                      ? '2026 Season Complete'
                      : `Round ${careerState.currentRound + 1} / ${CAREER_CALENDAR.length} · ${careerTrackMeta.name}`}
                  </div>
                  <div className="text-xs font-black text-white mt-0.5">
                    #{careerDriver.carNumber} {careerDriver.driverName} · {careerTeam.constructorName}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[9px] font-bold tracking-wider text-slate-400">R&D BUDGET</div>
                  <div className="text-sm font-black font-mono tabular-nums text-amber-400" data-testid="career-credits">
                    {careerState.credits} CR
                  </div>
                </div>
              </div>

              {/* Career Sub-Navigation: R&D | WDC (22) | WCC (11) */}
              <div className="mt-2 grid grid-cols-3 gap-1">
                <button
                  type="button"
                  data-testid="career-subtab-rnd"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCareerSubTab('RND');
                  }}
                  className={`py-1 text-[10px] font-black tracking-wider uppercase rounded-xs border cursor-pointer ${
                    careerSubTab === 'RND'
                      ? 'bg-white/16 border-white text-white'
                      : 'bg-black/40 border-white/12 text-slate-400 hover:text-white'
                  }`}
                >
                  R&D Upgrades
                </button>
                <button
                  type="button"
                  data-testid="career-subtab-wdc"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCareerSubTab('WDC');
                  }}
                  className={`py-1 text-[10px] font-black tracking-wider uppercase rounded-xs border cursor-pointer ${
                    careerSubTab === 'WDC'
                      ? 'bg-white/16 border-white text-white'
                      : 'bg-black/40 border-white/12 text-slate-400 hover:text-white'
                  }`}
                >
                  Drivers (22)
                </button>
                <button
                  type="button"
                  data-testid="career-subtab-wcc"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setCareerSubTab('WCC');
                  }}
                  className={`py-1 text-[10px] font-black tracking-wider uppercase rounded-xs border cursor-pointer ${
                    careerSubTab === 'WCC'
                      ? 'bg-white/16 border-white text-white'
                      : 'bg-black/40 border-white/12 text-slate-400 hover:text-white'
                  }`}
                >
                  Teams (11)
                </button>
              </div>

              {careerSubTab === 'RND' && (
                <div className="mt-2 space-y-1.5">
                  {UPGRADE_META.map((u) => {
                    const lvl = careerState.upgrades[u.key];
                    const maxed = lvl >= 5;
                    const cost = maxed ? 0 : UPGRADE_COSTS[lvl];
                    const canBuy = !maxed && careerState.credits >= cost;
                    return (
                      <div
                        key={u.key}
                        className="flex items-center justify-between gap-2 bg-black/45 border border-white/10 px-2.5 py-1.5 rounded-sm"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-black text-white">{u.label}</span>
                            <span className="text-[9px] font-bold text-slate-400">{u.effect}</span>
                          </div>
                          <div className="flex items-center gap-1 mt-1">
                            {[0, 1, 2, 3, 4].map((pip) => (
                              <span
                                key={pip}
                                className={`h-1.5 flex-1 rounded-xs ${
                                  pip < lvl ? 'bg-[#e11d48]' : 'bg-slate-800'
                                }`}
                              />
                            ))}
                            <span className="text-[9px] font-mono text-slate-400 ml-1">LV {lvl}/5</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!canBuy}
                          data-testid={`upgrade-${u.key}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onPurchaseUpgrade(u.key);
                          }}
                          className={`px-2.5 py-1.5 rounded-xs text-[10px] font-black tracking-wider border shrink-0 ${
                            maxed
                              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 cursor-default'
                              : canBuy
                                ? 'bg-amber-500 hover:bg-amber-400 border-amber-300 text-black cursor-pointer'
                                : 'bg-white/5 border-white/10 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {maxed ? 'MAXED' : `${cost} CR`}
                        </button>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-slate-400">
                      Next Circuit: <strong className="text-slate-200">{careerTrackMeta.circuitName}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.blur();
                        onResetCareer(selectedTeam, selectedDriverSlot);
                      }}
                      className="text-[10px] font-bold text-slate-400 hover:text-white underline cursor-pointer"
                    >
                      New Career ({activeDriver.driverCode})
                    </button>
                  </div>
                </div>
              )}

              {careerSubTab === 'WDC' && (
                <div className="mt-2 max-h-[195px] overflow-y-auto space-y-0.5 pr-1">
                  {careerState.driverStandings.map((d, idx) => (
                    <div
                      key={d.driverId}
                      className={`flex items-center justify-between px-2 py-1 rounded-xs text-[10px] ${
                        d.isPlayer ? 'bg-[#e11d48]/25 border border-[#e11d48]/60 text-white font-bold' : 'bg-black/40 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 font-mono text-slate-400">{idx + 1}</span>
                        <span className="w-1 h-3 rounded-xs" style={{ backgroundColor: d.teamColor }} />
                        <span className="font-mono text-slate-400">#{d.carNumber}</span>
                        <span className="font-bold">{d.driverName}</span>
                        <span className="text-[9px] text-slate-400">{d.teamShortCode}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="text-[9px] text-slate-400">{d.wins}W</span>
                        <span className="font-black text-white w-8 text-right">{d.points}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {careerSubTab === 'WCC' && (
                <div className="mt-2 max-h-[195px] overflow-y-auto space-y-0.5 pr-1">
                  {careerState.constructorStandings.map((c, idx) => (
                    <div
                      key={c.teamId}
                      className={`flex items-center justify-between px-2 py-1 rounded-xs text-[10px] ${
                        c.teamId === careerState.playerTeamId
                          ? 'bg-white/14 border border-white/35 text-white font-bold'
                          : 'bg-black/40 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 font-mono text-slate-400">{idx + 1}</span>
                        <span className="w-1.5 h-3 rounded-xs" style={{ backgroundColor: c.teamColor }} />
                        <span className="font-bold">{c.teamName}</span>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="text-[9px] text-slate-400">{c.wins}W</span>
                        <span className="font-black text-white w-8 text-right">{c.points}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Track Weather Conditions Selector */}
          <div className="mt-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-bold tracking-[0.16em] text-slate-300 uppercase">
                Track Weather
              </span>
              <span className="text-[9px] font-bold tracking-wider text-sky-300">
                {selectedWeather === 'RAIN' || selectedWeather === 'STORM'
                  ? 'Inter / Full Wet Tyres Advised'
                  : selectedWeather === 'DRIZZLE'
                    ? 'Damp Surface · Inter Ready'
                    : selectedWeather === 'DYNAMIC'
                      ? 'Dynamic Weather Evolution'
                      : 'Dry Slick Conditions'}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {WEATHER_MODES.map((wm) => {
                const active = selectedWeather === wm.id;
                return (
                  <button
                    key={wm.id}
                    type="button"
                    data-weather={wm.id}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectWeather(wm.id);
                    }}
                    className={`flex flex-col items-center py-1 px-1 rounded-sm border transition-colors cursor-pointer ${
                      active
                        ? wm.id === 'RAIN' || wm.id === 'STORM'
                          ? 'bg-sky-500/25 border-sky-400 text-white'
                          : 'bg-white/15 border-white/75 text-white'
                        : 'bg-black/45 border-white/12 text-slate-300 hover:border-white/35'
                    }`}
                  >
                    <span className="text-[10px] font-black tracking-wide">{wm.label}</span>
                    <span className="text-[8px] text-slate-400 leading-none mt-0.5">{wm.badge}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Starting Tyre Compound (Dry + Wet Strategy) */}
          <div className="mt-2 pt-2 border-t border-white/10">
            <div className="text-[10px] font-bold tracking-[0.16em] text-slate-300 uppercase mb-1">
              Starting Tyre Compound
            </div>
            <div className="grid grid-cols-5 gap-1">
              {COMPOUNDS.map((c) => {
                const spec = COMPOUND_SPECS[c];
                const active = selectedCompound === c;
                return (
                  <button
                    key={c}
                    type="button"
                    data-compound={c}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectCompound(c);
                    }}
                    className={`flex flex-col items-start px-2 py-1 rounded-sm border transition-colors cursor-pointer ${
                      active
                        ? 'bg-white/14 border-white/75 text-white'
                        : 'bg-black/45 border-white/12 text-slate-300 hover:border-white/35'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span
                        className="w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center text-[8px] font-black text-white shrink-0"
                        style={{ borderColor: spec.colorHex }}
                      >
                        {spec.shortCode}
                      </span>
                      <span className="text-[10px] font-extrabold tracking-wide">
                        {c === 'INTERMEDIATE' ? 'INTER' : c}
                      </span>
                    </div>
                    <span className="text-[8px] text-slate-400 mt-0.5 truncate w-full">
                      {c === 'SOFT'
                        ? 'Max Dry'
                        : c === 'MEDIUM'
                          ? 'Balanced'
                          : c === 'HARD'
                            ? 'Endurance'
                            : c === 'INTERMEDIATE'
                              ? 'Damp/Rain'
                              : 'Heavy Rain'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Steering Sensitivity Slider */}
          <div className="mt-2 pt-2 border-t border-white/10 flex items-center gap-3">
            <label
              htmlFor="title-steer-sensitivity"
              className="text-[10px] font-bold tracking-[0.14em] text-slate-300 uppercase shrink-0"
            >
              Steer Sensitivity
            </label>
            <input
              id="title-steer-sensitivity"
              data-testid="title-steer-slider"
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={steeringSensitivity}
              onChange={(e) => onChangeSteeringSensitivity(parseFloat(e.target.value))}
              className="flex-1 accent-[#e11d48] cursor-pointer h-1.5 bg-slate-800 rounded-xs"
            />
            <span className="text-[11px] font-mono font-bold tabular-nums text-white w-10 text-right" data-testid="title-steer-value">
              {steeringSensitivity.toFixed(2)}×
            </span>
          </div>

          {modeTab === 'QUICK' ? (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartQuickRace();
              }}
              className="mt-2.5 w-full bg-[#e11d48] hover:bg-[#be123c] active:bg-[#9f1239] text-white font-black tracking-[0.15em] uppercase text-xs py-2.5 px-6 rounded-sm transition-colors cursor-pointer shadow-lg"
            >
              Start {activeMeta.name} GP · #{activeDriver.carNumber} {activeDriver.driverCode}
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              data-testid="career-start-round"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartCareerRound();
              }}
              className="mt-2.5 w-full bg-[#e11d48] hover:bg-[#be123c] active:bg-[#9f1239] text-white font-black tracking-[0.15em] uppercase text-xs py-2.5 px-6 rounded-sm transition-colors cursor-pointer shadow-lg"
            >
              {careerState.seasonCompleted
                ? `Re-Run Finale · ${careerTrackMeta.name}`
                : `Start Round ${careerState.currentRound + 1}: ${careerTrackMeta.name} GP`}
            </button>
          )}
        </div>
      </div>

      {/* Bottom Safe-Margin Single Flat Control Hint Line */}
      <div className="text-center text-[11px] font-semibold tracking-wider text-slate-200/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
        WASD / Arrows or Gamepad Drive · Space Brake / Pit Gun · Shift ERS · Q DRS · B Box · C Camera · G Weather · Esc Pause
      </div>
    </div>
  );
};
