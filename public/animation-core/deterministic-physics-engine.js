// MaouEdu Animation Evolution — Phase 4: Deterministic Physics, Secondary Motion & Environmental VFX Engine
// 100% deterministic, zero-Math.random(), frame-independent fixed-timestep (1/60s) simulation & baking.
// Guarantees bit-reproducible physics across live playhead scrubbing and offline 30 FPS MP4 rendering:
// - Gravity, momentum, inertia, floor/prop collision & restitution bounce
// - Hair bangs & clothing (hoodie drawstrings/hood) damped secondary motion
// - Water/liquid slosh & ripples, steam/smoke wisps, fire flames/embers, and footstep/impact environmental dust.

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function detRand(index, seed = 17) {
  const x = Math.sin(index * 127.1 + seed * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Pure closed-form / fixed-substep deterministic rigid-body kinematics with gravity,
 * momentum, kinetic friction, floor collision & damped restitution bounce.
 * Re-evaluating at any timestamp `elapsedSec` produces exact reproducible state with zero drift!
 */
export function simulateDeterministicRigidBody({
  initialPos = [0, 0.8, 0],
  initialVel = [0, 0, 0],
  floorY = 0.041,
  halfHeight = 0.10,
  gravity = 9.81,
  restitution = 0.42,
  friction = 4.6,
  massKg = 1.0,
  elapsedSec = 0,
  obstacles = []
} = {}) {
  const fixedDt = 1 / 60;
  const targetT = Math.max(0, Math.min(20, Number(elapsedSec) || 0));
  const steps = Math.floor(targetT / fixedDt);
  const remDt = targetT - steps * fixedDt;

  let x = initialPos[0] || 0;
  let y = Math.max(floorY + halfHeight, initialPos[1] || floorY + halfHeight);
  let z = initialPos[2] || 0;
  let vx = initialVel[0] || 0;
  let vy = initialVel[1] || 0;
  let vz = initialVel[2] || 0;
  let bounceCount = 0;
  let collisionHits = 0;
  let lastImpactSpeed = 0;

  const stepOne = (dt) => {
    if (dt <= 1e-6) return;
    vy -= gravity * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;

    // Floor plane collision + restitution bounce + kinetic ground friction
    const minCenterY = floorY + halfHeight;
    if (y <= minCenterY) {
      y = minCenterY;
      if (vy < -0.18) {
        lastImpactSpeed = Math.abs(vy);
        vy = -vy * clamp(restitution / Math.pow(Math.max(0.4, massKg), 0.14), 0.1, 0.78);
        bounceCount++;
      } else {
        vy = 0;
      }
      const drag = Math.exp(-friction * dt);
      vx *= drag;
      vz *= drag;
      if (Math.hypot(vx, vz) < 0.015) {
        vx = 0;
        vz = 0;
      }
    }

    // Horizontal AABB/cylinder prop-to-prop collision resolution (deterministic impulse separation)
    for (let i = 0; i < obstacles.length; i++) {
      const ob = obstacles[i];
      if (!ob) continue;
      const ox = ob.x || 0;
      const oz = ob.z || 0;
      const minDist = (ob.radius || 0.22) + halfHeight * 0.9;
      const dx = x - ox;
      const dz = z - oz;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        x = ox + nx * minDist;
        z = oz + nz * minDist;
        const vn = vx * nx + vz * nz;
        if (vn < 0) {
          vx -= (1 + restitution * 0.65) * vn * nx;
          vz -= (1 + restitution * 0.65) * vn * nz;
          collisionHits++;
        }
      }
    }
  };

  for (let i = 0; i < steps; i++) stepOne(fixedDt);
  if (remDt > 1e-6) stepOne(remDt);

  const speed = Math.hypot(vx, vy, vz);
  const grounded = y <= floorY + halfHeight + 0.008 && Math.abs(vy) < 0.08;
  return {
    pos: [Number(x.toFixed(4)), Number(y.toFixed(4)), Number(z.toFixed(4))],
    vel: [Number(vx.toFixed(4)), Number(vy.toFixed(4)), Number(vz.toFixed(4))],
    speed: Number(speed.toFixed(4)),
    grounded,
    bounceCount,
    collisionHits,
    lastImpactSpeed: Number(lastImpactSpeed.toFixed(3)),
    momentumKgMs: Number((massKg * speed).toFixed(4))
  };
}

/**
 * Deterministic physics baker: precomputes exact frame-by-frame trajectory states at 30 FPS
 * so offline MP4 export & timeline scrubbers read identical baked states with O(1) lookup!
 */
export function bakeDeterministicPhysicsTimeline(config = {}, durationSec = 2.6, fps = 30) {
  const frames = Math.max(1, Math.ceil(durationSec * fps));
  const baked = new Array(frames);
  for (let f = 0; f < frames; f++) {
    baked[f] = simulateDeterministicRigidBody({ ...config, elapsedSec: f / fps });
  }
  return {
    fps,
    durationSec,
    frameCount: frames,
    sampleAt(tSec) {
      const idx = clamp(Math.round((Number(tSec) || 0) * fps), 0, frames - 1);
      return baked[idx];
    }
  };
}

/**
 * Deterministic Secondary Motion Solver for Hair Bangs, Hoodie Drawstrings, Hood Back & Carried Liquid Slosh!
 * Computes spring-damper inertia from character velocity/vertical bounce/activity WITHOUT ever
 * allowing hair to clip down over eyebrows or eyes!
 */
export function evaluateSecondaryMotionState({
  tSec = 0,
  activity = "explain_present",
  voiceEnergy = 0,
  verticalVel = 0,
  horizontalSpeed = 0,
  headYaw = 0,
  headPitch = 0,
  carriedAccelX = 0,
  carriedAccelY = 0
} = {}) {
  const isBounce = activity === "celebrate_victory" || activity === "jump_leap" || activity === "run_urgent";
  const isWalk = activity === "walk_approach" || activity === "walk_to_target";
  const freq = isBounce ? 7.8 : isWalk ? 6.6 : 3.2;
  const lagPhase = tSec * freq - 0.55; // Phase-delayed secondary follow-through!

  // Hair bangs subtle upward/lateral spring lift (strictly clamped >= -0.008m so bangs NEVER obscure brows!)
  const bounceDrive = isBounce ? Math.sin(lagPhase) * 0.012 : isWalk ? Math.sin(lagPhase) * 0.005 : Math.sin(lagPhase) * 0.002;
  const hairBounceY = clamp(-verticalVel * 0.014 + bounceDrive, -0.006, 0.018);
  const hairSwayZ = clamp(-headYaw * 0.09 + Math.cos(lagPhase * 0.7) * (isWalk ? 0.045 : 0.018), -0.10, 0.10);
  const hairPitchX = clamp(-headPitch * 0.08 + bounceDrive * 3.5, -0.06, 0.12);

  // Clothing secondary motion: hoodie drawstrings swing + hood back inertia
  const cordSwingX = clamp(
    -horizontalSpeed * 0.14 + Math.sin(lagPhase) * (isBounce ? 0.24 : isWalk ? 0.14 : 0.04) + voiceEnergy * 0.03,
    -0.34,
    0.34
  );
  const cordSwingZ = clamp(Math.cos(lagPhase * 0.85) * (isBounce ? 0.16 : isWalk ? 0.09 : 0.03), -0.22, 0.22);
  const hoodLagPitch = clamp(-verticalVel * 0.12 + Math.sin(lagPhase) * (isBounce ? 0.14 : 0.04), -0.18, 0.18);

  // Carried liquid slosh tilt (cup_mug / beaker inertia when lifted or tilted!)
  const liquidTiltX = clamp(
    carriedAccelY * 0.16 + Math.sin(tSec * 8.4) * (0.045 + Math.abs(carriedAccelX) * 0.18),
    -0.28,
    0.28
  );
  const liquidTiltZ = clamp(
    -carriedAccelX * 0.22 + Math.cos(tSec * 7.6) * (0.04 + Math.abs(carriedAccelY) * 0.14),
    -0.28,
    0.28
  );
  const liquidRippleScale = 1.0 + Math.sin(tSec * 11.2) * 0.025;

  return {
    hairBounceY: Number(hairBounceY.toFixed(4)),
    hairSwayZ: Number(hairSwayZ.toFixed(4)),
    hairPitchX: Number(hairPitchX.toFixed(4)),
    cordSwingX: Number(cordSwingX.toFixed(4)),
    cordSwingZ: Number(cordSwingZ.toFixed(4)),
    hoodLagPitch: Number(hoodLagPitch.toFixed(4)),
    liquidTiltX: Number(liquidTiltX.toFixed(4)),
    liquidTiltZ: Number(liquidTiltZ.toFixed(4)),
    liquidRippleScale: Number(liquidRippleScale.toFixed(4))
  };
}

/**
 * Applies secondary hair & clothing inertia cleanly to a SkinnedHumanoidRig's secondary parts.
 */
export function applyRigSecondaryMotion(rig, secState) {
  if (!rig?.secondaryParts || !secState) return false;
  const { bangs, cords, hoodBack } = rig.secondaryParts;
  if (Array.isArray(bangs)) {
    for (let i = 0; i < bangs.length; i++) {
      const b = bangs[i];
      if (!b?.mesh) continue;
      b.mesh.position.y = b.baseY + secState.hairBounceY * (i === 0 ? 1.0 : 0.8);
      b.mesh.rotation.x = b.baseRx + secState.hairPitchX;
      b.mesh.rotation.z = b.baseRz + secState.hairSwayZ * (i === 1 ? 1.1 : i === 2 ? -1.1 : 0.6);
    }
  }
  if (Array.isArray(cords)) {
    for (let i = 0; i < cords.length; i++) {
      const c = cords[i];
      if (!c?.mesh) continue;
      c.mesh.rotation.x = secState.cordSwingX;
      c.mesh.rotation.z = c.baseRz + secState.cordSwingZ * (i === 0 ? 1 : -1);
    }
  }
  if (hoodBack?.mesh) {
    hoodBack.mesh.rotation.x = hoodBack.baseRx + secState.hoodLagPitch;
  }
  return true;
}

/**
 * Deterministic Environmental VFX Manager (Steam/Smoke, Water Ripples/Droplets, Fire/Embers, Footstep/Impact Dust).
 * Purely deterministic function of `(tSec, sceneElapsedSec, activity, props, phase)` — ZERO simulation drift!
 */
export class DeterministicEnvironmentVFX {
  constructor(THREE, parentGroup) {
    this.THREE = THREE;
    this.group = new THREE.Group();
    this.group.name = "phase4_deterministic_env_vfx";
    parentGroup?.add?.(this.group);

    this.steamPuffs = [];
    this.waterDrops = [];
    this.fireTongues = [];
    this.dustPuffs = [];
    this.rippleRing = null;
    this.activeCounts = { steam: 0, water: 0, fire: 0, dust: 0 };

    this._buildPools();
  }

  _createSoftVaporTexture() {
    const THREE = this.THREE;
    if (typeof document === "undefined" || !THREE?.CanvasTexture) return null;
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d");
      const rad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      rad.addColorStop(0, "rgba(241, 245, 249, 0.85)");
      rad.addColorStop(0.42, "rgba(226, 232, 240, 0.35)");
      rad.addColorStop(1, "rgba(226, 232, 240, 0.0)");
      g.fillStyle = rad;
      g.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    } catch {
      return null;
    }
  }

  _buildPools() {
    const THREE = this.THREE;
    if (!THREE?.SphereGeometry || !THREE?.MeshStandardMaterial) return;
    const vaporTex = this._createSoftVaporTexture();

    // 1. Soft Feathered Volumetric-Style Steam / Smoke Wisps Pool (8 smooth wisps, ZERO geometric sphere edges!)
    for (let i = 0; i < 8; i++) {
      const mat =
        vaporTex && typeof THREE.SpriteMaterial === "function" && typeof THREE.Sprite === "function"
          ? new THREE.SpriteMaterial({ map: vaporTex, color: 0xe2e8f0, transparent: true, opacity: 0.0, depthWrite: false })
          : new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.95, transparent: true, opacity: 0.0, depthWrite: false });
      const m =
        vaporTex && typeof THREE.Sprite === "function"
          ? new THREE.Sprite(mat)
          : new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), mat);
      m.visible = false;
      this.group.add(m);
      this.steamPuffs.push({ mesh: m, mat, seed: i + 1, isSprite: Boolean(vaporTex && typeof THREE.Sprite === "function") });
    }

    // 2. Fine Water Mist Sparkles Pool (6 delicate micro-droplets near liquid rim)
    const dropGeo = new THREE.SphereGeometry(0.008, 8, 8);
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const m = new THREE.Mesh(dropGeo, mat);
      m.visible = false;
      this.group.add(m);
      this.waterDrops.push({ mesh: m, mat, seed: i + 31 });
    }

    // 3. Fire Flame Tongues + Embers Pool (8 flames, shown for thermal/heat/burner scenes!)
    const flameGeo = new THREE.ConeGeometry(0.042, 0.14, 10);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xf97316 : 0xfde047,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const m = new THREE.Mesh(flameGeo, mat);
      m.visible = false;
      this.group.add(m);
      this.fireTongues.push({ mesh: m, mat, seed: i + 61 });
    }

    // 4. Feathered Footstep / Heavy Crate Contact Dust Puffs Pool (8 puffs)
    for (let i = 0; i < 8; i++) {
      const mat =
        vaporTex && typeof THREE.SpriteMaterial === "function" && typeof THREE.Sprite === "function"
          ? new THREE.SpriteMaterial({ map: vaporTex, color: 0xcbd5e1, transparent: true, opacity: 0.0, depthWrite: false })
          : new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.95, transparent: true, opacity: 0.0, depthWrite: false });
      const m =
        vaporTex && typeof THREE.Sprite === "function"
          ? new THREE.Sprite(mat)
          : new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), mat);
      m.visible = false;
      this.group.add(m);
      this.dustPuffs.push({ mesh: m, mat, seed: i + 91, isSprite: Boolean(vaporTex && typeof THREE.Sprite === "function") });
    }

    // 5. Water Surface Shimmer Ripple Ring
    if (THREE.RingGeometry) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      this.rippleRing = new THREE.Mesh(new THREE.RingGeometry(0.02, 0.055, 20), ringMat);
      this.rippleRing.rotation.x = -Math.PI / 2;
      this.rippleRing.visible = false;
      this.group.add(this.rippleRing);
    }
  }

  update({
    tSec = 0,
    sceneElapsedSec = 0,
    phase = "JADI",
    activity = "explain_present",
    skyMode = "day",
    stageFloorY = 0.041,
    workerPos = [0, 0.041, 0],
    customNodes = [],
    secondaryState = null
  } = {}) {
    let steamActive = 0;
    let waterActive = 0;
    let fireActive = 0;
    let dustActive = 0;

    // Identify liquid containers (cup_mug / beaker / pot_pan) and thermal/fire props
    let liquidNode = null;
    let fireNode = null;
    let heavyBoxNode = null;
    for (let i = 0; i < customNodes.length; i++) {
      const n = customNodes[i];
      if (!n?.mesh) continue;
      if (!liquidNode && (n.kind === "cup_mug" || n.kind === "beaker" || n.kind === "pot_pan")) {
        liquidNode = n;
      }
      if (!fireNode && (n.kind === "pot_pan" || n.kind === "flame" || /api|fire|heat|panas|kompor|burner/i.test(`${n.label || ""} ${n.kind || ""}`))) {
        fireNode = n;
      }
      if (!heavyBoxNode && n.kind === "box") {
        heavyBoxNode = n;
      }
    }

    // A. Liquid Surface Slosh + Subtle Translucent Vapor/Steam & Shimmer Ripples on cup_mug/beaker!
    if (liquidNode?.mesh) {
      const liqMesh = liquidNode.mesh.userData?.liquidMesh;
      if (liqMesh && secondaryState) {
        liqMesh.rotation.x = secondaryState.liquidTiltX;
        liqMesh.rotation.z = secondaryState.liquidTiltZ;
        liqMesh.scale.set(secondaryState.liquidRippleScale, 1, secondaryState.liquidRippleScale);
      }
      const lx = liquidNode.mesh.position.x;
      const ly = liquidNode.mesh.position.y + (liquidNode.halfH || 0.095) + 0.015;
      const lz = liquidNode.mesh.position.z;

      if (this.rippleRing) {
        const rp = (tSec * 1.15) % 1.0;
        this.rippleRing.visible = true;
        this.rippleRing.position.set(lx, ly - 0.01, lz);
        const rs = 0.55 + rp * 0.85;
        this.rippleRing.scale.set(rs, rs, 1);
        this.rippleRing.material.opacity = (1 - rp) * 0.48;
      }

      // Deterministic feathered translucent rising vapor wisps above cup/beaker/pot
      for (let i = 0; i < this.steamPuffs.length; i++) {
        const p = this.steamPuffs[i];
        const cycle = (tSec * 0.54 + i / this.steamPuffs.length) % 1.0;
        const curlX = Math.sin(cycle * 4.8 + p.seed * 1.7) * (0.018 + cycle * 0.032);
        const curlZ = Math.cos(cycle * 4.1 + p.seed * 1.3) * (0.015 + cycle * 0.024);
        p.mesh.visible = true;
        p.mesh.position.set(lx + curlX, ly + cycle * 0.21, lz + curlZ);
        const sc = p.isSprite ? 0.065 + cycle * 0.11 : 0.40 + cycle * 0.95;
        p.mesh.scale.set(sc, sc * 0.9, sc);
        p.mat.opacity = Math.sin(cycle * Math.PI) * (fireNode ? 0.34 : 0.18);
        steamActive++;
      }

      // Deterministic fine glistening water mist droplets during pour_mix / pickup_drink motion!
      const showDrops = activity === "pour_mix" || activity === "pickup_drink" || activity === "pickup_inspect";
      for (let i = 0; i < this.waterDrops.length; i++) {
        const d = this.waterDrops[i];
        if (!showDrops) {
          d.mesh.visible = false;
          continue;
        }
        const cycle = (tSec * 1.25 + detRand(i, 41)) % 1.0;
        const ang = detRand(i, 73) * Math.PI * 2;
        const rad = 0.022 + cycle * 0.055;
        const arcY = 0.055 * cycle - 0.08 * cycle * cycle;
        d.mesh.visible = true;
        d.mesh.position.set(lx + Math.cos(ang) * rad, ly + Math.max(-0.02, arcY), lz + Math.sin(ang) * rad);
        d.mat.opacity = Math.sin(cycle * Math.PI) * 0.45;
        waterActive++;
      }
    } else {
      if (this.rippleRing) this.rippleRing.visible = false;
      for (const p of this.steamPuffs) p.mesh.visible = false;
      for (const d of this.waterDrops) d.mesh.visible = false;
    }

    // B. Deterministic Fire / Thermal Flames & Embers (activates on heat_alert or fire/burner props!)
    const fireEnabled = Boolean(fireNode || skyMode === "heat_alert");
    for (let i = 0; i < this.fireTongues.length; i++) {
      const f = this.fireTongues[i];
      if (!fireEnabled) {
        f.mesh.visible = false;
        continue;
      }
      const fx = fireNode ? fireNode.mesh.position.x : 0.0;
      const fy = fireNode ? fireNode.mesh.position.y - (fireNode.halfH || 0.12) + 0.04 : stageFloorY + 0.08;
      const fz = fireNode ? fireNode.mesh.position.z : 0.0;
      const cycle = (tSec * 2.8 + i * 0.19) % 1.0;
      const ang = (i / this.fireTongues.length) * Math.PI * 2 + tSec * 1.6;
      const r = 0.04 + detRand(i, 19) * 0.06;
      f.mesh.visible = true;
      f.mesh.position.set(fx + Math.cos(ang) * r, fy + cycle * 0.18, fz + Math.sin(ang) * r);
      const s = 0.55 + Math.sin(cycle * Math.PI) * 0.7;
      f.mesh.scale.set(s * 0.7, s * 1.25, s * 0.7);
      f.mat.opacity = Math.sin(cycle * Math.PI) * 0.85;
      fireActive++;
    }

    // C. Environmental Contact Reactions: Footstep Dust (walk/run/celebrate) + Heavy Box Ground Dust!
    const dustSource =
      activity === "walk_approach" || activity === "walk_to_target" || activity === "run_urgent" || activity === "celebrate_victory" || activity === "jump_leap"
        ? { x: workerPos[0], y: stageFloorY + 0.02, z: workerPos[2], radius: 0.24, intensity: 0.26 }
        : activity === "lift_two_hands" && heavyBoxNode
          ? { x: heavyBoxNode.mesh.position.x, y: stageFloorY + 0.025, z: heavyBoxNode.mesh.position.z, radius: 0.28, intensity: 0.24 }
          : null;

    for (let i = 0; i < this.dustPuffs.length; i++) {
      const dp = this.dustPuffs[i];
      if (!dustSource) {
        dp.mesh.visible = false;
        continue;
      }
      const cycle = (tSec * 1.45 + i / this.dustPuffs.length) % 1.0;
      const ang = detRand(i, 107) * Math.PI * 2;
      const r = 0.06 + cycle * dustSource.radius;
      dp.mesh.visible = true;
      dp.mesh.position.set(
        dustSource.x + Math.cos(ang) * r,
        dustSource.y + Math.sin(cycle * Math.PI) * 0.075,
        dustSource.z + Math.sin(ang) * r
      );
      const sc = dp.isSprite ? 0.08 + cycle * 0.14 : 0.45 + cycle * 0.95;
      dp.mesh.scale.set(sc, sc * 0.65, sc);
      dp.mat.opacity = Math.sin(cycle * Math.PI) * dustSource.intensity;
      dustActive++;
    }

    this.activeCounts = { steam: steamActive, water: waterActive, fire: fireActive, dust: dustActive };
    return this.activeCounts;
  }
}
