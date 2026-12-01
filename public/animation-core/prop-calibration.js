// MaouEdu Animation Core — Prop Scale, World-Unit & Table Grounding Calibration
// Shared single source of truth between Node.js Director (lib/maou-engine.js) and Browser 3D Engine (public/scene3d.js).
// Ensures all props maintain realistic proportions relative to a 1.56m stylized humanoid character,
// sit cleanly on the active environment floor without sinking or floating, and expose calibrated hand grip offsets.

export const CHARACTER_REF_HEIGHT_M = 1.56;

export const ENVIRONMENT_FLOOR_Y = Object.freeze({
  wood_desk: 0.041,
  lab_bench: 0.041,
  kitchen_tile: 0.041,
  backyard_cutaway: 0.02,
  farm_trench: 0.04,
  outdoor_sky: 0.02,
  runway_tarmac: 0.0,
  house_bunker: 0.0,
  house_bunker_subterranean: -1.41
});

export function getEnvironmentFloorY(environment = "wood_desk", cameraShot = "") {
  const env = String(environment || "wood_desk").trim().toLowerCase();
  if (env === "house_bunker" && (cameraShot === "bunker_view" || cameraShot === "full_cross_section")) {
    return ENVIRONMENT_FLOOR_Y.house_bunker_subterranean;
  }
  return ENVIRONMENT_FLOOR_Y[env] ?? ENVIRONMENT_FLOOR_Y.wood_desk;
}

// Character-relative physical prop dimensions (meters for a 1.56m character)
export const PROP_DIMENSION_SPECS = Object.freeze({
  cup_mug: Object.freeze({
    defaultRadius: 0.082,
    minRadius: 0.055,
    maxRadius: 0.125,
    defaultH: 0.19,
    minH: 0.13,
    maxH: 0.26,
    gripMode: "single_side_handle",
    // Offset from rightHandSocket to cup center when held (handle/side sits in palm, rim stays clear of eyes)
    handGripOffset: Object.freeze([0.045, 0.01, 0.055]),
    mouthOffset: Object.freeze([0.0, -0.02, 0.08]),
    massKg: 0.45
  }),
  beaker: Object.freeze({
    defaultRadius: 0.095,
    minRadius: 0.06,
    maxRadius: 0.15,
    defaultH: 0.24,
    minH: 0.15,
    maxH: 0.34,
    gripMode: "single_side_handle",
    handGripOffset: Object.freeze([0.05, 0.0, 0.05]),
    mouthOffset: Object.freeze([0.0, -0.01, 0.09]),
    massKg: 0.55
  }),
  sphere: Object.freeze({
    defaultRadius: 0.115,
    minRadius: 0.05,
    maxRadius: 0.24,
    defaultH: 0.23,
    minH: 0.10,
    maxH: 0.48,
    gripMode: "palm_cradle",
    handGripOffset: Object.freeze([0.0, 0.075, 0.02]),
    massKg: 0.85
  }),
  box: Object.freeze({
    defaultW: 0.38,
    defaultH: 0.28,
    defaultD: 0.30,
    minDim: 0.10,
    maxDim: 1.85,
    gripMode: "two_hand_sides",
    massKg: 2.6
  }),
  battery_cell: Object.freeze({
    defaultW: 0.18,
    defaultH: 0.26,
    defaultD: 0.16,
    minDim: 0.08,
    maxDim: 0.75,
    gripMode: "single_side_handle",
    massKg: 0.7
  }),
  pot_pan: Object.freeze({
    defaultRadius: 0.22,
    minRadius: 0.14,
    maxRadius: 0.38,
    defaultH: 0.20,
    minH: 0.12,
    maxH: 0.36,
    gripMode: "two_hand_sides",
    massKg: 1.8
  })
});

