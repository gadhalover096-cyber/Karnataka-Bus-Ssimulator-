import * as THREE from 'three';
import { createWarningSignTexture } from './textures';
import { BuiltWorld } from './worldBuilder';

export type RoadEventKind = 'construction' | 'stalled' | 'animal';

export interface RoadEventActor {
  id: number;
  kind: RoadEventKind;
  group: THREE.Group;
  t: number; // normalized spline position on main curve [0..1)
  laneOffset: number; // lateral offset from center
  radius: number;
  basePoint: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  // Dynamic crossing state (for 'animal')
  crossDir: 1 | -1;
  crossSpeed: number;
  alerted: boolean;
  // Flashing hazard/beacon materials
  blinkMats: THREE.MeshStandardMaterial[];
  // Leg/walker pivot for subtle animal walk animation
  animParts: THREE.Object3D[];
  animPhase: number;
  // One-time approach warning & hit cooldown
  warned: boolean;
  hitCooldown: number;
}

export interface RoadEventSystem {
  events: RoadEventActor[];
  update: (
    dt: number,
    busPos: THREE.Vector3,
    busT: number,
    busSpeedMps: number,
    busLength: number,
    hornActive: boolean,
    blinkOn: boolean,
    onWarning: (msg: string) => void,
    onCollision: (msg: string, speedFactor: number) => void
  ) => void;
  respawnAll: (startBusT: number) => void;
  dispose: () => void;
}

