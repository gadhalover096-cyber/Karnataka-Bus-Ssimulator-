import * as THREE from 'three';
import {
  BAGALKOT_DJ_EVENTS,
  BAGALKOT_ROAD_EDGES,
  BAGALKOT_SETTLEMENT_MAP,
  BAGALKOT_SETTLEMENTS,
} from '../data/bagalkotData';
import { ActiveDJMissionState, DJAudioState, DJEventMission, DJLightingSettings } from '../types/game';
import { buildPedestrianActor, buildTrafficVehicle, TrafficVehicleKind } from './busModels';

interface BagalkotRoadActor {
  mesh: THREE.Group;
  edgeIndex: number;
  progress: number; // 0..1 along edge
  dir: 1 | -1;
  laneOffset: number;
  speedMps: number;
  radius: number;
}

interface PedestrianActor {
  mesh: THREE.Group;
  baseX: number;
  baseZ: number;
  walkDirX: number;
  walkDirZ: number;
  phase: number;
}

export class BagalkotTrafficManager {
  private scene: THREE.Scene;
  private vehicles: BagalkotRoadActor[] = [];
  private pedestrians: PedestrianActor[] = [];
  private spawnGraceTimer = 0;
  private collisionCooldown = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public spawn(playerPos?: THREE.Vector3): void {
    this.clear();
    this.spawnGraceTimer = 3.5;
    this.collisionCooldown = 0;
    const kinds: TrafficVehicleKind[] = [
      'auto',
      'car',
      'motorcycle',
      'tractor',
      'truck',
      'bus',
      'car',
      'auto',
      'motorcycle',
    ];

    const count = Math.min(22, BAGALKOT_ROAD_EDGES.length);
    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      const mesh = buildTrafficVehicle(kind);
      let edgeIndex = (i * 3) % BAGALKOT_ROAD_EDGES.length;
      let progress = THREE.MathUtils.clamp(0.18 + ((i * 0.23) % 0.66), 0.16, 0.84);
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneOffset = dir === 1 ? -2.9 : 2.9;

      // Ensure no traffic spawns on top of the player convoy/bus
      if (playerPos) {
        const edge = BAGALKOT_ROAD_EDGES[edgeIndex];
        const a = BAGALKOT_SETTLEMENT_MAP[edge.fromId];
        const b = BAGALKOT_SETTLEMENT_MAP[edge.toId];
        if (a && b) {
          const sx = a.x + (b.x - a.x) * progress;
          const sz = a.z + (b.z - a.z) * progress;
          if (Math.hypot(sx - playerPos.x, sz - playerPos.z) < 42) {
            edgeIndex = (edgeIndex + 5) % BAGALKOT_ROAD_EDGES.length;
            progress = 0.62;
          }
        }
      }

      const speedMps =
        kind === 'tractor'
          ? 7.5
          : kind === 'auto'
            ? 9.2
            : kind === 'truck'
              ? 11.4
              : kind === 'bus'
                ? 13.8
                : kind === 'motorcycle'
                  ? 14.2
                  : 15.6;

      this.scene.add(mesh);
      this.vehicles.push({
        mesh,
        edgeIndex,
        progress,
        dir,
        laneOffset,
        speedMps,
        radius: kind === 'motorcycle' ? 0.9 : kind === 'auto' ? 1.4 : kind === 'car' ? 2.1 : 3.2,
      });
    }

