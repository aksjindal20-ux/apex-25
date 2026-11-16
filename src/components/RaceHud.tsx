import React, { useEffect, useMemo, useState } from 'react';
import { COMPOUND_SPECS } from '../game/physics';
import { TRACK_INSTANCES } from '../game/track';
import type { HudSnapshot, TyreCompound } from '../game/types';
import { InputTelemetryPanel } from './InputTelemetryPanel';
import { TyreTelemetryPanel } from './TyreTelemetryPanel';

interface RaceHudProps {
  hud: HudSnapshot;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onCycleWeather: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTogglePit: () => void;
  onSelectPitCompound: (c: TyreCompound) => void;
  onChangeSteeringSensitivity: (value: number) => void;
}

function formatLapTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '--:--.--';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${mins}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function getTempColor(temp: number, compound: TyreCompound): string {
  const spec = COMPOUND_SPECS[compound];
  if (temp < spec.optimalTempMin - 8) return '#38bdf8';
  if (temp <= spec.optimalTempMax) return '#22c55e';
  if (temp <= spec.optimalTempMax + 10) return '#eab308';
  return '#ef4444';
}

export const RaceHud: React.FC<RaceHudProps> = ({
  hud,
  onToggleMute,
  onCycleCamera,
  onCycleWeather,
  onPause,
  onRestart,
  onTogglePit,
  onSelectPitCompound,
  onChangeSteeringSensitivity,
}) => {
  const [showInputTelemetry, setShowInputTelemetry] = useState(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyT' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        setShowInputTelemetry((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Precompute SVG track minimap path + FIA green DRS zone arcs whenever active track changes.
  const minimapData = useMemo(() => {
    const activeTrack = TRACK_INSTANCES[hud.trackId] ?? TRACK_INSTANCES.MONZA;
    const pts = activeTrack.samples;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 28;
    const width = maxX - minX + pad * 2;
    const height = maxZ - minZ + pad * 2;
    const scale = 128 / Math.max(1, width, height);
    const toSvg = (x: number, z: number) => ({
      sx: (maxX - x + pad) * scale + 6,
      sy: (maxZ - z + pad) * scale + 6,
    });

    const trackPath =
      pts
        .filter((_, idx) => idx % 4 === 0)
        .map((p, i) => {
          const { sx, sy } = toSvg(p.x, p.z);
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z';

    const pitPath = activeTrack.pitSamples
      .filter((_, idx) => idx % 4 === 0)
      .map((p, i) => {
        const { sx, sy } = toSvg(p.x, p.z);
        return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ');

    const drsPaths = activeTrack.drsZones.map((zone) => {
      const zonePts = pts.filter((p) => {
        if (zone.startT > zone.endT) {
          return p.t >= zone.startT || p.t <= zone.endT;
        }
        return p.t >= zone.startT && p.t <= zone.endT;
      });
      // Order points cleanly if zone wraps past 0
      const ordered =
        zone.startT > zone.endT
          ? [
              ...zonePts.filter((p) => p.t >= zone.startT),
              ...zonePts.filter((p) => p.t <= zone.endT),
            ]
          : zonePts;
      return ordered
        .filter((_, idx) => idx % 3 === 0 || idx === ordered.length - 1)
        .map((p, i) => {
          const { sx, sy } = toSvg(p.x, p.z);
          return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ');
    });

    return { trackPath, pitPath, drsPaths, toSvg };
  }, [hud.trackId]);

  // Smart compact leaderboard slice for 22 cars: show Top 3 + local battle window around player
  const visibleStandings = useMemo(() => {
    const all = hud.standings;
    if (all.length <= 9) return all;
    const pickedIds = new Set<string>();
    for (let i = 0; i < Math.min(3, all.length); i++) pickedIds.add(all[i].id);
    const playerIdx = all.findIndex((s) => s.isPlayer);
    const center = playerIdx >= 0 ? playerIdx : all.length - 1;
    const start = Math.max(3, center - 2);
    const end = Math.min(all.length - 1, start + 5);
    const adjStart = Math.max(3, end - 5);
    for (let i = adjStart; i <= end; i++) pickedIds.add(all[i].id);
    return all.filter((s) => pickedIds.has(s.id));
  }, [hud.standings]);

  const rpmRatio = Math.max(0, Math.min(1, (hud.rpm - 4800) / 8400));
  const activeLeds = Math.round(rpmRatio * 12);
  const compoundSpec = COMPOUND_SPECS[hud.tyres.compound];

  const corners: Array<{ label: string; temp: number; condition: number }> = [
    { label: 'FL', ...hud.tyres.fl },
    { label: 'FR', ...hud.tyres.fr },
    { label: 'RL', ...hud.tyres.rl },
    { label: 'RR', ...hud.tyres.rr },
  ];

  const speedBurstAlpha =
    hud.speedKmh > 165 ? Math.min(0.62, ((hud.speedKmh - 165) / 160) * 0.62) : 0;
  const visorRainAlpha =
    hud.weather.rainIntensity > 0.08 ? Math.min(0.85, 0.22 + hud.weather.rainIntensity * 0.63) : 0;

  return (
    <div className="fixed inset-0 pointer-events-none z-10 p-4 md:p-5 flex flex-col justify-between">
      {/* Peripheral High-Speed Radial Motion Streaks (>165 km/h) */}
      {speedBurstAlpha > 0.01 && (
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 1000"
          preserveAspectRatio="none"
          className="fixed inset-0 w-full h-full pointer-events-none"
          style={{ opacity: speedBurstAlpha }}
        >
          {Array.from({ length: 28 }).map((_, idx) => {
            const ang = (idx / 28) * Math.PI * 2;
            const x1 = 500 + Math.cos(ang) * 355;
            const y1 = 500 + Math.sin(ang) * 355;
            const x2 = 500 + Math.cos(ang) * 580;
            const y2 = 500 + Math.sin(ang) * 580;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={idx % 3 === 0 ? '#38bdf8' : '#f8fafc'}
                strokeWidth={idx % 2 === 0 ? 2.2 : 1.3}
                strokeLinecap="round"
                opacity={0.45 + (idx % 3) * 0.16}
              />
            );
          })}
        </svg>
      )}

      {/* Outer Visor Raindrop Streaks & Water Glaze during Rain / Storm */}
      {visorRainAlpha > 0.02 && (
        <svg
          aria-hidden="true"
          viewBox="0 0 1000 600"
          preserveAspectRatio="none"
          data-testid="hud-rain-overlay"
          className="fixed inset-0 w-full h-full pointer-events-none"
          style={{ opacity: visorRainAlpha }}
        >
          {[
            [62, 74, 4.5, 22],
            [118, 165, 3.2, 16],
            [148, 412, 4.0, 24],
            [86, 490, 3.6, 18],
            [215, 58, 3.0, 14],
            [785, 68, 3.5, 19],
            [868, 134, 4.4, 24],
            [932, 248, 3.8, 20],
            [892, 435, 4.2, 22],
            [810, 518, 3.2, 16],
            [952, 82, 3.0, 15],
            [44, 295, 4.2, 21],
          ].map(([cx, cy, rx, ry], i) => (
            <g key={i}>
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry * 0.35} fill="rgba(224,242,254,0.42)" />
              <line
                x1={cx}
                y1={cy}
                x2={cx + 6}
                y2={cy + ry * 1.4}
                stroke="rgba(186,230,253,0.48)"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          ))}
        </svg>
      )}

      {/* Top Row: Broadcast Position/Lap Tower (Left) + Status/Radio (Center) + Minimap & Utility Controls (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Broadcast Timing Tower */}
        <div className="bg-[#0b0f17]/90 border border-white/15 rounded-sm px-3.5 py-2.5 min-w-[276px] shadow-xl">
          <div className="flex items-center justify-between gap-2.5 mb-1">
            <span className="text-[9px] font-black tracking-[0.18em] text-[#e11d48] uppercase shrink-0" data-testid="hud-track">
              {hud.trackName} GP
            </span>
            <span
              className="text-[9px] font-black tracking-wider px-1.5 py-0.5 rounded-xs text-white truncate max-w-[165px]"
              style={{ backgroundColor: `${hud.teamColor}44`, borderColor: hud.teamColor, borderWidth: 1 }}
              data-testid="hud-team"
            >
              {hud.driverName} · {hud.teamName}
            </span>
          </div>
          <div className="flex items-baseline justify-between border-b border-white/12 pb-1.5">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-bold tracking-[0.18em] text-slate-400">POS</span>
              <span className="text-2xl font-black italic tabular-nums text-white" data-testid="hud-position">
                P{hud.race.position}
              </span>
              <span className="text-xs font-bold text-slate-400">/{hud.race.totalCars}</span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[10px] font-bold tracking-[0.18em] text-slate-400">LAP</span>
              <span className="text-xl font-black tabular-nums text-white" data-testid="hud-lap">
                {hud.race.lap}/{hud.race.totalLaps}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1.5 text-xs">
            <div>
              <div className="text-[9px] font-bold tracking-[0.16em] text-slate-400">CURRENT</div>
              <div className="font-mono font-bold tabular-nums text-white text-sm">
                {formatLapTime(hud.race.currentLapTime)}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-bold tracking-[0.16em] text-slate-400">BEST LAP</div>
              <div className="font-mono font-bold tabular-nums text-emerald-400 text-sm">
                {formatLapTime(hud.race.bestLapTime)}
              </div>
            </div>
          </div>

          {/* Live 22-Driver Smart Broadcast Timing Slice */}
          <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-0.5">
            {visibleStandings.map((s, idx) => {
              const prevPos = idx > 0 ? visibleStandings[idx - 1].position : s.position - 1;
              const hasGapBreak = s.position - prevPos > 1;
              return (
                <React.Fragment key={s.id}>
                  {hasGapBreak && (
                    <div className="text-[8px] text-center text-slate-500 tracking-widest leading-none py-0.5">
                      • • •
                    </div>
                  )}
                  <div
                    className={`flex items-center justify-between text-[10px] px-1.5 py-0.5 rounded-xs ${
                      s.isPlayer ? 'bg-white/15 text-white font-bold' : 'text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-4 tabular-nums text-slate-400 font-bold">{s.position}</span>
                      <span className="w-1 h-3 rounded-xs" style={{ backgroundColor: s.teamColor }} />
                      <span className="tracking-wider font-bold">{s.shortName}</span>
                      <span className="text-[8px] text-slate-400 font-semibold">{s.teamCode}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-[8px] font-black px-1 rounded-xs border"
                        style={{
                          color: COMPOUND_SPECS[s.compound].colorHex,
                          borderColor: COMPOUND_SPECS[s.compound].colorHex,
                        }}
                      >
                        {COMPOUND_SPECS[s.compound].shortCode}
                      </span>
                      <span className="font-mono tabular-nums text-[9px] text-slate-400 w-10 text-right">
                        {s.position === 1 ? 'LEAD' : `+${s.gapSeconds.toFixed(1)}s`}
                      </span>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {/* Center Transient Status: Start Lights / Flag Banners / Pit Interactive */}
        <div className="flex flex-col items-center gap-2">
          {hud.race.startCountdown > 0 && (
            <div className="bg-[#0b0f17]/95 border border-white/20 px-5 py-3 rounded-sm shadow-2xl">
              <div className="flex items-center gap-3">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <span
                    key={idx}
                    className={`w-6 h-6 rounded-full border-2 ${
                      idx < hud.race.lightsLit
                        ? 'bg-red-500 border-red-300 shadow-[0_0_12px_rgba(239,68,68,0.9)]'
                        : 'bg-zinc-900 border-zinc-700'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}

          {hud.flags.activeBanner && (
            <div
              data-testid="hud-flag-banner"
              className={`px-4 py-1.5 rounded-sm font-black tracking-[0.18em] text-xs uppercase border shadow-xl ${
                hud.flags.activeBanner.status === 'CHECKERED'
                  ? 'bg-[#f8fafc] text-[#0f172a] border-[#0f172a]'
                  : hud.flags.activeBanner.status === 'BLUE'
                    ? 'bg-[#0284c7] text-white border-[#7dd3fc]'
                    : 'bg-[#facc15] text-[#09090b] border-[#fef08a]'
              }`}
            >
              {hud.flags.activeBanner.status === 'DOUBLE_YELLOW'
                ? 'DOUBLE YELLOW · '
                : hud.flags.activeBanner.status === 'YELLOW'
                  ? 'YELLOW FLAG · '
                  : ''}
              {hud.flags.activeBanner.text}
            </div>
          )}

          {hud.pitLimiter && !hud.pit.active && (
            <div className="bg-amber-500 text-black font-black tracking-[0.18em] text-xs px-4 py-1.5 rounded-sm shadow-lg uppercase">
              Pit Limiter Active · 80 km/h · Drive Into Yellow Pit Box
            </div>
          )}

          {hud.puddleAquaplane && (
            <div
              data-testid="hud-aquaplane-alert"
              className="bg-sky-500/90 text-slate-950 font-black tracking-[0.16em] text-[11px] px-3.5 py-1 rounded-sm border border-sky-200 shadow-lg uppercase"
            >
              Standing Water · Aquaplaning Risk
            </div>
          )}

          {hud.pit.requested && !hud.inPitLane && (
            <div className="bg-[#0b0f17]/92 border border-amber-400/70 text-amber-300 font-bold tracking-[0.14em] text-xs px-4 py-1.5 rounded-sm uppercase">
              Box This Lap · Next: {hud.pit.nextCompound} · Pit Entry Left Before Final Corner
            </div>
          )}

          {hud.pit.active && (
            <div className="bg-[#0b0f17]/95 border-2 border-amber-400 px-6 py-4 rounded-sm shadow-2xl min-w-[300px] text-center">
              <div className="text-[11px] font-black tracking-[0.2em] text-amber-400 uppercase">
                Pit Stop In Progress · Fitting {hud.pit.nextCompound}
              </div>
              <div className="text-3xl font-black font-mono tabular-nums text-white mt-1">
                {hud.pit.timer.toFixed(2)}s
              </div>
              <div className="grid grid-cols-4 gap-2 mt-3">
                {['FL', 'FR', 'RL', 'RR'].map((lbl, idx) => (
                  <div
                    key={lbl}
                    className={`py-1 text-[11px] font-black rounded-xs border ${
                      hud.pit.wheelsDone[idx]
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                        : 'bg-white/5 border-white/15 text-slate-400'
                    }`}
                  >
                    {lbl} {hud.pit.wheelsDone[idx] ? 'OK' : '...'}
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <div className="h-2.5 bg-slate-800 rounded-xs overflow-hidden relative border border-white/15">
                  <div
                    className="absolute top-0 bottom-0 bg-emerald-500/45"
                    style={{ left: '25%', width: '40%' }}
                  />
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.min(100, (hud.pit.timer / hud.pit.duration) * 100)}%` }}
                  />
                </div>
                <div className="text-[10px] font-bold tracking-wider text-slate-300 mt-1.5">
                  {hud.pit.timedBonusHit
                    ? 'PERFECT WHEEL GUN SYNC! (-0.75s)'
                    : 'PRESS [SPACE] IN GREEN ZONE FOR FAST STOP'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right Utility Buttons + Track Minimap (with green DRS Zone Arcs) */}
        <div className="flex flex-col items-end gap-2.5">
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              data-testid="telemetry-toggle"
              aria-label={showInputTelemetry ? 'Hide Input Telemetry' : 'Show Input Telemetry'}
              aria-pressed={showInputTelemetry}
              onClick={(e) => {
                e.currentTarget.blur();
                setShowInputTelemetry((prev) => !prev);
              }}
              className={`border px-2.5 py-2 rounded-sm text-[11px] font-bold tracking-wider flex items-center gap-1.5 cursor-pointer ${
                showInputTelemetry
                  ? 'bg-[#0b0f17]/90 hover:bg-white/15 border-sky-400/60 text-sky-300'
                  : 'bg-[#0b0f17]/90 hover:bg-white/15 border-white/15 text-slate-400'
              }`}
            >
              <span>TELEM [T]</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              data-testid="weather-toggle"
              aria-label={`Cycle Weather (${hud.weather.condition})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleWeather();
              }}
              className={`border px-2.5 py-2 rounded-sm text-[11px] font-bold tracking-wider flex items-center gap-1.5 cursor-pointer ${
                hud.weather.condition === 'DRY'
                  ? 'bg-[#0b0f17]/90 hover:bg-white/15 border-white/15 text-amber-300'
                  : hud.weather.condition === 'DRIZZLE'
                    ? 'bg-[#0b0f17]/90 hover:bg-white/15 border-sky-400/50 text-sky-300'
                    : 'bg-sky-950/90 hover:bg-sky-900/90 border-sky-400 text-sky-200'
              }`}
            >
              <span>{hud.weather.condition} [G]</span>
              <span className="font-mono text-[10px] text-slate-300">
                {Math.round(hud.weather.trackWetness * 100)}%W
              </span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={`Cycle Camera (${hud.cameraMode})`}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="bg-[#0b0f17]/90 hover:bg-white/15 border border-white/15 text-white px-2.5 py-2 rounded-sm text-[11px] font-bold tracking-wider flex items-center gap-1.5 cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
                <path d="M23 7l-7 5 7 5V7z" />
                <rect x="1" y="5" width="15" height="14" rx="2" />
              </svg>
              <span>{hud.cameraMode}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute Audio' : 'Mute Audio'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="bg-[#0b0f17]/90 hover:bg-white/15 border border-white/15 text-white p-2 rounded-sm cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                {hud.muted ? (
                  <line x1="23" y1="9" x2="17" y2="15" />
                ) : (
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                )}
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart Race"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="bg-[#0b0f17]/90 hover:bg-white/15 border border-white/15 text-white p-2 rounded-sm cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Race"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="bg-[#0b0f17]/90 hover:bg-white/15 border border-white/15 text-white p-2 rounded-sm cursor-pointer"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
                <rect x="6" y="4" width="4" height="16" />
                <rect x="14" y="4" width="4" height="16" />
              </svg>
            </button>
          </div>

          {/* Live Circuit Minimap + Surface Weather Readout */}
          <div className="bg-[#0b0f17]/88 border border-white/15 rounded-sm p-2 shadow-xl">
            <svg width="140" height="140" viewBox="0 0 140 140" aria-label="Circuit Minimap">
              <path d={minimapData.trackPath} fill="none" stroke="#475569" strokeWidth="5" strokeLinejoin="round" />
              {minimapData.drsPaths.map((dp, i) => (
                <path key={i} d={dp} fill="none" stroke="#22c55e" strokeWidth="4" strokeLinecap="round" />
              ))}
              <path d={minimapData.pitPath} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="3 2" />
              {hud.standings.map((car) => {
                const { sx, sy } = minimapData.toSvg(car.x, car.z);
                return (
                  <circle
                    key={car.id}
                    cx={sx}
                    cy={sy}
                    r={car.isPlayer ? 4.4 : 2.3}
                    fill={car.isPlayer ? '#e11d48' : car.teamColor}
                    stroke="#ffffff"
                    strokeWidth={car.isPlayer ? 1.5 : 0.6}
                  />
                );
              })}
            </svg>
            <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[9px] font-mono text-slate-300 gap-1.5">
              <span>TRACK {Math.round(hud.weather.trackTemp)}°C</span>
              <span className="text-amber-300 font-bold" data-testid="hud-evolution">
                EVO {hud.trackEvolutionPct}%
              </span>
              <span className={hud.weather.gripMultiplier < 0.9 ? 'text-sky-300 font-bold' : 'text-emerald-300 font-bold'}>
                GRIP {Math.round(hud.weather.gripMultiplier * 100)}%
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded-xs border border-white/10 bg-black/45">
              <span className="text-slate-400">LINE</span>
              <span
                data-testid="hud-surface-zone"
                className={
                  hud.evoSurfaceZone === 'GROOVE'
                    ? 'text-emerald-300'
                    : hud.evoSurfaceZone === 'MARBLES'
                      ? 'text-orange-400'
                      : hud.evoSurfaceZone === 'WET_GROOVE'
                        ? 'text-sky-300'
                        : 'text-slate-300'
                }
              >
                {hud.evoSurfaceZone === 'GROOVE'
                  ? `GROOVE ${hud.evoGripDeltaPct >= 0 ? `+${hud.evoGripDeltaPct}%` : `${hud.evoGripDeltaPct}%`}`
                  : hud.evoSurfaceZone === 'MARBLES'
                    ? `MARBLES ${hud.evoGripDeltaPct}%`
                    : hud.evoSurfaceZone === 'WET_GROOVE'
                      ? `WET LINE ${hud.evoGripDeltaPct}%`
                      : 'CLEAN ASPHALT'}
              </span>
            </div>
            <div className="mt-1 grid grid-cols-3 gap-1 text-[8px] font-black tracking-wider text-center">
              {hud.flags.sectorFlags.map((sf) => {
                const cls =
                  sf.status === 'GREEN'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : sf.status === 'BLUE'
                      ? 'bg-sky-500/30 text-sky-200 border-sky-400'
                      : sf.status === 'CHECKERED'
                        ? 'bg-white text-black border-white'
                        : 'bg-amber-400 text-black border-amber-300';
                return (
                  <span key={sf.sector} className={`py-0.5 rounded-xs border ${cls}`}>
                    S{sf.sector} {sf.status === 'DOUBLE_YELLOW' ? '2Y' : sf.status === 'CHECKERED' ? 'CHK' : sf.status[0]}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Tyre Management Telemetry (Bottom-Left) + F1 Steering Speed/Gear/ERS/DRS (Bottom-Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: 4-Corner Tyre Management & Pit Strategy */}
        <div className="bg-[#0b0f17]/90 border border-white/15 rounded-sm p-3 pointer-events-auto shadow-xl min-w-[260px]">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span
                className="w-5 h-5 rounded-full border-2 flex items-center justify-center text-[10px] font-black text-white"
                style={{ borderColor: compoundSpec.colorHex }}
              >
                {compoundSpec.shortCode}
              </span>
              <div>
                <div className="text-[10px] font-bold tracking-[0.16em] text-slate-400">TYRES</div>
                <div className="text-xs font-extrabold text-white">{compoundSpec.label.toUpperCase()}</div>
              </div>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePit();
              }}
              className={`px-2.5 py-1 rounded-xs text-[10px] font-black tracking-wider border cursor-pointer ${
                hud.pit.requested
                  ? 'bg-amber-400 text-black border-amber-300'
                  : 'bg-white/8 text-white border-white/20 hover:bg-white/15'
              }`}
            >
              {hud.pit.requested ? 'BOX ON [B]' : 'BOX [B]'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {corners.map((c) => {
              const tColor = getTempColor(c.temp, hud.tyres.compound);
              return (
                <div
                  key={c.label}
                  className="bg-black/45 border border-white/10 px-2 py-1 rounded-xs flex items-center justify-between"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-4 rounded-xs" style={{ backgroundColor: tColor }} />
                    <span className="text-[10px] font-bold text-slate-300">{c.label}</span>
                  </div>
                  <div className="text-right font-mono tabular-nums leading-tight">
                    <div className="text-[11px] font-bold text-white">{c.condition}%</div>
                    <div className="text-[9px] text-slate-400">{c.temp}°C</div>
                  </div>
                </div>
              );
            })}
          </div>

          <TyreTelemetryPanel
            compound={hud.tyres.compound}
            stintTimeSeconds={hud.stintTimeSeconds}
            telemetry={hud.tyreTelemetry}
          />

          {/* Next Pit Compound Quick Select (1..5 Dry & Wet) */}
          <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-1.5">
            <span className="text-[9px] font-bold tracking-wider text-slate-400">PIT TYRE:</span>
            <div className="flex items-center gap-1">
              {(['SOFT', 'MEDIUM', 'HARD', 'INTERMEDIATE', 'WET'] as TyreCompound[]).map((comp, idx) => {
                const active = hud.pit.nextCompound === comp;
                return (
                  <button
                    key={comp}
                    type="button"
                    tabIndex={-1}
                    title={`${comp} [${idx + 1}]`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectPitCompound(comp);
                    }}
                    className={`px-1.5 py-0.5 text-[10px] font-black rounded-xs border cursor-pointer ${
                      active
                        ? 'bg-white/20 text-white border-white/60'
                        : 'bg-black/40 text-slate-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {idx + 1}:{COMPOUND_SPECS[comp].shortCode}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom-Center: Live Scrolling Input Telemetry Overlay (Throttle, Brake, Steering, ERS/DRS) */}
        {showInputTelemetry && (
          <div className="hidden md:flex justify-center flex-1 min-w-0 pointer-events-none">
            <InputTelemetryPanel
              throttle={hud.throttle}
              brake={hud.brake}
              steerInput={hud.steerInput}
              ersCharge={hud.ersCharge}
              ersDeploying={hud.ersDeploying}
              drsOpen={hud.drsOpen}
              telemetry={hud.inputTelemetry}
            />
          </div>
        )}

        {/* Bottom-Right: F1 Power Unit, Speed, Gear, RPM LEDs, ERS, DRS, Slipstream & Pad */}
        <div className="bg-[#0b0f17]/90 border border-white/15 rounded-sm p-3.5 min-w-[275px] shadow-xl">
          <div className="grid grid-cols-12 gap-1 mb-2.5">
            {Array.from({ length: 12 }).map((_, i) => {
              const lit = i < activeLeds;
              const col = i < 4 ? '#22c55e' : i < 8 ? '#ef4444' : '#3b82f6';
              return (
                <span
                  key={i}
                  className="h-1.5 rounded-xs"
                  style={{ backgroundColor: lit ? col : '#1e293b' }}
                />
              );
            })}
          </div>

          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-[10px] font-bold tracking-[0.18em] text-slate-400">SPEED KM/H</div>
              <div
                className="text-4xl font-black font-mono tabular-nums text-white leading-none mt-0.5"
                data-testid="hud-speed"
              >
                {hud.speedKmh}
              </div>
            </div>
            <div className="text-center px-3 py-1 bg-black/50 border border-white/15 rounded-xs">
              <div className="text-[9px] font-bold tracking-[0.16em] text-slate-400">GEAR</div>
              <div className="text-2xl font-black font-mono tabular-nums text-amber-400 leading-none">
                {hud.reverseGear ? 'R' : hud.gear === 0 ? 'N' : hud.gear}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] font-bold tracking-[0.14em] text-slate-400">LAT G</div>
              <div className="text-sm font-black font-mono tabular-nums text-slate-200">
                {hud.lateralG.toFixed(1)}G
              </div>
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            <div className="flex items-center gap-2 text-[10px]">
              <span className="w-8 font-bold text-slate-400">THR</span>
              <div className="flex-1 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div className="h-full bg-emerald-400" style={{ width: `${hud.throttle * 100}%` }} />
              </div>
              <span className="w-8 font-bold text-slate-400 text-right">BRK</span>
              <div className="w-16 h-1.5 bg-slate-800 rounded-xs overflow-hidden">
                <div className="h-full bg-red-500" style={{ width: `${hud.brake * 100}%` }} />
              </div>
            </div>

            <div className="flex items-center gap-2 text-[10px]">
              <span className="w-8 font-bold text-cyan-400">ERS</span>
              <div className="flex-1 h-2 bg-slate-800 rounded-xs overflow-hidden">
                <div
                  className={`h-full ${hud.ersDeploying ? 'bg-amber-400' : 'bg-cyan-400'}`}
                  style={{ width: `${hud.ersCharge}%` }}
                />
              </div>
              <span className="font-mono font-bold tabular-nums text-cyan-300 w-9 text-right">
                {hud.ersCharge}%
              </span>
            </div>
          </div>

          {/* DRS / ERS / Slipstream / Controller Badges */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-black tracking-wider">
            <span
              data-testid="hud-drs-badge"
              className={`px-2 py-0.5 rounded-xs border ${
                hud.drsOpen
                  ? 'bg-emerald-500 text-black border-emerald-300'
                  : hud.drsAvailable
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400'
                    : 'bg-white/5 text-slate-500 border-white/10'
              }`}
            >
              {hud.drsOpen ? 'DRS OPEN' : hud.drsAvailable ? 'DRS READY [Q]' : 'DRS ZONE LOCKED'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-xs border ${
                hud.ersDeploying
                  ? 'bg-amber-400 text-black border-amber-200'
                  : 'bg-white/5 text-slate-400 border-white/10'
              }`}
            >
              {hud.ersDeploying ? 'ERS DEPLOY' : 'ERS [SHIFT]'}
            </span>
            {hud.slipstreamActive && (
              <span className="px-2 py-0.5 rounded-xs border bg-sky-500/25 text-sky-300 border-sky-400">
                SLIPSTREAM
              </span>
            )}
            {hud.gamepadConnected && (
              <span className="px-2 py-0.5 rounded-xs border bg-violet-500/25 text-violet-200 border-violet-400">
                PAD
              </span>
            )}
          </div>

          {/* Live Steering Sensitivity Adjustment */}
          <div className="mt-2 pt-2 border-t border-white/10 flex items-center gap-2 pointer-events-auto">
            <label htmlFor="hud-steer-sensitivity" className="text-[9px] font-bold tracking-wider text-slate-400 uppercase shrink-0">
              STEER
            </label>
            <input
              id="hud-steer-sensitivity"
              data-testid="hud-steer-slider"
              tabIndex={-1}
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={hud.steeringSensitivity}
              onChange={(e) => {
                onChangeSteeringSensitivity(parseFloat(e.target.value));
              }}
              onPointerUp={(e) => e.currentTarget.blur()}
              onKeyDown={(e) => {
                if (e.code.startsWith('Arrow')) {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className="flex-1 accent-[#e11d48] cursor-pointer h-1.5 bg-slate-800 rounded-xs"
            />
            <span className="font-mono font-bold tabular-nums text-[10px] text-white w-9 text-right" data-testid="hud-steer-value">
              {hud.steeringSensitivity.toFixed(2)}×
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
