/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { PauseModal, RaceFinishModal } from './components/Modals';
import { RaceHud } from './components/RaceHud';
import { TitleOverlay } from './components/TitleOverlay';
import {
  applyCareerRaceResult,
  CAREER_CALENDAR,
  CareerState,
  createNewCareerState,
  loadCareerState,
  purchaseCareerUpgrade,
} from './game/career';
import { F1GameEngine } from './game/engine';
import { F1_TEAM_MAP } from './game/teams';
import { TRACK_DEFINITIONS } from './game/track';
import type {
  CareerUpgrades,
  F1TeamId,
  FinalRaceSummary,
  GamePhase,
  HudSnapshot,
  TrackId,
  TyreCompound,
  WeatherMode,
} from './game/types';

function parseInitialTrack(): TrackId {
  const param = new URLSearchParams(window.location.search).get('track')?.toUpperCase() as TrackId | undefined;
  if (param && param in TRACK_DEFINITIONS) {
    return param;
  }
  return 'MONZA';
}

function parseInitialTeam(): F1TeamId {
  const param = new URLSearchParams(window.location.search).get('team')?.toUpperCase() as F1TeamId | undefined;
  if (param && param in F1_TEAM_MAP) {
    return param;
  }
  return 'FERRARI';
}

function parseInitialDriverSlot(): 0 | 1 {
  const param = new URLSearchParams(window.location.search).get('driver');
  if (param === '0') return 0;
  if (param === '1') return 1;
  return 1;
}