    // Roadside pedestrians in Bagalkot, Badami, Jamkhandi, Mudhol, Ilkal, Kudalasangama, etc.
    for (let i = 0; i < 16; i++) {
      const s = BAGALKOT_SETTLEMENTS[(i * 2) % BAGALKOT_SETTLEMENTS.length];
      const ang = (i * 1.7) % (Math.PI * 2);
      const bx = s.x + Math.cos(ang) * 14;
      const bz = s.z + Math.sin(ang) * 14;
      const pMesh = buildPedestrianActor();
      pMesh.position.set(bx, 0, bz);
      this.scene.add(pMesh);
      this.pedestrians.push({
        mesh: pMesh,
        baseX: bx,
        baseZ: bz,
        walkDirX: -Math.sin(ang),
        walkDirZ: Math.cos(ang),
        phase: i * 0.6,
      });
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerHalfLen: number,
    onCollision: () => void
  ): void {
    if (this.spawnGraceTimer > 0) this.spawnGraceTimer = Math.max(0, this.spawnGraceTimer - dt);
    if (this.collisionCooldown > 0) this.collisionCooldown = Math.max(0, this.collisionCooldown - dt);

    for (const v of this.vehicles) {
      const edge = BAGALKOT_ROAD_EDGES[v.edgeIndex];
      const a = BAGALKOT_SETTLEMENT_MAP[edge.fromId];
      const b = BAGALKOT_SETTLEMENT_MAP[edge.toId];
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.max(1, Math.hypot(dx, dz));
      const dirX = dx / len;
      const dirZ = dz / len;
      const rtX = -dirZ;
      const rtZ = dirX;

      const step = (v.speedMps * dt * v.dir) / len;
      v.progress += step;

      if (v.progress >= 1 || v.progress <= 0) {
        // Hop smoothly onto a connected outgoing road at the settlement node
        const arrivedId = v.progress >= 1 ? edge.toId : edge.fromId;
        const candidates: { idx: number; dir: 1 | -1 }[] = [];
        for (let idx = 0; idx < BAGALKOT_ROAD_EDGES.length; idx++) {
          const ce = BAGALKOT_ROAD_EDGES[idx];
          if (ce.fromId === arrivedId) candidates.push({ idx, dir: 1 });
          else if (ce.toId === arrivedId) candidates.push({ idx, dir: -1 });
        }
        if (candidates.length > 0) {
          const chosen = candidates[Math.floor(Math.random() * candidates.length)];
          v.edgeIndex = chosen.idx;
          v.dir = chosen.dir;
          v.progress = chosen.dir === 1 ? 0.02 : 0.98;
          v.laneOffset = chosen.dir === 1 ? -2.9 : 2.9;
        } else {
          v.dir = v.dir === 1 ? -1 : 1;
          v.progress = THREE.MathUtils.clamp(v.progress, 0.02, 0.98);
        }
        continue;
      }

      const wx = a.x + dx * v.progress + rtX * v.laneOffset;
      const wz = a.z + dz * v.progress + rtZ * v.laneOffset;
      v.mesh.position.set(wx, 0.04, wz);
      v.mesh.rotation.y = Math.atan2(-dirX * v.dir, -dirZ * v.dir);

      const pdx = playerPos.x - wx;
      const pdz = playerPos.z - wz;
      const minD = playerHalfLen * 0.55 + v.radius;
      const dSq = pdx * pdx + pdz * pdz;
      if (
        this.spawnGraceTimer <= 0 &&
        this.collisionCooldown <= 0 &&
        dSq < minD * minD &&
        dSq > 0.001
      ) {
        const d = Math.sqrt(dSq);
        const push = minD - d + 0.35;
        playerPos.x += (pdx / d) * push;
        playerPos.z += (pdz / d) * push;
        this.collisionCooldown = 1.8;
        onCollision();
      }
    }

    // Subtle pedestrian stroll loop near player
    for (const ped of this.pedestrians) {
      const distPlayer = Math.hypot(ped.baseX - playerPos.x, ped.baseZ - playerPos.z);
      ped.mesh.visible = distPlayer < 260;
      if (!ped.mesh.visible) continue;
      ped.phase += dt * 1.4;
      const offset = Math.sin(ped.phase * 0.5) * 6.5;
      ped.mesh.position.set(
        ped.baseX + ped.walkDirX * offset,
        Math.abs(Math.sin(ped.phase * 3.5)) * 0.06,
        ped.baseZ + ped.walkDirZ * offset
      );
      ped.mesh.rotation.y = Math.atan2(
        ped.walkDirX * Math.cos(ped.phase * 0.5),
        ped.walkDirZ * Math.cos(ped.phase * 0.5)
      );
    }
  }

  public setVisible(visible: boolean): void {
    this.vehicles.forEach((v) => {
      v.mesh.visible = visible;
    });
    this.pedestrians.forEach((p) => {
      p.mesh.visible = visible;
    });
  }

  public clear(): void {
    this.vehicles.forEach((v) => this.scene.remove(v.mesh));
    this.pedestrians.forEach((p) => this.scene.remove(p.mesh));
    this.vehicles = [];
    this.pedestrians = [];
  }
}

export class MissionManager {
  private activeMission: ActiveDJMissionState | null = null;

  public startMission(missionId: string): DJEventMission | null {
    const m = BAGALKOT_DJ_EVENTS.find((x) => x.id === missionId) ?? null;
    if (!m) {
      this.activeMission = null;
      return null;
    }
    this.activeMission = {
      mission: m,
      phase: 'en_route',
      progressSec: 0,
      crowdEnergy: 0,
      distanceToEventM: 0,
    };
    return m;
  }

  public cancelMission(): void {
    this.activeMission = null;
  }

  public getState(): ActiveDJMissionState | null {
    return this.activeMission;
  }

  public update(
    dt: number,
    vehiclePos: THREE.Vector3,
    speedKmh: number,
    trailerAttached: boolean,
    audio: DJAudioState,
    lighting: DJLightingSettings,
    onStatus: (msg: string) => void,
    onCompleted: (mission: DJEventMission) => void
  ): void {
    if (!this.activeMission) return;
    const settlement = BAGALKOT_SETTLEMENT_MAP[this.activeMission.mission.settlementId];
    if (!settlement) return;

    const dist = Math.hypot(vehiclePos.x - settlement.x, vehiclePos.z - settlement.z);
    this.activeMission.distanceToEventM = Math.round(dist);

    if (this.activeMission.phase === 'completed') return;

    const inEventZone = dist < 18 && trailerAttached;
    if (!inEventZone) {
      this.activeMission.phase = 'en_route';
      return;
    }

    if (speedKmh > 4) {
      this.activeMission.phase = 'parked_ready';
      onStatus(`Stop at ${settlement.name} Event Ring to start DJ Show!`);
      return;
    }

    if (audio.isPlaying && lighting.enabled) {
      if (this.activeMission.phase !== 'performing') {
        onStatus(`DJ Show LIVE at ${settlement.name}! Keep beats & lights running!`);
      }
      this.activeMission.phase = 'performing';
      this.activeMission.progressSec = Math.min(
        this.activeMission.mission.showDurationSec,
        this.activeMission.progressSec + dt
      );
      this.activeMission.crowdEnergy = Math.min(
        100,
        Math.round((this.activeMission.progressSec / this.activeMission.mission.showDurationSec) * 100)
      );

      if (this.activeMission.progressSec >= this.activeMission.mission.showDurationSec) {
        this.activeMission.phase = 'completed';
        const doneMission = this.activeMission.mission;
        onCompleted(doneMission);
      }
    } else {
      this.activeMission.phase = 'parked_ready';
      onStatus('Turn ON DJ Music & DJ Lights inside the Event Zone!');
    }
  }
}
