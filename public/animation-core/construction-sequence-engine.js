// MaouEdu Post-Phase-6 — Continuous Progressive Environment Construction Engine
// Translates character physical actions into gradual, monotonic, cause-and-effect 3D world mutations!
// NEVER performs abrupt instant scene swaps or object teleportation.
// Supports:
//  1) 6-Stage Koi Pond Construction (Dig -> Brick Courses -> Filter & Pipes -> Water Fill -> Net Koi Transfer -> Living Pond)
//  2) Progressive Treehouse Timber Assembly (Trunk/Braces -> Walls/Railings -> Roof/Ladder/Lantern)
//  3) Generalized Unseen Novel World Construction (Foundation -> Structure Frame -> Energy Conduits -> Activation)

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v) || 0));
}

function lerp(a, b, u) {
  return a + (b - a) * u;
}

/**
 * Applies progressive physical construction state to a Creative World handle set.
 * Returns structured construction telemetry audited by animation-qc-engine.js for monotonic continuity!
 */
export function updateProgressiveConstructionState({
  handles,
  category = "koi_pond",
  isProgressiveConstruction = false,
  stageIndex = 0,
  stageProgress = 1.0,
  actionFrame = null,
  tSec = 0
} = {}) {
  const telemetry = {
    isProgressiveConstruction: Boolean(isProgressiveConstruction),
    category,
    stageIndex,
    stageProgress: Number(clamp01(stageProgress).toFixed(4)),
    pitDepth: 1.0,
    soilMoundScale: 0.0,
    brickCoursesVisible: 5,
    filterInstalledRatio: 1.0,
    waterFillLevel: 1.0,
    koiReleasedCount: handles?.livingEntities?.filter((e) => e.species === "koi_fish")?.length || 0,
    overallBuildProgress: 1.0,
    activeToolAligned: true
  };

  if (!handles) return telemetry;
  const p = clamp01(stageProgress);
  const ev = actionFrame?.physicalEvents || {};

  // =========================================================================
  // 0. OBJECT-AWARE BOTANICAL RICE FIELD PHYSICAL CONSEQUENCES (SEQUENCES 1-10)
  // =========================================================================
  if (category === "rice_field" && handles.riceField) {
    const rf = handles.riceField;
    const rEv = ev.rice || {
      stage: Math.min(10, stageIndex + 1),
      phReadout: stageIndex >= 2 ? 6.8 : 5.2,
      dolomiteCoverage: stageIndex >= 2 ? 1.0 : 0.0,
      sluiceLift: stageIndex >= 3 ? 0.30 : 0.0,
      irrigationLevel: stageIndex >= 3 ? 1.0 : 0.25,
      pestVisible: stageIndex === 5 || stageIndex === 6,
      pestCleared: stageIndex >= 6 ? 1.0 : 0.0,
      predatorsActive: stageIndex >= 6,
      seedlingsPlanted: stageIndex >= 7 ? 4 : 0
    };

    // 1. Live Soil pH Meter LCD Readout Update (5.2 Acidic -> 6.8 Neutralized!)
    const phTool = handles.tools?.soil_ph_meter;
    if (phTool?.userData?.lcdCanvas && phTool.userData.lcdTex) {
      const ctx = phTool.userData.lcdCanvas.getContext("2d");
      const val = Number(rEv.phReadout ?? 5.2).toFixed(1);
      ctx.fillStyle = Number(val) >= 6.4 ? "#14532d" : "#7c2d12";
      ctx.fillRect(0, 0, 128, 64);
      ctx.fillStyle = Number(val) >= 6.4 ? "#86efac" : "#fde047";
      ctx.font = "bold 28px monospace";
      ctx.fillText(`pH ${val}`, 12, 42);
      phTool.userData.lcdTex.needsUpdate = true;
    }

    // 2. Dolomite Lime Coating + Falling White Mineral Granules
    const dCov = clamp01(rEv.dolomiteCoverage || 0);
    if (rf.dolomiteDustMat) {
      rf.dolomiteDustMat.opacity = dCov * 0.72;
    }
    if (rf.soilPatchMat) {
      // Acidic reddish-brown transitions smoothly toward healthy rich dark loam!
      rf.soilPatchMat.color.setRGB(
        lerp(0.36, 0.26, dCov),
        lerp(0.22, 0.20, dCov),
        lerp(0.13, 0.15, dCov)
      );
    }
    if (rf.dolomiteParticles) {
      const tipSrc = actionFrame?.rightHandWorld || [-0.56, 0.52, 0.52];
      rf.dolomiteParticles.forEach((pt, idx) => {
        if (rEv.dolomitePourActive) {
          pt.visible = true;
          const u = (tSec * 2.6 + idx * 0.09) % 1;
          pt.position.set(
            tipSrc[0] - 0.14 - u * 0.12 + ((idx % 3) - 1) * 0.07,
            Math.max(-0.01, tipSrc[1] - 0.04 - u * u * 0.56),
            tipSrc[2] + ((idx % 5) - 2) * 0.05
          );
        } else {
          pt.visible = false;
        }
      });
    }

    // 3. Functional Sluice Gate Board Lift + Irrigation Surge + Rising Paddy Floodwater!
    const liftH = Number(rEv.sluiceLift || 0);
    if (rf.sluiceBoard) {
      rf.sluiceBoard.position.y = liftH;
    }
    if (rf.irrigationSurge) {
      rf.irrigationSurge.visible = Boolean(rEv.irrigationSurgeActive || liftH > 0.15);
      if (rf.irrigationSurge.visible) {
        rf.irrigationSurge.scale.set(1, 0.92 + Math.sin(tSec * 14) * 0.08, 1);
      }
    }
    const irrLevel = clamp01(rEv.irrigationLevel ?? 0.25);
    if (rf.leftPaddyWater) {
      rf.leftPaddyWater.position.y = lerp(-0.105, -0.058, irrLevel);
    }
    if (rf.canalWater) {
      rf.canalWater.position.y = lerp(-0.22, -0.15, irrLevel);
    }

    // 4. Pest Cluster (Wereng), Subtle Leaf Yellowing, Organic Neem Spray Mist & Beneficial Ladybugs!
    const heroClump = rf.heroInspectClump;
    if (heroClump) {
      const pestFade = 1.0 - clamp01(rEv.pestCleared || 0);
      if (heroClump.pestCluster) {
        heroClump.pestCluster.visible = Boolean(rEv.pestVisible && pestFade > 0.05);
        if (heroClump.pestCluster.visible) {
          heroClump.pestCluster.scale.setScalar(Math.max(0.1, pestFade));
          heroClump.pestCluster.rotation.y = Math.sin(tSec * 5) * 0.12;
        }
      }
      if (heroClump.predatorInsects) {
        heroClump.predatorInsects.visible = Boolean(rEv.predatorsActive);
        if (heroClump.predatorInsects.visible) {
          heroClump.predatorInsects.position.y = Math.sin(tSec * 3.5) * 0.02;
        }
      }
      if (heroClump.leafMat) {
        const sick = rEv.pestVisible ? pestFade : 0;
        heroClump.leafMat.color.setHSL(lerp(0.25, 0.16, sick), lerp(0.54, 0.62, sick), lerp(0.36, 0.44, sick));
      }
    }
    if (rf.sprayMistPuffs) {
      const src = actionFrame?.rightHandWorld || [-0.52, 0.44, -0.60];
      rf.sprayMistPuffs.forEach((puff, idx) => {
        if (rEv.sprayMistActive) {
          puff.visible = true;
          const u = (tSec * 3.2 + idx * 0.14) % 1;
          puff.position.set(
            src[0] - 0.14 - u * 0.24,
            src[1] + 0.10 - u * 0.12 + Math.sin(idx + tSec * 4) * 0.03,
            src[2] - 0.04 + ((idx % 3) - 1) * 0.05 * u
          );
          const sc = 0.45 + u * 1.35;
          puff.scale.set(sc, sc, sc);
          if (puff.material) puff.material.opacity = (1 - u) * 0.52;
        } else {
          puff.visible = false;
        }
      });
    }

    // 5. Planted Rice Seedlings Remaining Rooted After Explicit Hand Release!
    const plantedN = Number(rEv.seedlingsPlanted || 0);
    if (rf.plantedSeedlings) {
      rf.plantedSeedlings.forEach((sClump, idx) => {
        sClump.group.visible = idx < plantedN;
      });
    }

    // 6. Watering Can Droplet Stream Arc onto Planted Seedlings
    if (rf.waterArcDrops) {
      const src = actionFrame?.rightHandWorld || [-0.46, 0.56, 0.06];
      rf.waterArcDrops.forEach((drop, idx) => {
        if (rEv.wateringArcActive) {
          drop.visible = true;
          const u = (tSec * 2.8 + idx * 0.085) % 1;
          drop.position.set(
            src[0] - 0.24 - u * 0.22 + ((idx % 3) - 1) * 0.04 * u,
            Math.max(-0.04, src[1] - 0.02 - u * u * 0.58),
            src[2] + ((idx % 4) - 1.5) * 0.04 * u
          );
        } else {
          drop.visible = false;
        }
      });
    }

    // 7. Continuous Water Ripples on Canal & Flooded Paddy
    if (rf.waterRipples) {
      rf.waterRipples.forEach((ring, idx) => {
        const u = (tSec * 0.78 + idx * 0.18) % 1;
        const sc = 0.5 + u * 2.6;
        ring.scale.set(sc, sc, 1);
        if (ring.material) ring.material.opacity = (1 - u) * 0.48;
      });
    }

    telemetry.waterFillLevel = Number(irrLevel.toFixed(4));
    telemetry.overallBuildProgress = Number(clamp01((stageIndex + p) / 10).toFixed(4));
    telemetry.riceConsequences = {
      phReadout: rEv.phReadout,
      dolomiteCoverage: Number(dCov.toFixed(3)),
      sluiceLiftM: Number(liftH.toFixed(3)),
      irrigationLevel: Number(irrLevel.toFixed(3)),
      pestClearedRatio: Number(clamp01(rEv.pestCleared || 0).toFixed(3)),
      seedlingsPlantedCount: plantedN,
      wateringActive: Boolean(rEv.wateringArcActive)
    };
    return telemetry;
  }

  // =========================================================================
  // 1. 6-STAGE PROGRESSIVE KOI POND CONSTRUCTION
  // =========================================================================
  if (category === "koi_pond" && handles.pondBasin) {
    const pb = handles.pondBasin;
    const tf = handles.trickleFilter;
    const wf = handles.waterfall;
    const pp = handles.piping;
    const koiList = handles.livingEntities.filter((e) => e.species === "koi_fish");

    if (!isProgressiveConstruction) {
      // Showcase / Living Pond mode (all completed, clean circulation!)
      pb.soilPlug.visible = false;
      pb.soilMound.visible = false;
      pb.soilClods.forEach((c) => { c.visible = false; });
      pb.brickCourses.forEach((bc) => { bc.visible = true; bc.scale.set(1, 1, 1); });
      pb.copingRim.visible = true;
      pb.cutawayGlass.visible = true;
      pb.waterGroup.visible = true;
      pb.waterSurface.position.y = -0.06;
      pb.waterVolume.scale.y = 1.0;
      pb.waterVolume.position.y = -pb.depth * 0.52;
      if (tf?.group) tf.group.visible = true;
      if (wf?.group) wf.group.visible = true;
      if (pp?.group) pp.group.visible = true;
      if (wf?.cascadeSheet) wf.cascadeSheet.visible = true;
      if (wf?.foam) wf.foam.visible = true;
      if (handles.aquaticFlora) handles.aquaticFlora.visible = true;
      koiList.forEach((k) => { k.rig.root.visible = true; k.released = true; });
      return telemetry;
    }

    // Compute monotonic state variables from current stage [0..5] + action physical events
    let pitDepth = 0;
    let soilMoundScale = 0;
    let bricksRatio = 0;
    let filterRatio = 0;
    let waterLevel = 0;
    let koiVisibleCount = 0;

    if (stageIndex === 0) {
      // Stage 1: Digging pit progressively -> soilPlug sinks, soilMound grows, dirt clods burst on shovel strike!
      pitDepth = Math.max(0.06, ev.digCompletedRatio ?? p);
      soilMoundScale = pitDepth;
      bricksRatio = 0;
      filterRatio = 0;
      waterLevel = 0;
      koiVisibleCount = 0;
    } else if (stageIndex === 1) {
      // Stage 2: Laying 5 brick masonry courses one by one!
      pitDepth = 1.0;
      soilMoundScale = lerp(1.0, 0.35, p);
      bricksRatio = ev.bricksPlacedRatio ?? p;
      filterRatio = 0;
      waterLevel = 0;
      koiVisibleCount = 0;
    } else if (stageIndex === 2) {
      // Stage 3: Assembling trickle filter tiers + waterfall stones + PVC pipes!
      pitDepth = 1.0;
      soilMoundScale = lerp(0.35, 0.0, p);
      bricksRatio = 1.0;
      filterRatio = ev.pipeInstallRatio ?? p;
      waterLevel = 0;
      koiVisibleCount = 0;
    } else if (stageIndex === 3) {
      // Stage 4: Water filling smoothly from inlet & waterfall with expanding ripples!
      pitDepth = 1.0;
      soilMoundScale = 0.0;
      bricksRatio = 1.0;
      filterRatio = 1.0;
      waterLevel = ev.waterFillRatio ?? p;
      koiVisibleCount = 0;
    } else if (stageIndex === 4) {
      // Stage 5: Net gently transfers each koi fish smoothly from net basket into pond (ZERO teleport!)
      pitDepth = 1.0;
      soilMoundScale = 0.0;
      bricksRatio = 1.0;
      filterRatio = 1.0;
      waterLevel = 1.0;
      const transferIdx = Number.isFinite(ev.koiTransferIndex) ? ev.koiTransferIndex : Math.floor(p * koiList.length);
      const transferPhase = Number.isFinite(ev.koiTransferPhase) ? ev.koiTransferPhase : (p * koiList.length) % 1;
      koiVisibleCount = transferIdx + (transferPhase >= 0.45 ? 1 : 0);

      // Smooth release arc from net basket into water for the currently released fish!
      for (let i = 0; i < koiList.length; i++) {
        const k = koiList[i];
        if (i < transferIdx) {
          k.rig.root.visible = true;
          k.released = true;
          k.releaseOverridePos = null;
        } else if (i === transferIdx && transferPhase >= 0.45) {
          k.rig.root.visible = true;
          const relU = clamp01((transferPhase - 0.45) / 0.45);
          k.released = relU >= 0.95;
          if (!k.released && ev.netBasketWorld) {
            k.releaseOverridePos = [
              lerp(ev.netBasketWorld[0], k.basePos[0], relU),
              lerp(ev.netBasketWorld[1], k.basePos[1], relU),
              lerp(ev.netBasketWorld[2], k.basePos[2], relU)
            ];
          } else {
            k.releaseOverridePos = null;
          }
        } else {
          k.rig.root.visible = false;
          k.released = false;
          k.releaseOverridePos = null;
        }
      }
    } else {
      // Stage 6: Full living circulating koi pond reveal!
      pitDepth = 1.0;
      soilMoundScale = 0.0;
      bricksRatio = 1.0;
      filterRatio = 1.0;
      waterLevel = 1.0;
      koiVisibleCount = koiList.length;
      koiList.forEach((k) => { k.rig.root.visible = true; k.released = true; k.releaseOverridePos = null; });
    }

    // Apply Excavation Geometry Mutations
    pb.soilPlug.visible = pitDepth < 0.99;
    if (pb.soilPlug.visible) {
      const remainH = Math.max(0.02, 1.0 - pitDepth);
      pb.soilPlug.scale.set(1, remainH, 1);
      pb.soilPlug.position.y = -pb.depth + (pb.depth * remainH) * 0.5;
    }

    pb.soilMound.visible = soilMoundScale > 0.03;
    if (pb.soilMound.visible) {
      const s = 0.2 + soilMoundScale * 0.85;
      pb.soilMound.scale.set(s, s, s);
    }

    // Parabolic soil clods bursting upward on shovel strike!
    const clodImp = ev.digContactImpulse || 0;
    pb.soilClods.forEach((clod, idx) => {
      if (stageIndex === 0 && clodImp > 0.05) {
        clod.visible = true;
        const ang = (idx / pb.soilClods.length) * Math.PI * 2 + tSec * 2.5;
        const u = clamp01(1.0 - clodImp);
        const rad = 0.14 + u * 0.52;
        clod.position.set(
          0.35 + Math.cos(ang) * rad,
          -0.18 + Math.sin(u * Math.PI) * 0.56,
          0.12 + Math.sin(ang) * rad * 0.7
        );
        clod.rotation.set(tSec * 4 + idx, tSec * 3, idx);
      } else {
        clod.visible = false;
      }
    });

    // Apply Brick Masonry Courses Monotonically
    const numCourses = pb.brickCourses.length;
    let visibleCourses = 0;
    for (let c = 0; c < numCourses; c++) {
      const courseStart = c / numCourses;
      const courseEnd = (c + 1) / numCourses;
      const courseU = clamp01((bricksRatio - courseStart) / (courseEnd - courseStart));
      const mesh = pb.brickCourses[c];
      mesh.visible = courseU > 0.01;
      if (mesh.visible) {
        visibleCourses++;
        mesh.scale.set(1, Math.max(0.15, courseU), 1);
      }
    }
    pb.copingRim.visible = bricksRatio >= 0.92;
    pb.cutawayGlass.visible = bricksRatio >= 0.85;

    // Apply Filter Tower, Pipes & Waterfall Cascade Assembly
    if (tf?.group) {
      tf.group.visible = filterRatio > 0.05;
      tf.tiers.forEach((tier, idx) => {
        const tierU = clamp01((filterRatio - idx * 0.25) / 0.35);
        tier.visible = tierU > 0.02;
        if (tier.visible) tier.scale.set(1, Math.max(0.1, tierU), 1);
      });
      tf.droplets.forEach((d) => { d.mesh.visible = waterLevel > 0.06; });
    }
    if (wf?.group) {
      wf.group.visible = filterRatio > 0.35;
      if (wf.cascadeSheet) wf.cascadeSheet.visible = waterLevel > 0.04;
      if (wf.foam) wf.foam.visible = waterLevel > 0.12;
    }
    if (pp?.group) {
      pp.group.visible = filterRatio > 0.15;
      const pScale = clamp01((filterRatio - 0.15) / 0.65);
      pp.group.scale.set(Math.max(0.1, pScale), 1, 1);
      if (pp.valve && stageIndex === 2) {
        pp.valve.rotation.z = p * Math.PI * 3;
      }
    }

    // Apply Rising Water Level + Concentric Ripple Visibility + Aquatic Lilies ONLY once water is present!
    pb.waterGroup.visible = waterLevel > 0.02;
    if (handles.aquaticFlora) {
      handles.aquaticFlora.visible = waterLevel > 0.42;
    }
    if (pb.waterGroup.visible) {
      const waterY = lerp(-pb.depth + 0.10, -0.06, waterLevel);
      pb.waterSurface.position.y = waterY;
      pb.waterVolume.scale.y = Math.max(0.05, waterLevel);
      pb.waterVolume.position.y = -pb.depth + 0.08 + ((pb.depth - 0.14) * waterLevel) * 0.5;
      pb.rippleRings.forEach((r) => { r.position.y = waterY + 0.008; });
    }

    // Hide koi before Stage 5
    if (stageIndex < 4) {
      koiList.forEach((k) => { k.rig.root.visible = false; k.released = false; });
    }

    // Net captive koi visibility during Stage 5 approach/dip
    const netTool = handles.tools?.fish_net;
    if (netTool?.userData?.captiveKoi) {
      netTool.userData.captiveKoi.root.visible = Boolean(stageIndex === 4 && ev.koiInNetVisible);
    }

    const overall = clamp01((stageIndex + p) / 6);
    telemetry.pitDepth = Number(pitDepth.toFixed(4));
    telemetry.soilMoundScale = Number(soilMoundScale.toFixed(4));
    telemetry.brickCoursesVisible = visibleCourses;
    telemetry.filterInstalledRatio = Number(filterRatio.toFixed(4));
    telemetry.waterFillLevel = Number(waterLevel.toFixed(4));
    telemetry.koiReleasedCount = koiVisibleCount;
    telemetry.overallBuildProgress = Number(overall.toFixed(4));
    return telemetry;
  }

  // =========================================================================
  // 2. PROGRESSIVE TREEHOUSE CONSTRUCTION
  // =========================================================================
  if (category === "treehouse" && handles.treehouseCabin && isProgressiveConstruction) {
    const tc = handles.treehouseCabin;
    const suppU = stageIndex === 0 ? clamp01(p * 1.15) : 1.0;
    const wallU = stageIndex === 0 ? 0.0 : stageIndex === 1 ? clamp01(p * 1.1) : 1.0;
    const roofU = stageIndex < 2 ? 0.0 : clamp01(p * 1.25);

    tc.supportStage.visible = suppU > 0.02;
    tc.supportStage.scale.set(1, Math.max(0.1, suppU), 1);
    tc.wallsStage.visible = wallU > 0.02;
    tc.wallsStage.scale.set(1, Math.max(0.1, wallU), 1);
    tc.roofStage.visible = roofU > 0.02;
    tc.roofStage.scale.set(1, Math.max(0.1, roofU), 1);
    if (handles.treehouseLadder) {
      handles.treehouseLadder.visible = stageIndex >= 1 && (stageIndex > 1 || p > 0.4);
    }

    telemetry.overallBuildProgress = Number(clamp01((stageIndex + p) / 3).toFixed(4));
    return telemetry;
  }

  // =========================================================================
  // 3. GENERALIZED UNSEEN NOVEL WORLD CONSTRUCTION
  // =========================================================================
  if (handles.novelDome && isProgressiveConstruction) {
    const nd = handles.novelDome;
    const plinthU = stageIndex === 0 ? clamp01(0.2 + p * 0.8) : 1.0;
    const domeU = stageIndex === 0 ? 0.0 : stageIndex === 1 ? clamp01(p) : 1.0;
    const conduitU = stageIndex < 2 ? 0.0 : stageIndex === 2 ? clamp01(p) : 1.0;

    nd.plinth.visible = true;
    nd.plinth.scale.set(plinthU, plinthU, plinthU);
    nd.domeWire.visible = domeU > 0.05;
    nd.domeWire.scale.set(Math.max(0.1, domeU), Math.max(0.1, domeU * 0.92), Math.max(0.1, domeU));
    nd.domeGlass.visible = domeU > 0.45;
    nd.domeGlass.scale.set(Math.max(0.1, domeU), Math.max(0.1, domeU * 0.92), Math.max(0.1, domeU));
    if (handles.piping?.group) {
      handles.piping.group.visible = conduitU > 0.05;
      handles.piping.group.scale.set(Math.max(0.1, conduitU), 1, 1);
    }
    telemetry.overallBuildProgress = Number(clamp01((stageIndex + p) / 4).toFixed(4));
    return telemetry;
  }

  return telemetry;
}