function clampRange(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Normalizes and validates prop dimensions relative to character scale so handheld props
 * (like cup_mug) can never accidentally inflate to giant 0.70m dimensions.
 */
export function calibratePropSpec(rawObj = {}, environment = "wood_desk", cameraShot = "") {
  if (!rawObj || typeof rawObj !== "object") return rawObj;
  const kind = String(rawObj.kind || "box");
  const spec = PROP_DIMENSION_SPECS[kind];
  const floorY = getEnvironmentFloorY(environment, cameraShot);
  const out = { ...rawObj };

  if (kind === "cup_mug" || kind === "beaker" || kind === "pot_pan") {
    // Reject legacy oversized defaults (0.32/0.35 radius or 0.48/0.70 height) unless explicitly tiny/handheld
    const rawR = Number(rawObj.radius ?? rawObj.rTop);
    const rawH = Number(rawObj.h ?? rawObj.height);
    const r =
      Number.isFinite(rawR) && rawR > 0 && rawR <= spec.maxRadius
        ? clampRange(rawR, spec.minRadius, spec.maxRadius, spec.defaultRadius)
        : spec.defaultRadius;
    const h =
      Number.isFinite(rawH) && rawH > 0 && rawH <= spec.maxH
        ? clampRange(rawH, spec.minH, spec.maxH, spec.defaultH)
        : spec.defaultH;
    out.radius = Number(r.toFixed(3));
    out.rTop = out.radius;
    out.rBottom = out.radius;
    out.h = Number(h.toFixed(3));
    out.w = Number((r * 2).toFixed(3));
    out.d = Number((r * 2).toFixed(3));
  } else if (kind === "sphere") {
    const rawR = Number(rawObj.radius ?? rawObj.r);
    const r = Number.isFinite(rawR) && rawR > 0
      ? clampRange(rawR, spec.minRadius, spec.maxRadius, spec.defaultRadius)
      : spec.defaultRadius;
    out.radius = Number(r.toFixed(3));
    out.h = Number((r * 2).toFixed(3));
    out.w = out.h;
    out.d = out.h;
  } else if (kind === "box") {
    out.w = Number(clampRange(rawObj.w, spec.minDim, spec.maxDim, spec.defaultW).toFixed(3));
    out.h = Number(clampRange(rawObj.h ?? rawObj.height, spec.minDim, spec.maxDim, spec.defaultH).toFixed(3));
    out.d = Number(clampRange(rawObj.d, spec.minDim, spec.maxDim, spec.defaultD).toFixed(3));
  } else if (kind === "battery_cell") {
    out.w = Number(clampRange(rawObj.w, spec.minDim, spec.maxDim, spec.defaultW).toFixed(3));
    out.h = Number(clampRange(rawObj.h ?? rawObj.height, spec.minDim, spec.maxDim, spec.defaultH).toFixed(3));
    out.d = Number(clampRange(rawObj.d, spec.minDim, spec.maxDim, spec.defaultD).toFixed(3));
  }

  // Table-relative grounding for centered primitives (never sink half-underground!)
  const nonGroundedKinds = new Set(["spotlight_cone", "sound_rings", "callout_pin", "particles", "flow", "pipe", "wire_cable", "vector_arrows", "glb_model"]);
  if (!nonGroundedKinds.has(kind)) {
    const halfH = kind === "sphere"
      ? (out.radius || 0.115)
      : Number.isFinite(Number(out.h))
        ? Number(out.h) * 0.5
        : Number(out.radius || 0.25);
    const curY = Number(out.y);
    if (!Number.isFinite(curY) || curY < floorY + halfH) {
      out.y = Number((floorY + halfH).toFixed(4));
    }
  }

  return out;
}

/**
 * Returns calibrated hand attachment metadata for single-hand or two-hand physical interaction.
 */
export function getHandGripSpec(kind = "box", halfW = 0.18, halfH = 0.14, halfD = 0.15) {
  const spec = PROP_DIMENSION_SPECS[kind];
  if (kind === "cup_mug" || kind === "beaker") {
    return {
      gripMode: "single_side_handle",
      handGripOffset: [...spec.handGripOffset],
      mouthOffset: [...spec.mouthOffset],
      massKg: spec.massKg,
      twoHandSpanX: Math.max(0.08, halfW + 0.02)
    };
  }
  if (kind === "sphere") {
    return {
      gripMode: "palm_cradle",
      handGripOffset: [0, Math.min(0.11, halfH * 0.72), 0.02],
      massKg: spec.massKg,
      twoHandSpanX: Math.max(0.10, halfW + 0.02)
    };
  }
  return {
    gripMode: "two_hand_sides",
    handGripOffset: [0, 0, Math.min(0.16, halfD * 0.55)],
    massKg: spec?.massKg || 2.4,
    twoHandSpanX: Math.max(0.14, Math.min(0.32, halfW + 0.02))
  };
}