export function createRoadEventSystem(
  scene: THREE.Scene,
  world: BuiltWorld,
  maxAnisotropy: number
): RoadEventSystem {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Shared materials & textures
  const coneOrangeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 })
  );
  const whiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7, metalness: 0.25 })
  );
  const yellowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 })
  );
  const redTriangleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xef4444,
      emissiveIntensity: 0.5,
      roughness: 0.3,
    })
  );
  const stalledBodyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.3 })
  );
  const cowBrownMat = track(
    new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 })
  );
  const cowWhiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 })
  );
  const workSignTex = track(createWarningSignTexture('ROAD WORK\nSLOW', maxAnisotropy));
  const workSignMat = track(new THREE.MeshBasicMaterial({ map: workSignTex }));

  // Shared geometries
  const coneGeo = track(new THREE.ConeGeometry(0.24, 0.72, 10));
  const coneBandGeo = track(new THREE.CylinderGeometry(0.14, 0.17, 0.16, 10));
  const postGeo = track(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 8));
  const boardGeo = track(new THREE.BoxGeometry(1.7, 0.38, 0.08));
  const signPlaneGeo = track(new THREE.PlaneGeometry(0.85, 0.85));
  const beaconGeo = track(new THREE.SphereGeometry(0.12, 10, 10));

  const buildConstructionSite = (): {
    group: THREE.Group;
    blinkMats: THREE.MeshStandardMaterial[];
  } => {
    const g = new THREE.Group();
    const blinkMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.1,
        roughness: 0.25,
      })
    );

    // 5 safety cones forming a lane taper
    for (let i = 0; i < 5; i++) {
      const cone = new THREE.Mesh(coneGeo, coneOrangeMat);
      cone.position.set(-0.7 + i * 0.35, 0.36, -3.2 + i * 1.4);
      cone.castShadow = true;
      const band = new THREE.Mesh(coneBandGeo, whiteMat);
      band.position.set(cone.position.x, 0.42, cone.position.z);
      g.add(cone, band);
    }

    // Striped barricade + "ROAD WORK SLOW" sign facing approaching traffic (+Z)
    const legL = new THREE.Mesh(postGeo, darkMetalMat);
    legL.position.set(-0.7, 0.67, 0.8);
    const legR = new THREE.Mesh(postGeo, darkMetalMat);
    legR.position.set(0.7, 0.67, 0.8);
    const barTop = new THREE.Mesh(boardGeo, coneOrangeMat);
    barTop.position.set(0, 1.08, 0.8);
    const barBot = new THREE.Mesh(boardGeo, whiteMat);
    barBot.position.set(0, 0.62, 0.8);
    const signFace = new THREE.Mesh(signPlaneGeo, workSignMat);
    signFace.position.set(0, 1.72, 0.78);
    const signFaceBack = new THREE.Mesh(signPlaneGeo, workSignMat);
    signFaceBack.rotation.y = Math.PI;
    signFaceBack.position.set(0, 1.72, 0.84);

    // Flashing amber hazard beacon
    const beacon = new THREE.Mesh(beaconGeo, blinkMat);
    beacon.position.set(0, 2.24, 0.81);

    // Gravel mound + mini construction drum roller
    const mound = new THREE.Mesh(track(new THREE.ConeGeometry(1.15, 0.72, 8)), darkMetalMat);
    mound.position.set(0.15, 0.36, -1.2);
    const drum = new THREE.Mesh(track(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 12)), yellowMat);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-0.2, 0.42, -2.5);

    g.add(legL, legR, barTop, barBot, signFace, signFaceBack, beacon, mound, drum);
    return { group: g, blinkMats: [blinkMat] };
  };

  const buildStalledVehicle = (): {
    group: THREE.Group;
    blinkMats: THREE.MeshStandardMaterial[];
  } => {
    const g = new THREE.Group();
    const hazardMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xd97706,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.1,
        roughness: 0.25,
      })
    );

    // Stalled sedan/van slightly angled on shoulder/lane with raised hood
    const hull = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.78, 4.2)), stalledBodyMat);
    hull.position.set(0, 0.68, 0);
    hull.castShadow = true;
    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.62, 0.62, 2.0)), darkMetalMat);
    cabin.position.set(0, 1.32, 0.2);

    // Raised open hood at front (-Z)
    const hood = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.08, 1.05)), stalledBodyMat);
    hood.position.set(0, 1.28, -1.35);
    hood.rotation.x = 0.68;

    // 4 wheels
    const wGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12));
    wGeo.rotateZ(Math.PI / 2);
    [
      [-0.88, -1.25],
      [0.88, -1.25],
      [-0.88, 1.25],
      [0.88, 1.25],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wGeo, darkMetalMat);
      w.position.set(wx, 0.32, wz);
      g.add(w);
    });

    // Flashing hazard blinkers on front & rear corners
    const indGeo = track(new THREE.BoxGeometry(0.22, 0.14, 0.08));
    [
      [-0.74, 0.72, 2.11],
      [0.74, 0.72, 2.11],
      [-0.74, 0.72, -2.11],
      [0.74, 0.72, -2.11],
    ].forEach(([ix, iy, iz]) => {
      const ind = new THREE.Mesh(indGeo, hazardMat);
      ind.position.set(ix, iy, iz);
      g.add(ind);
    });

    // Red reflective breakdown triangle placed behind vehicle (+Z)
    const tri = new THREE.Mesh(track(new THREE.ConeGeometry(0.34, 0.54, 3)), redTriangleMat);
    tri.position.set(0, 0.27, 4.6);

    g.rotation.y = 0.14;
    g.add(hull, cabin, hood, tri);
    return { group: g, blinkMats: [hazardMat] };
  };

  const buildStrayAnimal = (variant: number): {
    group: THREE.Group;
    animParts: THREE.Object3D[];
  } => {
    const g = new THREE.Group();
    const coatMat = variant % 2 === 0 ? cowWhiteMat : cowBrownMat;
    const spotMat = variant % 2 === 0 ? cowBrownMat : cowWhiteMat;

    // Stylized Indian highway cow
    const torso = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.68, 1.48)), coatMat);
    torso.position.set(0, 0.88, 0);
    torso.castShadow = true;

    const patch = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.38, 0.55)), spotMat);
    patch.position.set(0, 0.94, 0.15);

    const hump = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.25, 0.36)), coatMat);
    hump.position.set(0, 1.3, -0.35);

    const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.36, 0.48)), coatMat);
    head.position.set(0, 1.08, -0.92);

    const hornL = new THREE.Mesh(track(new THREE.ConeGeometry(0.045, 0.24, 6)), darkMetalMat);
    hornL.position.set(-0.16, 1.32, -0.88);
    hornL.rotation.z = 0.35;
    const hornR = hornL.clone();
    hornR.position.x = 0.16;
    hornR.rotation.z = -0.35;

    const legGeo = track(new THREE.BoxGeometry(0.14, 0.58, 0.14));
    legGeo.translate(0, -0.29, 0);
    const legs: THREE.Object3D[] = [];
    [
      [-0.22, 0.58, -0.52],
      [0.22, 0.58, -0.52],
      [-0.22, 0.58, 0.52],
      [0.22, 0.58, 0.52],
    ].forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(legGeo, coatMat);
      leg.position.set(lx, ly, lz);
      g.add(leg);
      legs.push(leg);
    });

    g.add(torso, patch, hump, head, hornL, hornR);
    return { group: g, animParts: legs };
  };

  const events: RoadEventActor[] = [];
  const kinds: RoadEventKind[] = ['construction', 'stalled', 'animal', 'construction', 'animal', 'stalled'];

  const isNearAnyStop = (t: number): boolean => {
    for (let i = 0; i < world.stopObjects.length; i++) {
      const st = world.stopObjects[i].stop.t;
      let diff = Math.abs(t - st);
      if (diff > 0.5) diff = 1 - diff;
      if (diff < 0.032) return true;
    }
    return false;
  };

  const placeEventAt = (ev: RoadEventActor, targetT: number) => {
    let t = ((targetT % 1) + 1) % 1;
    let attempts = 0;
    while (isNearAnyStop(t) && attempts < 10) {
      t = (t + 0.025) % 1;
      attempts++;
    }
    ev.t = t;
    ev.warned = false;
    ev.hitCooldown = 0;
    ev.alerted = false;

    const pt = world.curve.getPointAt(t);
    const tan = world.curve.getTangentAt(t).normalize();
    ev.basePoint.copy(pt);
    ev.tangent.copy(tan);
    ev.right.set(-tan.z, 0, tan.x).normalize();

    if (ev.kind === 'animal') {
      ev.crossDir = Math.random() < 0.5 ? 1 : -1;
      ev.laneOffset = -ev.crossDir * 6.4;
      ev.crossSpeed = 1.4 + Math.random() * 0.7;
    } else if (ev.kind === 'construction') {
      ev.laneOffset = Math.random() < 0.7 ? -3.3 : 3.2;
    } else {
      ev.laneOffset = Math.random() < 0.78 ? -3.2 : 3.2;
    }

    ev.group.position.set(
      ev.basePoint.x + ev.right.x * ev.laneOffset,
      ev.basePoint.y,
      ev.basePoint.z + ev.right.z * ev.laneOffset
    );
    if (ev.kind === 'animal') {
      ev.group.rotation.y = Math.atan2(-ev.right.x * ev.crossDir, -ev.right.z * ev.crossDir);
    } else {
      ev.group.rotation.y = Math.atan2(-ev.tangent.x, -ev.tangent.z);
    }
  };

  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i];
    let group: THREE.Group;
    let blinkMats: THREE.MeshStandardMaterial[] = [];
    let animParts: THREE.Object3D[] = [];
    let radius = 1.6;

    if (kind === 'construction') {
      const built = buildConstructionSite();
      group = built.group;
      blinkMats = built.blinkMats;
      radius = 1.85;
    } else if (kind === 'stalled') {
      const built = buildStalledVehicle();
      group = built.group;
      blinkMats = built.blinkMats;
      radius = 1.9;
    } else {
      const built = buildStrayAnimal(i);
      group = built.group;
      animParts = built.animParts;
      radius = 1.15;
    }

    scene.add(group);
    const ev: RoadEventActor = {
      id: i,
      kind,
      group,
      t: 0,
      laneOffset: -3.2,
      radius,
      basePoint: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      crossDir: 1,
      crossSpeed: 1.5,
      alerted: false,
      blinkMats,
      animParts,
      animPhase: Math.random() * Math.PI * 2,
      warned: false,
      hitCooldown: 0,
    };
    events.push(ev);
  }

  const respawnAll = (startBusT: number) => {
    for (let i = 0; i < events.length; i++) {
      const spacing = 0.08 + i * 0.14 + Math.random() * 0.04;
      placeEventAt(events[i], startBusT + spacing);
    }
  };

  respawnAll(0.02);

  const update = (
    dt: number,
    busPos: THREE.Vector3,
    busT: number,
    busSpeedMps: number,
    busLength: number,
    hornActive: boolean,
    blinkOn: boolean,
    onWarning: (msg: string) => void,
    onCollision: (msg: string, speedFactor: number) => void
  ) => {
    const busHalfLen = busLength * 0.42;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.hitCooldown > 0) ev.hitCooldown = Math.max(0, ev.hitCooldown - dt);

      // Flash construction beacons & stalled hazard lights
      for (let m = 0; m < ev.blinkMats.length; m++) {
        ev.blinkMats[m].emissiveIntensity = blinkOn ? 2.6 : 0.15;
      }

      const dx = busPos.x - ev.group.position.x;
      const dy = busPos.y - ev.group.position.y;
      const dz = busPos.z - ev.group.position.z;
      const distSq = dx * dx + dz * dz;

      // Dynamic stray animal crossing behavior when player approaches
      if (ev.kind === 'animal') {
        if (distSq < 110 * 110 && Math.abs(dy) < 6) {
          if (hornActive && distSq < 60 * 60 && !ev.alerted) {
            ev.alerted = true;
            onWarning('Horn alerted stray animal — clearing the road!');
          }
          const speedMult = ev.alerted ? 2.4 : 1.0;
          ev.laneOffset += ev.crossDir * ev.crossSpeed * speedMult * dt;
          if (ev.laneOffset > 7.2) {
            ev.laneOffset = 7.2;
            ev.crossDir = -1;
            ev.alerted = false;
          } else if (ev.laneOffset < -7.2) {
            ev.laneOffset = -7.2;
            ev.crossDir = 1;
            ev.alerted = false;
          }

          ev.group.position.set(
            ev.basePoint.x + ev.right.x * ev.laneOffset,
            ev.basePoint.y,
            ev.basePoint.z + ev.right.z * ev.laneOffset
          );
          ev.group.rotation.y = Math.atan2(-ev.right.x * ev.crossDir, -ev.right.z * ev.crossDir);

          // Animate walking legs
          ev.animPhase += dt * (ev.alerted ? 12 : 5.5);
          for (let l = 0; l < ev.animParts.length; l++) {
            const swing = Math.sin(ev.animPhase + (l % 2 === 0 ? 0 : Math.PI)) * 0.35;
            ev.animParts[l].rotation.x = swing;
          }
        }
      }

      // Approach warning banner (~85m ahead)
      if (!ev.warned && distSq < 85 * 85 && distSq > 16 * 16 && Math.abs(dy) < 5 && Math.abs(busSpeedMps) > 1.5) {
        ev.warned = true;
        if (ev.kind === 'construction') {
          onWarning('⚠ Road Construction Ahead! Merge lanes carefully');
        } else if (ev.kind === 'stalled') {
          onWarning('⚠ Stalled Vehicle in Lane! Slow down & overtake');
        } else {
          onWarning('⚠ Stray Animal Crossing! Brake or press Horn');
        }
      }

      // Collision check
      const minDist = busHalfLen * 0.45 + ev.radius;
      if (ev.hitCooldown <= 0 && distSq < minDist * minDist && Math.abs(dy) < 3.5 && distSq > 0.001) {
        ev.hitCooldown = 2.0;
        const dist = Math.sqrt(distSq);
        const push = minDist - dist + 0.25;
        busPos.x += (dx / dist) * push;
        busPos.z += (dz / dist) * push;
        if (ev.kind === 'construction') {
          onCollision('Hit Construction Barricade! Watch lane cones', -0.25);
        } else if (ev.kind === 'stalled') {
          onCollision('Hit Stalled Vehicle! Check hazards ahead', -0.22);
        } else {
          onCollision('Near Miss / Hit Stray Animal! Brake or Honk early', -0.18);
        }
      }

      // Recycle events that are far behind the bus to new random road positions ahead
      let relBehind = busT - ev.t;
      if (relBehind < -0.5) relBehind += 1;
      if (relBehind > 0.08 && relBehind < 0.45 && distSq > 160 * 160) {
        const nextT = busT + 0.14 + Math.random() * 0.28;
        placeEventAt(ev, nextT);
      }
    }
  };

  const dispose = () => {
    events.forEach((ev) => scene.remove(ev.group));
    events.length = 0;
    disposables.forEach((d) => d.dispose());
  };

  return {
    events,
    update,
    respawnAll,
    dispose,
  };
}
