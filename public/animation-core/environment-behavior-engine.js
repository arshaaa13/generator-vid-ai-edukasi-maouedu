// MaouEdu Post-Phase-6 — Living Environment & Species Behavior Engine
// Drives deterministic, species-appropriate animal behaviors (multi-segment undulating Koi fish,
// walking/pecking/scratching/perching farm Chickens) plus wind-driven foliage, rope bridges,
// swinging lanterns, water ripples, trickle filter droplets, steam vents, and rotating machinery.

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Evaluates a single deterministic frame of living environment & wildlife simulation.
 * Returns telemetry consumed by animation-qc-engine.js to verify non-rigid animal swimming,
 * habitat boundary containment, and active environmental motion!
 */
export function updateLivingEnvironmentBehavior({
  handles,
  tSec = 0,
  actionFrame = null,
  constructionTelemetry = null
} = {}) {
  const telemetry = {
    activeKoiCount: 0,
    maxKoiSpineUndulationRad: 0,
    koiOutOfBoundsCount: 0,
    activeChickenCount: 0,
    chickenStates: [],
    chickenOutOfBoundsCount: 0,
    waterRipplesActive: false,
    trickleDropletsActive: false,
    windNodesAnimated: 0,
    mechanicalNodesAnimated: 0
  };
  if (!handles) return telemetry;

  const ev = actionFrame?.physicalEvents || {};
  const waterActive = (constructionTelemetry?.waterFillLevel ?? 1.0) > 0.05;
  const isFeedingKoi = actionFrame?.actionType === "inspect_and_feed_koi";
  const isPouringFeed = (ev.feedPourImpulse || 0) > 0.08;

  // =========================================================================
  // 1. MULTI-SEGMENT ARTICULATED KOI FISH SWIMMING (TRAVELING SPINE WAVE + AVOIDANCE)
  // =========================================================================
  const koiEntities = handles.livingEntities.filter((e) => e.species === "koi_fish");
  const prevPositions = [];

  for (let i = 0; i < koiEntities.length; i++) {
    const ent = koiEntities[i];
    const rig = ent.rig;
    if (!rig?.root?.visible) continue;
    telemetry.activeKoiCount++;

    const b = ent.bounds || { minX: -0.9, maxX: 0.9, minY: -0.55, maxY: -0.14, minZ: -0.45, maxZ: 0.9 };
    const cx = (b.minX + b.maxX) * 0.5;
    const cy = (b.minY + b.maxY) * 0.5;
    const cz = (b.minZ + b.maxZ) * 0.5;
    const rx = Math.max(0.14, (b.maxX - b.minX) * 0.36);
    const ry = Math.max(0.05, (b.maxY - b.minY) * 0.28);
    const rz = Math.max(0.14, (b.maxZ - b.minZ) * 0.36);

    let x, y, z, vx, vz;
    if (ent.releaseOverridePos) {
      // Smoothly descending from net basket into pond water during Stage 5 transfer!
      [x, y, z] = ent.releaseOverridePos;
      vx = -0.35;
      vz = 0.05;
    } else {
      const freq = 0.52 + (i % 3) * 0.11;
      const ph = ent.seed + tSec * freq;
      const figX = Math.sin(ph) * rx;
      const figZ = Math.sin(ph * 2.0 + 0.55) * rz * 0.68 + Math.cos(ph * 0.7) * rz * 0.32;
      const feedPull = isFeedingKoi ? 0.38 : 0.0;
      const feedTargetX = cx + 0.35;
      const feedTargetZ = cz + 0.15;

      x = cx + figX * (1 - feedPull) + (feedTargetX - cx) * feedPull;
      z = cz + figZ * (1 - feedPull) + (feedTargetZ - cz) * feedPull;
      y = cy + Math.sin(ph * 1.4 + i) * ry + (isFeedingKoi ? 0.08 : 0);

      // Pairwise spacing avoidance so koi never merge/intersect each other!
      for (const prev of prevPositions) {
        const dx = x - prev[0];
        const dz = z - prev[2];
        const dist = Math.hypot(dx, dz);
        if (dist < 0.24 && dist > 0.001) {
          const push = (0.24 - dist) * 0.65;
          x += (dx / dist) * push;
          z += (dz / dist) * push;
        }
      }

      x = clamp(x, b.minX + 0.08, b.maxX - 0.08);
      y = clamp(y, b.minY + 0.04, b.maxY - 0.03);
      z = clamp(z, b.minZ + 0.08, b.maxZ - 0.08);

      // Analytic instantaneous velocity tangent for natural heading & banking
      const dt = 0.04;
      const phNext = ent.seed + (tSec + dt) * freq;
      const nx = cx + Math.sin(phNext) * rx * (1 - feedPull) + (feedTargetX - cx) * feedPull;
      const nz = cz + (Math.sin(phNext * 2.0 + 0.55) * rz * 0.68 + Math.cos(phNext * 0.7) * rz * 0.32) * (1 - feedPull) + (feedTargetZ - cz) * feedPull;
      vx = (nx - x) / dt;
      vz = (nz - z) / dt;
    }

    prevPositions.push([x, y, z]);
    rig.root.position.set(x, y, z);

    const speed = Math.hypot(vx, vz);
    const heading = speed > 0.01 ? Math.atan2(vx, vz) : 0;
    rig.root.rotation.y = heading;
    rig.root.rotation.x = clamp(-Math.sin(tSec * 1.5 + i) * 0.08, -0.18, 0.18);

    // Traveling Head-to-Tail S-Wave Undulation (strictly non-rigid organic swimming!)
    const swimRate = 6.2 + Math.min(4.0, speed * 2.5);
    const wavePhase = tSec * swimRate + ent.seed * 2.1;
    const headYaw = Math.sin(wavePhase) * 0.08;
    const midYaw = Math.sin(wavePhase - 0.85) * 0.20;
    const pedYaw = Math.sin(wavePhase - 1.65) * 0.32;
    const tailYaw = Math.sin(wavePhase - 2.35) * 0.48;

    rig.headGroup.rotation.y = headYaw;
    rig.midBodyGroup.rotation.y = midYaw;
    rig.peduncleGroup.rotation.y = pedYaw;
    rig.tailFinGroup.rotation.y = tailYaw;
    rig.leftPecPivot.rotation.z = Math.sin(wavePhase * 0.8) * 0.24;
    rig.rightPecPivot.rotation.z = -Math.sin(wavePhase * 0.8) * 0.24;

    const totalFlex = Math.abs(midYaw) + Math.abs(pedYaw) + Math.abs(tailYaw);
    if (totalFlex > telemetry.maxKoiSpineUndulationRad) {
      telemetry.maxKoiSpineUndulationRad = Number(totalFlex.toFixed(4));
    }

    if (!ent.releaseOverridePos && (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ)) {
      telemetry.koiOutOfBoundsCount++;
    }
  }

  // Captive koi inside fish net gently wiggles its tail too!
  const captive = handles.tools?.fish_net?.userData?.captiveKoi;
  if (captive?.root?.visible) {
    const wp = tSec * 9.5;
    captive.midBodyGroup.rotation.y = Math.sin(wp) * 0.22;
    captive.peduncleGroup.rotation.y = Math.sin(wp - 0.8) * 0.36;
    captive.tailFinGroup.rotation.y = Math.sin(wp - 1.5) * 0.52;
  }

  // =========================================================================
  // 2. GOAL-DRIVEN FARM CHICKEN FLOCK (WALK / PECK / SCRATCH / PERCH)
  // =========================================================================
  const chickens = handles.livingEntities.filter((e) => e.species === "chicken");
  for (let i = 0; i < chickens.length; i++) {
    const ent = chickens[i];
    const rig = ent.rig;
    if (!rig?.root?.visible) continue;
    telemetry.activeChickenCount++;

    if (ent.perched) {
      // Perched chicken stays safely on wooden roosting perch, turns head curiously, rustles wings!
      rig.root.position.set(ent.basePos[0], ent.basePos[1], ent.basePos[2]);
      rig.root.rotation.y = 0.35 + Math.sin(tSec * 0.9 + ent.seed) * 0.18;
      rig.bodyGroup.position.y = 0.155 + Math.sin(tSec * 3.0) * 0.005;
      rig.neckPivot.rotation.set(0.06 + Math.sin(tSec * 1.8) * 0.08, Math.sin(tSec * 1.4 + i) * 0.42, 0);
      rig.leftLegPivot.rotation.x = 0.24;
      rig.rightLegPivot.rotation.x = 0.24;
      const rustle = Math.max(0, Math.sin(tSec * 1.6 + i) - 0.72) * 1.2;
      rig.leftWingPivot.rotation.z = rustle * 0.42;
      rig.rightWingPivot.rotation.z = -rustle * 0.42;
      telemetry.chickenStates.push({ id: ent.id, state: "perched_roost" });
      continue;
    }

    // Grounded chickens cycle organically across: walk_to_feeder -> peck_grain -> scratch_soil -> forage_roam!
    const b = ent.bounds || { minX: -1.9, maxX: 1.8, minZ: -1.2, maxZ: 1.4 };
    const cycleLen = 6.0;
    const localT = (tSec + ent.seed * 1.1) % cycleLen;
    let state = isPouringFeed ? "peck_grain" : localT < 2.0 ? "walk_to_feeder" : localT < 3.6 ? "peck_grain" : localT < 4.9 ? "scratch_soil" : "forage_roam";
    const feeder = ent.targetFeeder || [0.35, 0, 0.55];
    const roamSpot = [
      clamp(ent.basePos[0] + Math.cos(ent.seed) * 0.45, b.minX + 0.2, b.maxX - 0.2),
      0,
      clamp(ent.basePos[2] + Math.sin(ent.seed) * 0.35, b.minZ + 0.2, b.maxZ - 0.2)
    ];
    const peckSpot = [
      feeder[0] + Math.cos(i * 2.1 + 0.6) * 0.42,
      0,
      feeder[2] + Math.sin(i * 2.1 + 0.6) * 0.34
    ];

    let x = peckSpot[0];
    let z = peckSpot[2];
    let yaw = Math.atan2(feeder[0] - x, feeder[2] - z);

    if (state === "walk_to_feeder") {
      const u = localT / 2.0;
      x = roamSpot[0] + (peckSpot[0] - roamSpot[0]) * u;
      z = roamSpot[2] + (peckSpot[2] - roamSpot[2]) * u;
      yaw = Math.atan2(peckSpot[0] - roamSpot[0], peckSpot[2] - roamSpot[2]);
      const stepPhase = tSec * 10.5 + i;
      rig.leftLegPivot.rotation.x = Math.sin(stepPhase) * 0.55;
      rig.rightLegPivot.rotation.x = -Math.sin(stepPhase) * 0.55;
      rig.bodyGroup.position.y = 0.165 + Math.abs(Math.sin(stepPhase)) * 0.015;
      rig.bodyGroup.rotation.z = Math.sin(stepPhase) * 0.08;
      // Classic chicken forward-backward head bobbing stabilization!
      rig.neckPivot.rotation.set(0.14 + Math.sin(stepPhase * 2.0) * 0.16, 0, 0);
      rig.leftWingPivot.rotation.z = 0.06;
      rig.rightWingPivot.rotation.z = -0.06;
    } else if (state === "peck_grain") {
      x = peckSpot[0];
      z = peckSpot[2];
      yaw = Math.atan2(feeder[0] - x, feeder[2] - z);
      const peckWave = Math.pow(Math.max(0, Math.sin(tSec * 9.0 + i * 1.4)), 2);
      rig.leftLegPivot.rotation.x = 0.05;
      rig.rightLegPivot.rotation.x = -0.05;
      rig.bodyGroup.position.y = 0.165 - peckWave * 0.025;
      rig.bodyGroup.rotation.x = peckWave * 0.34;
      rig.bodyGroup.rotation.z = 0;
      rig.neckPivot.rotation.set(0.18 + peckWave * 0.92, Math.sin(tSec * 3.1 + i) * 0.12, 0);
      rig.tailPivot.rotation.x = peckWave * 0.25;
      rig.leftWingPivot.rotation.z = 0.08;
      rig.rightWingPivot.rotation.z = -0.08;
    } else if (state === "scratch_soil") {
      // Rapid alternating leg scratches backward on the dirt!
      x = peckSpot[0] - 0.12;
      z = peckSpot[2] + 0.14;
      yaw = Math.atan2(feeder[0] - x, feeder[2] - z) + 0.45;
      const scratchPhase = tSec * 15.0 + i;
      const kickR = Math.max(0, Math.sin(scratchPhase));
      rig.leftLegPivot.rotation.x = -0.10;
      rig.rightLegPivot.rotation.x = -0.15 - kickR * 0.72;
      rig.bodyGroup.position.y = 0.162;
      rig.bodyGroup.rotation.x = 0.22;
      rig.bodyGroup.rotation.z = -0.08 * kickR;
      rig.neckPivot.rotation.set(0.45, Math.sin(tSec * 4) * 0.15, 0);
      rig.leftWingPivot.rotation.z = 0.22 * kickR;
      rig.rightWingPivot.rotation.z = -0.22 * kickR;
    } else {
      const u = (localT - 4.9) / 1.1;
      x = peckSpot[0] + (roamSpot[0] - peckSpot[0]) * u;
      z = peckSpot[2] + (roamSpot[2] - peckSpot[2]) * u;
      yaw = Math.atan2(roamSpot[0] - peckSpot[0], roamSpot[2] - peckSpot[2]);
      const stepPhase = tSec * 9.0 + i;
      rig.leftLegPivot.rotation.x = Math.sin(stepPhase) * 0.45;
      rig.rightLegPivot.rotation.x = -Math.sin(stepPhase) * 0.45;
      rig.bodyGroup.position.y = 0.165 + Math.abs(Math.sin(stepPhase)) * 0.012;
      rig.bodyGroup.rotation.x = 0.05;
      rig.neckPivot.rotation.set(0.10 + Math.sin(stepPhase * 2) * 0.12, Math.sin(tSec * 2.5) * 0.22, 0);
    }

    x = clamp(x, b.minX + 0.15, b.maxX - 0.15);
    z = clamp(z, b.minZ + 0.15, b.maxZ - 0.15);
    rig.root.position.set(x, 0, z);
    rig.root.rotation.y = yaw;
    telemetry.chickenStates.push({ id: ent.id, state });
  }

  // Falling golden corn grain kernels when character pours feed!
  if (handles.grainFeeder?.grainParticles) {
    handles.grainFeeder.grainParticles.forEach((k, idx) => {
      if (isPouringFeed) {
        k.visible = true;
        const u = (tSec * 2.8 + idx * 0.13) % 1;
        k.position.set(
          (idx % 3 - 1) * 0.08,
          0.42 * (1 - u) + 0.12,
          ((idx % 2) - 0.5) * 0.08
        );
      } else {
        k.visible = false;
      }
    });
  }

  // =========================================================================
  // 3. WATER RIPPLES, TRICKLE FILTER DROPLETS & WATERFALL CIRCULATION
  // =========================================================================
  // Deterministic animated water ripple & underwater caustic UV/normal scrolling!
  if (Array.isArray(handles.animatedWaterMaterials) && handles.animatedWaterMaterials.length > 0 && waterActive) {
    telemetry.waterRipplesActive = true;
    for (const entry of handles.animatedWaterMaterials) {
      const mat = entry?.mat;
      if (!mat) continue;
      const vx = entry.vx ?? 0.028;
      const vy = entry.vy ?? 0.016;
      const ox = (tSec * vx) % 1;
      const oy = (tSec * vy + Math.sin(tSec * 0.85) * 0.012) % 1;
      if (mat.normalMap?.offset) mat.normalMap.offset.set(ox, oy);
      if (mat.map?.offset) mat.map.offset.set(ox * 0.75, oy * 0.75);
      if (mat.roughnessMap?.offset) mat.roughnessMap.offset.set(ox * 0.5, oy * 0.5);
    }
  }

  if (handles.pondBasin?.rippleRings && waterActive) {
    telemetry.waterRipplesActive = true;
    handles.pondBasin.rippleRings.forEach((ring, idx) => {
      const u = (tSec * 0.72 + idx * 0.21) % 1;
      const scale = 0.5 + u * 2.8;
      ring.scale.set(scale, scale, 1);
      if (ring.material) {
        ring.material.opacity = (1 - u) * 0.58;
      }
    });
  }

  if (handles.trickleFilter?.droplets && handles.trickleFilter.group?.visible && waterActive) {
    telemetry.trickleDropletsActive = true;
    handles.trickleFilter.droplets.forEach((d) => {
      const u = (tSec * 2.6 + d.phase) % 1;
      d.mesh.position.y = d.baseY - u * 0.24;
    });
  }

  if (handles.waterfall?.cascadeSheet?.visible) {
    const pulse = 0.92 + Math.sin(tSec * 12.0) * 0.08;
    handles.waterfall.cascadeSheet.scale.set(pulse, 1, 1);
    if (handles.waterfall.foam) {
      const fScale = 0.88 + Math.sin(tSec * 7.5) * 0.16;
      handles.waterfall.foam.scale.set(fScale, 1, fScale);
    }
  }

  // =========================================================================
  // 4. WIND FOLIAGE, ROPE BRIDGE, HANGING LANTERN, GEARS, CONVEYOR, STEAM
  // =========================================================================
  for (const w of handles.windSwayNodes || []) {
    const sway = Math.sin(tSec * w.speed + w.phase) * w.amp + Math.sin(tSec * w.speed * 1.7 + w.phase) * w.amp * 0.35;
    if (w.axis === "y") w.node.rotation.y = sway;
    else {
      w.node.rotation.z = sway;
      w.node.rotation.x = sway * 0.45;
    }
    telemetry.windNodesAnimated++;
  }

  for (const rb of handles.ropeBridgeNodes || []) {
    rb.node.rotation.x = Math.sin(tSec * rb.speed) * rb.amp;
    rb.node.position.y = Math.sin(tSec * rb.speed * 1.4) * 0.018;
    telemetry.windNodesAnimated++;
  }

  for (const lp of handles.lanternPendulums || []) {
    lp.node.rotation.z = Math.sin(tSec * lp.speed) * lp.amp;
    lp.node.rotation.x = Math.cos(tSec * lp.speed * 0.78) * lp.amp * 0.55;
    telemetry.windNodesAnimated++;
  }

  for (const g of handles.rotatingGears || []) {
    g.node.rotation.z = tSec * g.speed;
    telemetry.mechanicalNodesAnimated++;
  }

  for (const ci of handles.conveyorItems || []) {
    const u = (tSec * 0.22 + ci.offset) % 1;
    ci.mesh.position.x = ci.minX + (ci.maxX - ci.minX) * u;
    telemetry.mechanicalNodesAnimated++;
  }

  for (const sv of handles.steamVents || []) {
    const u = (tSec * 0.55 + sv.phase) % 1;
    sv.mesh.position.y = sv.baseY + u * 0.58;
    const sc = 0.65 + u * 0.95;
    sv.mesh.scale.set(sc, sc, sc);
    if (sv.mesh.material) sv.mesh.material.opacity = (1 - u) * 0.50;
    telemetry.mechanicalNodesAnimated++;
  }

  for (const ep of handles.emissivePulses || []) {
    if (ep.mesh?.material) {
      ep.mesh.material.emissiveIntensity = ep.baseIntensity + Math.sin(tSec * ep.speed) * 0.32;
    }
  }

  return telemetry;
}
