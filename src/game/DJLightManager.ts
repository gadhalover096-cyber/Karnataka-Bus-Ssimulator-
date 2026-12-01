import * as THREE from 'three';
import {
  DJAudioState,
  DJLightingSettings,
  GraphicsQuality,
  TimeOfDay,
} from '../types/game';
import { BuiltDJTruck } from './DJConvoyModels';
import { BuiltDJTrailer } from './TractorAndTrailer';

export type DJStageTarget = BuiltDJTrailer | BuiltDJTruck;

function isDJTruckTarget(t: DJStageTarget): t is BuiltDJTruck {
  return 'generatorGroup' in t;
}

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _colMix = new THREE.Color();

export class DJLightManager {
  private clock = 0;
  private screenDrawTimer = 0;

  public update(
    dt: number,
    stage: DJStageTarget | null,
    settings: DJLightingSettings,
    audio: DJAudioState,
    timeOfDay: TimeOfDay,
    quality: GraphicsQuality,
    isSoftwareGl: boolean,
    generatorOn = true
  ): void {
    if (!stage) return;
    this.clock += dt * settings.speed;

    const bass = audio.isPlaying ? audio.lowBassEnergy : 0.14;
    const mid = audio.isPlaying ? audio.midEnergy : 0.1;
    const high = audio.isPlaying ? audio.highEnergy : 0.1;
    const beat = audio.isPlaying ? audio.beatPulse : 0;

    // 1. Real Bass-Reactive Subwoofer & Line-Array Speaker Cone Oscillation
    const osc = Math.sin(this.clock * 28) * 0.5 + 0.5;
    const coneTravel = audio.isPlaying ? (0.015 + bass * 0.068 * (0.4 + osc * 0.6)) : 0;
    for (let i = 0; i < stage.speakerCones.length; i++) {
      const cone = stage.speakerCones[i];
      const baseZ = (cone.userData.baseZ as number) ?? 5.36;
      const isSub = i % 4 < 2;
      cone.position.z = baseZ + coneTravel * (isSub ? 1.0 : 0.45 + high * 0.4);
    }

    // 1b. Truck-specific: 125 kVA Silent Generator vibration & status LED + DJ Operator beat animation
    if (isDJTruckTarget(stage)) {
      stage.genStatusLedMat.color.setHex(generatorOn ? 0x22c55e : 0xef4444);
      stage.genStatusLedMat.emissive.setHex(generatorOn ? 0x22c55e : 0xef4444);
      stage.genStatusLedMat.emissiveIntensity = generatorOn ? 2.0 : 0.45;
      stage.generatorGroup.position.y =
        1.02 + (generatorOn ? Math.sin(this.clock * 46) * 0.0022 : 0);

      const groove = audio.isPlaying ? 0.45 + bass * 0.85 : 0.14;
      stage.operatorHeadPivot.rotation.x = Math.sin(this.clock * 6.4) * 0.18 * groove;
      stage.operatorHeadPivot.rotation.y = Math.sin(this.clock * 2.1) * 0.22 * groove;
      stage.operatorLeftArmPivot.rotation.x = Math.sin(this.clock * 7.2) * 0.24 * groove;
      stage.operatorRightArmPivot.rotation.x = Math.cos(this.clock * 7.2) * 0.24 * groove;
      stage.operatorHeadphoneMat.emissiveIntensity = audio.isPlaying ? 1.5 + beat * 1.2 : 0.6;
    }

    // Lighting master gate
    if (!settings.enabled) {
      stage.rgbStripMats.forEach((m) => {
        m.emissiveIntensity = 0.06;
      });
      stage.speakerRingMats.forEach((m) => {
        m.emissiveIntensity = 0.06;
      });
      if (isDJTruckTarget(stage)) {
        stage.geometricPanelMats.forEach((m) => {
          m.emissiveIntensity = 0.08;
        });
      }
      stage.movingHeads.forEach((mh) => {
        mh.beamMesh.visible = false;
        mh.lensMat.emissiveIntensity = 0.1;
      });
      stage.laserBeams.forEach((lb) => {
        lb.mesh.visible = false;
      });
      stage.strobeMats.forEach((sm) => {
        sm.emissiveIntensity = 0;
      });
      stage.smokeParticles.forEach((sp) => {
        sp.mesh.visible = false;
      });
      stage.stagePointLight.intensity = 0;
      this.drawLedScreen(stage, settings, audio, 0);
      return;
    }

    const nightMult =
      timeOfDay === 'night' || timeOfDay === 'sunset'
        ? 1.35
        : timeOfDay === 'evening' || timeOfDay === 'sunrise'
          ? 1.15
          : 0.9;
    const bright = settings.brightness * nightMult;
    const safeFlashMult = settings.reduceFlashing ? 0.25 : 1.0;

    // Determine palette based on 6 DJ Light Modes
    _colA.set(settings.primaryColor);
    _colB.set(settings.secondaryColor);

    if (settings.mode === 'rainbow') {
      _colA.setHSL((this.clock * 0.16) % 1, 0.95, 0.55);
      _colB.setHSL((this.clock * 0.16 + 0.5) % 1, 0.95, 0.55);
    } else if (settings.mode === 'night_dj') {
      _colA.set(0x7c3aed);
      _colB.set(0x06b6d4);
    } else if (settings.mode === 'laser_show') {
      _colA.set(0x22d3ee);
      _colB.set(0x4ade80);
    } else if (settings.mode === 'party') {
      const h = (this.clock * 0.22 + beat * 0.12) % 1;
      _colA.setHSL(h, 0.92, 0.54);
      _colB.setHSL((h + 0.35) % 1, 0.94, 0.52);
    }

    // 2. RGB LED Perimeter Strips & Speaker Halo Rings & Geometric Hex Panels
    const pulseMix = settings.mode === 'bass_sync' ? bass : 0.5 + 0.5 * Math.sin(this.clock * 3.2);
    _colMix.copy(_colA).lerp(_colB, pulseMix);

    for (let i = 0; i < stage.rgbStripMats.length; i++) {
      const mat = stage.rgbStripMats[i];
      const useAlt = i % 2 === 1;
      mat.color.copy(useAlt ? _colB : _colMix);
      mat.emissive.copy(useAlt ? _colB : _colMix);
      mat.emissiveIntensity = (0.75 + bass * 1.45 * safeFlashMult) * bright;
    }

    for (let i = 0; i < stage.speakerRingMats.length; i++) {
      const mat = stage.speakerRingMats[i];
      const c = i % 2 === 0 ? _colA : _colB;
      mat.color.copy(c);
      mat.emissive.copy(c);
      mat.emissiveIntensity = (0.45 + bass * 1.9 * safeFlashMult) * bright;
    }

    if (isDJTruckTarget(stage)) {
      for (let i = 0; i < stage.geometricPanelMats.length; i++) {
        const mat = stage.geometricPanelMats[i];
        const c = i % 2 === 0 ? _colMix : _colA;
        mat.color.copy(c);
        mat.emissive.copy(c);
        mat.emissiveIntensity = (0.65 + (bass + mid) * 1.15 * safeFlashMult) * bright;
      }
    }

    // 3. Amplifier VU Bars
    for (let i = 0; i < stage.ampVuMats.length; i++) {
      const threshold = (i + 1) / stage.ampVuMats.length;
      const active = Math.max(bass, mid) >= threshold * 0.72;
      const mat = stage.ampVuMats[i];
      mat.emissiveIntensity = active ? 1.5 * bright : 0.14;
      mat.emissive.setHex(i === 3 ? 0xef4444 : i === 2 ? 0xf59e0b : 0x22c55e);
    }

    // 4. Moving-Head Pan & Tilt Volumetric Beams
    const showBeams = settings.mode !== 'laser_show' || settings.brightness > 0.6;
    for (let i = 0; i < stage.movingHeads.length; i++) {
      const mh = stage.movingHeads[i];
      const phase = this.clock * (settings.mode === 'bass_sync' ? 2.4 : 1.7) + i * Math.PI;
      mh.yokePivot.rotation.y = Math.sin(phase) * 0.65;
      mh.headPivot.rotation.x = -0.25 + Math.cos(phase * 1.4) * 0.35;

      const c = i % 2 === 0 ? _colA : _colB;
      mh.lensMat.emissive.copy(c);
      mh.lensMat.emissiveIntensity = (1.2 + beat * 1.3) * bright;
      mh.beamMat.color.copy(c);
      mh.beamMesh.visible = showBeams;
      mh.beamMat.opacity = THREE.MathUtils.clamp(
        (0.11 + bass * 0.18) * bright * (quality === 'low' ? 0.65 : 1.0),
        0.04,
        0.34
      );
    }

    // 5. Laser Fan Sweep Beams
    const lasersActive =
      settings.mode === 'laser_show' ||
      settings.mode === 'party' ||
      settings.mode === 'night_dj' ||
      settings.mode === 'rainbow' ||
      settings.mode === 'custom' ||
      (settings.mode === 'bass_sync' && bass > 0.25);

    for (let i = 0; i < stage.laserBeams.length; i++) {
      const lb = stage.laserBeams[i];
      lb.mesh.visible = lasersActive && quality !== 'low';
      lb.mesh.rotation.y = lb.baseYaw + Math.sin(this.clock * 2.8 + i * 0.7) * 0.38;
      lb.mesh.rotation.x = -0.18 + Math.cos(this.clock * 1.9 + i) * 0.16;
      const lc = i % 2 === 0 ? _colB : _colA;
      lb.mat.color.copy(lc);
      lb.mat.opacity = THREE.MathUtils.clamp((0.28 + high * 0.38) * bright, 0.1, 0.65);
    }

    // 6. Strobe Bars (Gently throttled when Reduce Flashing is active!)
    const strobeTrigger =
      !settings.reduceFlashing &&
      (settings.mode === 'party' || settings.mode === 'bass_sync' || settings.mode === 'night_dj') &&
      (beat > 0.65 || Math.sin(this.clock * 18) > 0.88);
    for (const sm of stage.strobeMats) {
      sm.emissiveIntensity = strobeTrigger ? 2.4 * bright : 0.08;
    }

    // 7. Adaptive Real-Time PointLight (Disabled on LOW/SoftwareGL or gently capped on Medium)
    if (quality === 'low' || isSoftwareGl) {
      stage.stagePointLight.intensity = 0;
    } else {
      const maxPwr = quality === 'medium' ? 1.8 : quality === 'high' ? 3.0 : 4.2;
      stage.stagePointLight.color.copy(_colMix);
      stage.stagePointLight.intensity = (0.8 + bass * maxPwr) * bright * safeFlashMult;
    }

    // 8. Stage Smoke Plumes (Android-capped low-poly spheres)
    const showSmoke = settings.smokeEnabled && quality !== 'low';
    const baseSmokeZ = isDJTruckTarget(stage) ? 3.45 : 5.15;
    for (const sp of stage.smokeParticles) {
      sp.mesh.visible = showSmoke;
      if (!showSmoke) continue;
      sp.phase = (sp.phase + dt * 0.32 * settings.speed) % 1;
      const p = sp.phase;
      sp.mesh.position.y = (isDJTruckTarget(stage) ? 1.15 : 0.85) + p * 2.4;
      sp.mesh.position.z = baseSmokeZ + p * 0.9;
      const sc = 0.55 + p * 1.45;
      sp.mesh.scale.setScalar(sc);
      sp.mat.color.copy(_colMix);
      sp.mat.opacity = Math.sin(p * Math.PI) * 0.18;
    }

    // 9. Animated LED Stage Matrix Display (update at ~15Hz for crisp Android performance)
    this.screenDrawTimer += dt;
    if (this.screenDrawTimer >= 0.065) {
      this.screenDrawTimer = 0;
      this.drawLedScreen(stage, settings, audio, bass);
    }
  }