function parseInitialWeather(): WeatherMode {
  const param = new URLSearchParams(window.location.search).get('weather')?.toUpperCase();
  if (param === 'DRY' || param === 'DRIZZLE' || param === 'RAIN' || param === 'STORM' || param === 'DYNAMIC') {
    return param;
  }
  return 'DYNAMIC';
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<F1GameEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [selectedTrack, setSelectedTrack] = useState<TrackId>(parseInitialTrack);
  const [selectedTeam, setSelectedTeam] = useState<F1TeamId>(parseInitialTeam);
  const [selectedDriverSlot, setSelectedDriverSlot] = useState<0 | 1>(parseInitialDriverSlot);
  const [selectedCompound, setSelectedCompound] = useState<TyreCompound>('SOFT');
  const [selectedWeather, setSelectedWeather] = useState<WeatherMode>(parseInitialWeather);
  const [steeringSensitivity, setSteeringSensitivity] = useState<number>(1.25);
  const [careerState, setCareerState] = useState<CareerState>(() => loadCareerState());
  const careerStateRef = useRef<CareerState>(careerState);
  careerStateRef.current = careerState;
  const [activeModeTab, setActiveModeTab] = useState<'QUICK' | 'CAREER'>('QUICK');
  const activeModeTabRef = useRef<'QUICK' | 'CAREER'>(activeModeTab);
  activeModeTabRef.current = activeModeTab;
  const titleEnterHandlerRef = useRef<() => void>(() => {});
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [summary, setSummary] = useState<FinalRaceSummary | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialTrack = parseInitialTrack();
    const initialTeam = parseInitialTeam();
    const initialSlot = parseInitialDriverSlot();
    const initialWeather = parseInitialWeather();
    const engine = new F1GameEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onPhaseChange: (nextPhase, raceSummary) => {
        setPhase(nextPhase);
        if (raceSummary) {
          if (raceSummary.careerMode) {
            const { nextState, pointsEarned, creditsEarned } = applyCareerRaceResult(
              careerStateRef.current,
              raceSummary.trackId,
              raceSummary.classification,
              raceSummary.bestLapTime !== null && raceSummary.position <= 10,
            );
            careerStateRef.current = nextState;
            setCareerState(nextState);
            setSummary({
              ...raceSummary,
              careerPointsEarned: pointsEarned,
              careerCreditsEarned: creditsEarned,
            });
          } else {
            setSummary(raceSummary);
          }
        }
      },
      onTitleEnter: () => {
        titleEnterHandlerRef.current();
      },
    });
    engineRef.current = engine;
    setSteeringSensitivity(engine.getSteeringSensitivity());

    if (initialTrack !== 'MONZA') {
      engine.setTrack(initialTrack);
    }
    if (initialTeam !== 'FERRARI' || initialSlot !== 1) {
      engine.setTeam(initialTeam, initialSlot);
    }
    if (initialWeather !== 'DYNAMIC') {
      engine.setWeatherMode(initialWeather);
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const modeParam = params.get('mode')?.toLowerCase();
      if (modeParam === 'career') {
        const cs = careerStateRef.current;
        const roundTrack = CAREER_CALENDAR[cs.currentRound] ?? initialTrack;
        engine.startRace('SOFT', roundTrack, true, {
          careerMode: true,
          upgrades: cs.upgrades,
          teamId: cs.playerTeamId,
          driverSlot: cs.playerDriverSlot,
          weatherMode: initialWeather,
        });
      } else {
        engine.startRace('SOFT', initialTrack, true, {
          careerMode: false,
          teamId: initialTeam,
          driverSlot: initialSlot,
          weatherMode: initialWeather,
        });
      }
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectTrack = (trackId: TrackId) => {
    setSelectedTrack(trackId);
    engineRef.current?.setTrack(trackId);
  };

  const handleSelectTeam = (teamId: F1TeamId, slot: 0 | 1 = selectedDriverSlot) => {
    setSelectedTeam(teamId);
    setSelectedDriverSlot(slot);
    engineRef.current?.setTeam(teamId, slot);
  };

  const handleSelectDriverSlot = (slot: 0 | 1) => {
    setSelectedDriverSlot(slot);
    engineRef.current?.setTeam(selectedTeam, slot);
  };

  const handleSelectStartingCompound = (compound: TyreCompound) => {
    setSelectedCompound(compound);
    engineRef.current?.setStartingCompound(compound);
  };

  const handleSelectWeather = (weather: WeatherMode) => {
    setSelectedWeather(weather);
    engineRef.current?.setWeatherMode(weather);
  };

  const handleStartQuickRace = () => {
    engineRef.current?.startRace(selectedCompound, selectedTrack, false, {
      careerMode: false,
      teamId: selectedTeam,
      driverSlot: selectedDriverSlot,
      weatherMode: selectedWeather,
    });
  };

  const handleStartCareerRound = () => {
    const cs = careerStateRef.current;
    const roundTrack = CAREER_CALENDAR[cs.currentRound] ?? 'MELBOURNE';
    setSelectedTrack(roundTrack);
    setSelectedTeam(cs.playerTeamId);
    setSelectedDriverSlot(cs.playerDriverSlot);
    engineRef.current?.startRace(selectedCompound, roundTrack, false, {
      careerMode: true,
      upgrades: cs.upgrades,
      teamId: cs.playerTeamId,
      driverSlot: cs.playerDriverSlot,
      weatherMode: selectedWeather,
    });
  };

  titleEnterHandlerRef.current = () => {
    if (activeModeTabRef.current === 'CAREER') {
      handleStartCareerRound();
    } else {
      handleStartQuickRace();
    }
  };

  const handlePurchaseUpgrade = (key: keyof CareerUpgrades) => {
    const res = purchaseCareerUpgrade(careerState, key);
    if (res.purchased) {
      careerStateRef.current = res.state;
      setCareerState(res.state);
    }
  };

  const handleResetCareer = (teamId: F1TeamId, driverSlot: 0 | 1) => {
    const fresh = createNewCareerState(teamId, driverSlot);
    careerStateRef.current = fresh;
    setCareerState(fresh);
    setSelectedTeam(teamId);
    setSelectedDriverSlot(driverSlot);
    const openingTrack = CAREER_CALENDAR[0];
    setSelectedTrack(openingTrack);
    engineRef.current?.setTeam(teamId, driverSlot);
    engineRef.current?.setTrack(openingTrack);
  };

  const handleModeTabChange = (tab: 'QUICK' | 'CAREER') => {
    setActiveModeTab(tab);
    if (tab === 'CAREER') {
      const roundTrack = CAREER_CALENDAR[careerState.currentRound] ?? 'MELBOURNE';
      setSelectedTrack(roundTrack);
      setSelectedTeam(careerState.playerTeamId);
      setSelectedDriverSlot(careerState.playerDriverSlot);
      engineRef.current?.setTeam(careerState.playerTeamId, careerState.playerDriverSlot);
      engineRef.current?.setTrack(roundTrack);
    }
  };

  const handleChangeSteeringSensitivity = (value: number) => {
    const clamped = Math.max(0.5, Math.min(2.0, value));
    setSteeringSensitivity(clamped);
    engineRef.current?.setSteeringSensitivity(clamped);
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b0d12]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={canvasMountRef}
        data-testid="f1-viewport"
        className="absolute inset-0 w-full h-full"
      />

      {phase === 'title' && (
        <TitleOverlay
          modeTab={activeModeTab}
          onChangeModeTab={handleModeTabChange}
          selectedTrack={selectedTrack}
          onSelectTrack={handleSelectTrack}
          selectedTeam={selectedTeam}
          selectedDriverSlot={selectedDriverSlot}
          onSelectTeam={(t) => handleSelectTeam(t, selectedDriverSlot)}
          onSelectDriverSlot={handleSelectDriverSlot}
          selectedCompound={selectedCompound}
          onSelectCompound={handleSelectStartingCompound}
          selectedWeather={selectedWeather}
          onSelectWeather={handleSelectWeather}
          steeringSensitivity={steeringSensitivity}
          onChangeSteeringSensitivity={handleChangeSteeringSensitivity}
          careerState={careerState}
          onPurchaseUpgrade={handlePurchaseUpgrade}
          onResetCareer={handleResetCareer}
          onStartQuickRace={handleStartQuickRace}
          onStartCareerRound={handleStartCareerRound}
        />
      )}

      {phase === 'playing' && hud && (
        <RaceHud
          hud={hud}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onCycleWeather={() => engineRef.current?.cycleWeather()}
          onPause={() => engineRef.current?.pauseRace()}
          onRestart={() => engineRef.current?.restartRace()}
          onTogglePit={() => engineRef.current?.togglePitRequest()}
          onSelectPitCompound={(c) => engineRef.current?.setNextPitCompound(c)}
          onChangeSteeringSensitivity={handleChangeSteeringSensitivity}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          steeringSensitivity={steeringSensitivity}
          onChangeSteeringSensitivity={handleChangeSteeringSensitivity}
          onResume={() => engineRef.current?.resumeRace()}
          onRestart={() => engineRef.current?.restartRace()}
          onExit={() => {
            engineRef.current?.exitToTitle();
            if (activeModeTabRef.current === 'CAREER') {
              const roundTrack = CAREER_CALENDAR[careerStateRef.current.currentRound] ?? 'ABUDHABI';
              setSelectedTrack(roundTrack);
              engineRef.current?.setTrack(roundTrack);
            }
          }}
        />
      )}

      {phase === 'gameover' && summary && (
        <RaceFinishModal
          summary={summary}
          careerSeasonCompleted={careerState.seasonCompleted}
          onNextRound={
            summary.careerMode
              ? () => {
                  setActiveModeTab('CAREER');
                  engineRef.current?.exitToTitle();
                  const nextTrack = CAREER_CALENDAR[careerStateRef.current.currentRound] ?? 'ABUDHABI';
                  setSelectedTrack(nextTrack);
                  engineRef.current?.setTrack(nextTrack);
                }
              : undefined
          }
          onPlayAgain={() => engineRef.current?.restartRace()}
          onExit={() => {
            engineRef.current?.exitToTitle();
            if (summary.careerMode || activeModeTabRef.current === 'CAREER') {
              const nextTrack = CAREER_CALENDAR[careerStateRef.current.currentRound] ?? 'ABUDHABI';
              setSelectedTrack(nextTrack);
              engineRef.current?.setTrack(nextTrack);
            }
          }}
        />
      )}
    </main>
  );
}
