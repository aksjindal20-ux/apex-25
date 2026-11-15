import React from 'react';
import { COMPOUND_SPECS } from '../game/physics';
import type { FinalRaceSummary } from '../game/types';

function formatTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '--:--.--';
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  const whole = Math.floor(rem);
  const hundredths = Math.floor((rem - whole) * 100);
  return `${mins}:${String(whole).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

interface PauseModalProps {
  steeringSensitivity: number;
  onChangeSteeringSensitivity: (value: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  steeringSensitivity,
  onChangeSteeringSensitivity,
  onResume,
  onRestart,
  onExit,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/72 p-4">
      <div className="bg-[#0b0f17] border border-white/20 rounded-sm p-7 max-w-sm w-full shadow-2xl">
        <div className="text-[11px] font-bold tracking-[0.2em] text-[#e11d48] uppercase">
          Session Paused
        </div>
        <h2 className="text-2xl font-black italic tracking-tight text-white mt-1">
          RACE CONTROL
        </h2>

        <div className="mt-4 bg-black/45 border border-white/10 p-3 rounded-sm">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="pause-steer-sensitivity" className="text-[10px] font-bold tracking-[0.16em] text-slate-300 uppercase">
              Steering Sensitivity
            </label>
            <span className="text-xs font-mono font-bold tabular-nums text-white">
              {steeringSensitivity.toFixed(2)}×
            </span>
          </div>
          <input
            id="pause-steer-sensitivity"
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={steeringSensitivity}
            onChange={(e) => onChangeSteeringSensitivity(parseFloat(e.target.value))}
            className="w-full accent-[#e11d48] cursor-pointer h-1.5 bg-slate-800 rounded-xs"
          />
        </div>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full bg-[#e11d48] hover:bg-[#be123c] text-white font-black tracking-[0.14em] uppercase text-xs py-3 rounded-sm cursor-pointer"
          >
            Resume Race
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full bg-white/10 hover:bg-white/20 text-white font-bold tracking-[0.14em] uppercase text-xs py-3 rounded-sm border border-white/15 cursor-pointer"
          >
            Restart Grand Prix
          </button>
          <button
            type="button"
            onClick={onExit}
            className="w-full bg-transparent hover:bg-white/10 text-slate-300 font-bold tracking-[0.14em] uppercase text-xs py-3 rounded-sm border border-white/10 cursor-pointer"
          >
            Exit To Paddock
          </button>
        </div>
      </div>
    </div>
  );
};

interface RaceFinishModalProps {
  summary: FinalRaceSummary;
  careerSeasonCompleted?: boolean;
  onNextRound?: () => void;
  onPlayAgain: () => void;
  onExit: () => void;
}

export const RaceFinishModal: React.FC<RaceFinishModalProps> = ({
  summary,
  careerSeasonCompleted = false,
  onNextRound,
  onPlayAgain,
  onExit,
}) => {
  const isPodium = summary.position <= 3;
  const podiumTop3 = summary.classification.slice(0, 3);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-start bg-black/28 p-4 md:p-7 pointer-events-none">
      {/* Left-Docked Podium Classification Card so 3D Podium Ceremony orbits clearly on the right */}
      <div
        data-testid="race-finish-modal"
        className="bg-[#0b0f17]/94 border border-white/20 rounded-sm p-5 max-w-[500px] w-full max-h-[calc(100vh-36px)] flex flex-col shadow-2xl pointer-events-auto"
      >
        <div className="text-[10px] font-bold tracking-[0.2em] text-[#e11d48] uppercase">
          Checkered Flag · {summary.trackName} GP · {summary.driverName} ({summary.teamName})
        </div>
        <h2 className="text-2xl md:text-3xl font-black italic tracking-tight text-white mt-0.5">
          {summary.position === 1
            ? 'GRAND PRIX WINNER'
            : isPodium
              ? `P${summary.position} PODIUM FINISH`
              : `CLASSIFIED P${summary.position}`}
        </h2>

        {/* Official Podium Top 3 Banner */}
        {podiumTop3.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mt-3">
            {podiumTop3.map((p) => (
              <div
                key={p.id}
                className={`border rounded-xs px-2.5 py-1.5 ${
                  p.position === 1
                    ? 'bg-amber-500/15 border-amber-400/70'
                    : p.isPlayer
                      ? 'bg-[#e11d48]/20 border-[#e11d48]'
                      : 'bg-black/45 border-white/12'
                }`}
              >
                <div className="flex items-center justify-between text-[9px] font-black tracking-wider">
                  <span className={p.position === 1 ? 'text-amber-300' : 'text-slate-300'}>
                    P{p.position}
                  </span>
                  <span className="text-slate-400">{p.teamCode}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-1 h-3 rounded-xs shrink-0" style={{ backgroundColor: p.teamColor }} />
                  <span className="text-[11px] font-black text-white truncate">{p.driverName}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Key Race Stats */}
        <div className="grid grid-cols-3 gap-2 mt-3">
          <div className="bg-black/50 border border-white/12 p-2.5 rounded-sm">
            <div className="text-[9px] font-bold tracking-[0.16em] text-slate-400">POSITION</div>
            <div className="text-xl font-black tabular-nums text-white mt-0.5">
              P{summary.position}
              <span className="text-xs text-slate-400">/{summary.totalCars}</span>
            </div>
          </div>
          <div className="bg-black/50 border border-white/12 p-2.5 rounded-sm">
            <div className="text-[9px] font-bold tracking-[0.16em] text-slate-400">RACE TIME</div>
            <div className="text-base font-black font-mono tabular-nums text-white mt-0.5">
              {formatTime(summary.totalRaceTime)}
            </div>
          </div>
          <div className="bg-black/50 border border-white/12 p-2.5 rounded-sm">
            <div className="text-[9px] font-bold tracking-[0.16em] text-slate-400">BEST LAP</div>
            <div className="text-base font-black font-mono tabular-nums text-emerald-400 mt-0.5">
              {formatTime(summary.bestLapTime)}
            </div>
          </div>
        </div>

        {/* Career Rewards Banner (if in Career Mode) */}
        {summary.careerMode && (
          <div className="mt-2.5 bg-amber-500/12 border border-amber-400/50 px-3 py-1.5 rounded-sm flex items-center justify-between text-xs">
            <span className="font-black tracking-wider text-amber-300 uppercase">Career Championship</span>
            <span className="font-mono font-black text-white">
              +{summary.careerPointsEarned} PTS · +{summary.careerCreditsEarned} CR
            </span>
          </div>
        )}

        <div className="mt-2.5 bg-black/40 border border-white/10 px-3 py-2 rounded-sm flex items-center justify-between text-[11px]">
          <span className="text-slate-400 font-bold tracking-wider">STRATEGY</span>
          <span className="text-white font-bold tabular-nums">
            {summary.stopsCompleted} {summary.stopsCompleted === 1 ? 'STOP' : 'STOPS'}
            {summary.fastestStop ? ` · BEST ${summary.fastestStop.toFixed(2)}s` : ''} ·{' '}
            {summary.compoundsUsed.join(' → ')}
          </span>
        </div>

        {/* Scrollable 22-Driver Classification */}
        <div className="mt-3 border-t border-white/12 pt-2 flex-1 min-h-0 overflow-y-auto space-y-0.5 pr-1">
          {summary.classification.map((row) => {
            const spec = COMPOUND_SPECS[row.compound];
            return (
              <div
                key={row.id}
                className={`flex items-center justify-between text-[10px] px-2 py-1 rounded-xs ${
                  row.isPlayer
                    ? 'bg-[#e11d48]/25 border border-[#e11d48]/60 text-white font-bold'
                    : 'bg-black/35 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-4 font-mono tabular-nums text-slate-400 font-bold">{row.position}</span>
                  <span className="w-1 h-3 rounded-xs shrink-0" style={{ backgroundColor: row.teamColor }} />
                  <span className="font-mono text-slate-400 w-5">#{row.carNumber}</span>
                  <span className="font-bold truncate">{row.driverName}</span>
                  <span className="text-[9px] text-slate-400 shrink-0">{row.teamCode}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                  <span
                    className="text-[8px] font-black px-1 rounded-xs border"
                    style={{ color: spec.colorHex, borderColor: spec.colorHex }}
                  >
                    {spec.shortCode}
                  </span>
                  <span className="text-slate-400 w-11 text-right">
                    {row.position === 1 ? 'WINNER' : `+${row.gapSeconds.toFixed(1)}s`}
                  </span>
                  <span className="text-amber-300 font-bold w-6 text-right">
                    {row.points > 0 ? `+${row.points}` : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex gap-2.5 shrink-0">
          {summary.careerMode && onNextRound ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextRound}
              className="flex-1 bg-[#e11d48] hover:bg-[#be123c] text-white font-black tracking-[0.14em] uppercase text-xs py-3 rounded-sm cursor-pointer"
            >
              {careerSeasonCompleted ? 'Championship Paddock' : 'Next Round · Paddock'}
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="flex-1 bg-[#e11d48] hover:bg-[#be123c] text-white font-black tracking-[0.14em] uppercase text-xs py-3 rounded-sm cursor-pointer"
            >
              Race Again
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="px-4 bg-white/10 hover:bg-white/20 text-white font-bold tracking-[0.14em] uppercase text-xs py-3 rounded-sm border border-white/15 cursor-pointer"
          >
            Paddock
          </button>
        </div>
      </div>
    </div>
  );
};