  private drawLedScreen(
    stage: DJStageTarget,
    settings: DJLightingSettings,
    audio: DJAudioState,
    bass: number
  ): void {
    const ctx = stage.ledScreenCtx;
    const W = 512;
    const H = 256;

    ctx.fillStyle = '#060913';
    ctx.fillRect(0, 0, W, H);

    if (!settings.enabled) {
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 28px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isDJTruckTarget(stage) ? 'DJ TRUCK + GANAPATI UTSAV' : 'BAGALKOT DJ SOUND RIG',
        W / 2,
        H / 2
      );
      stage.ledScreenTex.needsUpdate = true;
      return;
    }

    const colA = settings.mode === 'rainbow' ? '#ec4899' : settings.primaryColor;
    const colB = settings.mode === 'rainbow' ? '#06b6d4' : settings.secondaryColor;

    // Equalizer Spectrum Bars
    const barCount = 24;
    const barW = (W - 48) / barCount;
    for (let i = 0; i < barCount; i++) {
      const wave =
        0.25 +
        0.55 *
          Math.abs(Math.sin(this.clock * 4.5 + i * 0.55)) *
          (0.45 + bass * 1.15);
      const bh = Math.min(H - 68, Math.round(wave * (H - 72)));
      const grad = ctx.createLinearGradient(0, H - bh, 0, H);
      grad.addColorStop(0, colB);
      grad.addColorStop(1, colA);
      ctx.fillStyle = grad;
      ctx.fillRect(24 + i * barW + 2, H - 14 - bh, barW - 4, bh);
    }

    // Header Title + Track Name
    ctx.fillStyle = 'rgba(6, 9, 19, 0.72)';
    ctx.fillRect(0, 0, W, 62);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 24px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    const track = audio.tracks[audio.currentTrackIndex];
    const headline =
      audio.isPlaying && track
        ? track.title.slice(0, 30).toUpperCase()
        : isDJTruckTarget(stage)
          ? 'DJ TRUCK + GANAPATI UTSAV'
          : 'BAGALKOT DISTRICT DJ TRACTOR';
    ctx.fillText(headline, W / 2, 30);

    ctx.fillStyle = colB;
    ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      `MODE: ${settings.mode.replace('_', ' ').toUpperCase()} · ${audio.isPlaying ? 'LIVE AUDIO SYNC' : 'STANDBY'}`,
      W / 2,
      52
    );

    stage.ledScreenTex.needsUpdate = true;
  }
}
