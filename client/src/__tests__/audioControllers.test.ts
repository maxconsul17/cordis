import { describe, expect, it } from 'vitest';
import { AutoDuckingController } from '../audio/AutoDuckingController';
import { DEFAULT_SOUNDBOARD_PRESETS } from '../audio/SoundboardAudioEngine';

describe('AutoDuckingController', () => {
  it('reduces music gain smoothly when speakers are active and restores when silent', () => {
    const controller = new AutoDuckingController();
    expect(controller.computeEffectiveGain(80, 0, true)).toBeCloseTo(0.8, 3);
    expect(controller.computeEffectiveGain(80, 2, true)).toBeCloseTo(0.464, 3);
    expect(controller.computeEffectiveGain(80, 2, false)).toBeCloseTo(0.8, 3);
  });

  it('tracks whether ducking is currently active', () => {
    const controller = new AutoDuckingController();
    controller.computeEffectiveGain(70, 1, true);
    expect(controller.isDucking).toBe(true);
    controller.computeEffectiveGain(70, 0, true);
    expect(controller.isDucking).toBe(false);
  });
});

describe('DEFAULT_SOUNDBOARD_PRESETS', () => {
  it('provides 8 built-in soundboard presets with hotkeys and valid durations', () => {
    expect(DEFAULT_SOUNDBOARD_PRESETS).toHaveLength(8);
    for (const preset of DEFAULT_SOUNDBOARD_PRESETS) {
      expect(preset.durationMs).toBeGreaterThan(0);
      expect(preset.durationMs).toBeLessThanOrEqual(15_000);
      expect(preset.presetKey).toBeTruthy();
    }
  });
});
