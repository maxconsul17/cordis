import { computeDuckedMusicGain } from '@cordis/shared';

export class AutoDuckingController {
  private _isDucking = false;

  get isDucking(): boolean {
    return this._isDucking;
  }

  /**
   * Computes the target music gain [0..1] and updates active ducking state.
   */
  computeEffectiveGain(
    baseVolumePercent: number,
    activeSpeakerCount: number,
    autoDuckEnabled: boolean
  ): number {
    this._isDucking = autoDuckEnabled && activeSpeakerCount > 0;
    return computeDuckedMusicGain(baseVolumePercent, activeSpeakerCount, autoDuckEnabled);
  }
}
