import type { EngineerTransmission, FlagStatus, WeatherCondition } from './types';

export interface EngineerTelemetryInput {
  simTime: number;
  lap: number;
  totalLaps: number;
  drsAvailable: boolean;
  drsOpen: boolean;
  avgTyreCondition: number;
  pitRequested: boolean;
  inPitLane: boolean;
  weatherCondition: WeatherCondition;
  trackWetness: number;
  currentCompound: string;
  aheadCarName: string | null;
  aheadGapSec: number | null;
  behindCarName: string | null;
  behindGapSec: number | null;
  activeFlagStatus: FlagStatus | null;
}

export class F1RaceEngineer {
  private lastSpokenMessage = '';
  private lastSpokenTime = 0;
  private categoryCooldowns = new Map<EngineerTransmission['category'], number>();
  private muted = false;
  private enabled = true;
  private transmissionSeq = 1;
  private latestTransmission: EngineerTransmission | null = null;

  // Edge tracking state for context-aware triggers
  private prevDrsAvailable = false;
  private prevWeatherCondition: WeatherCondition = 'DRY';
  private prevFlagStatus: FlagStatus | null = null;
  private prevFinalLapCalled = false;
  private prevTyreWarned = false;
  private prevPitWindowCalled = false;
  private prevStartCalled = false;
  private lastGapUpdateTime = -10;

  resetSession(): void {
    this.lastSpokenMessage = '';
    this.lastSpokenTime = 0;
    this.categoryCooldowns.clear();
    this.latestTransmission = null;
    this.prevDrsAvailable = false;
    this.prevWeatherCondition = 'DRY';
    this.prevFlagStatus = null;
    this.prevFinalLapCalled = false;
    this.prevTyreWarned = false;
    this.prevPitWindowCalled = false;
    this.prevStartCalled = false;
    this.lastGapUpdateTime = -10;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore restricted speech APIs
      }
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.latestTransmission = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore restricted speech APIs
        }
      }
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getActiveTransmission(nowMs = performance.now()): EngineerTransmission | null {
    if (!this.enabled || !this.latestTransmission) return null;
    if (nowMs - this.latestTransmission.timestamp > 5200) {
      return null;
    }
    return this.latestTransmission;
  }

  speak(
    text: string,
    category: EngineerTransmission['category'] = 'INFO',
    force = false,
  ): EngineerTransmission | null {
    if (!this.enabled) return null;
    const now = performance.now();
    const catLast = this.categoryCooldowns.get(category);
    if (!force) {
      if (this.lastSpokenTime > 0 && text === this.lastSpokenMessage && now - this.lastSpokenTime < 14000) {
        return null;
      }
      if (catLast !== undefined && now - catLast < 7500 && category !== 'FLAG') {
        return null;
      }
    }

    this.lastSpokenMessage = text;
    this.lastSpokenTime = now;
    this.categoryCooldowns.set(category, now);

    const tx: EngineerTransmission = {
      id: this.transmissionSeq++,
      message: text,
      category,
      timestamp: now,
    };
    this.latestTransmission = tx;

    if (!this.muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.08;
        utterance.pitch = 0.94;
        utterance.volume = 0.88;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Fallback silently in headless environments
      }
    }

    return tx;
  }

  stepTelemetry(input: EngineerTelemetryInput): EngineerTransmission | null {
    if (!this.enabled) return null;
    // 1. Lights out start confirmation
    if (!this.prevStartCalled && input.simTime > 1.5 && input.lap === 1) {
      this.prevStartCalled = true;
      return this.speak('Lights out and away we go. Keep it clean into Turn 1.', 'INFO');
    }

    // 2. Final lap call
    if (!this.prevFinalLapCalled && input.lap >= input.totalLaps && input.totalLaps > 1) {
      this.prevFinalLapCalled = true;
      return this.speak('Final lap now. Maximum push, deploy everything you have.', 'INFO', true);
    }

    // 3. Sector flag warnings
    if (input.activeFlagStatus && input.activeFlagStatus !== this.prevFlagStatus) {
      this.prevFlagStatus = input.activeFlagStatus;
      if (input.activeFlagStatus === 'DOUBLE_YELLOW') {
        return this.speak('Double yellow flags ahead. Slow down, no overtaking.', 'FLAG', true);
      }
      if (input.activeFlagStatus === 'YELLOW') {
        return this.speak('Yellow flag in this sector. Watch for slow traffic.', 'FLAG', true);
      }
      if (input.activeFlagStatus === 'BLUE') {
        return this.speak('Blue flag, faster car approaching behind.', 'FLAG');
      }
    } else if (!input.activeFlagStatus) {
      this.prevFlagStatus = null;
    }

    // 4. Weather & wet-tyre pit advice
    if (input.weatherCondition !== this.prevWeatherCondition) {
      this.prevWeatherCondition = input.weatherCondition;
      if (input.weatherCondition === 'RAIN' && input.currentCompound !== 'INTERMEDIATE' && input.currentCompound !== 'WET') {
        return this.speak('Rain intensifying. Box for Intermediates this lap.', 'WEATHER', true);
      }
      if (input.weatherCondition === 'STORM' && input.currentCompound !== 'WET') {
        return this.speak('Standing water on circuit. Box for Full Wets immediately.', 'WEATHER', true);
      }
      if (input.weatherCondition === 'DRY' && (input.currentCompound === 'INTERMEDIATE' || input.currentCompound === 'WET')) {
        return this.speak('Track is drying out. Slick window is open.', 'WEATHER');
      }
    }

    // 5. Pit window & tyre cliff management
    if (!this.prevPitWindowCalled && input.lap === 2 && !input.inPitLane && !input.pitRequested) {
      this.prevPitWindowCalled = true;
      return this.speak('Pit window is now open. Press B to box this lap.', 'PIT');
    }

    if (!this.prevTyreWarned && input.avgTyreCondition <= 42 && !input.pitRequested && !input.inPitLane) {
      this.prevTyreWarned = true;
      return this.speak('Tyre degradation critical. Box this lap for fresh rubber.', 'PIT');
    } else if (input.avgTyreCondition > 80) {
      this.prevTyreWarned = false;
    }

    // 6. DRS enabled cue (edge-triggered)
    if (input.drsAvailable && !this.prevDrsAvailable && !input.drsOpen) {
      this.prevDrsAvailable = true;
      return this.speak('DRS enabled in zone. Open flap with Q.', 'DRS');
    }
    if (!input.drsAvailable) {
      this.prevDrsAvailable = false;
    }

    // 7. Periodic Race Engineer Gap Updates (every ~16s of racing)
    if (input.simTime - this.lastGapUpdateTime >= 16.5 && !input.inPitLane) {
      this.lastGapUpdateTime = input.simTime;
      if (input.aheadCarName && input.aheadGapSec !== null && input.aheadGapSec > 0.1 && input.aheadGapSec <= 3.5) {
        return this.speak(
          `Gap to ${input.aheadCarName} ahead is ${input.aheadGapSec.toFixed(1)} seconds. Close them down.`,
          'GAP',
        );
      }
      if (input.behindCarName && input.behindGapSec !== null && input.behindGapSec > 0.1 && input.behindGapSec <= 2.2) {
        return this.speak(
          `${input.behindCarName} is ${input.behindGapSec.toFixed(1)} seconds behind. Defend inside.`,
          'GAP',
        );
      }
    }

    return null;
  }
}

export const raceEngineer = new F1RaceEngineer();
