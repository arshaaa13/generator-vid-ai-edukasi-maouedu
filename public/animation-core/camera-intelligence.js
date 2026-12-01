// MaouEdu Animation Core — Cinematic Camera Intelligence Engine
// Chooses storytelling-driven shot type, camera movement, tracking focus point, FOV, and Depth-of-Field
// based on scene phase, character activity, and hand-object interaction — eliminating static/random cameras.

export const CINEMATIC_SHOT_PROFILES = Object.freeze({
  wide_establishing: {
    shotType: "wide_establishing",
    movement: "slow_pan_push",
    fov: 50,
    dofAperture: 0.12,
    distMul: 1.34,
    elevBase: 0.52,
    azBase: 0.58,
    focusTarget: "stage_center"
  },
  medium_shot: {
    shotType: "medium_shot",
    movement: "gentle_dolly",
    fov: 46,
    dofAperture: 0.22,
    distMul: 1.0,
    elevBase: 0.28,
    azBase: 0.26,
    focusTarget: "character_torso"
  },
  closeup_drama: {
    shotType: "closeup_drama",
    movement: "dramatic_push_in",
    fov: 40,
    dofAperture: 0.36,
    distMul: 0.74,
    elevBase: 0.21,
    azBase: -0.34,
    focusTarget: "character_face"
  },
  extreme_closeup: {
    shotType: "extreme_closeup",
    movement: "macro_lock_push",
    fov: 35,
    dofAperture: 0.45,
    distMul: 0.64,
    elevBase: 0.22,
    azBase: 0.18,
    focusTarget: "hand_object_contact"
  },
  tracking_shot: {
    shotType: "tracking_shot",
    movement: "lateral_follow",
    fov: 48,
    dofAperture: 0.20,
    distMul: 0.96,
    elevBase: 0.24,
    azBase: 0.22,
    focusTarget: "character_root"
  },
  low_angle_hazard: {
    shotType: "low_angle_hazard",
    movement: "surge_shake",
    fov: 52,
    dofAperture: 0.24,
    distMul: 0.82,
    elevBase: 0.08,
    azBase: -0.50,
    focusTarget: "hazard_subject"
  },
  orbit_inspect: {
    shotType: "orbit_inspect",
    movement: "smooth_orbital_arc",
    fov: 46,
    dofAperture: 0.26,
    distMul: 0.96,
    elevBase: 0.31,
    azBase: -0.60,
    focusTarget: "interaction_object"
  },
  hero_climax_push: {
    shotType: "hero_climax_push",
    movement: "crane_rise_dolly",
    fov: 45,
    dofAperture: 0.30,
    distMul: 1.02,
    elevBase: 0.12,
    azBase: 0.40,
    focusTarget: "character_hero"
  }
});

/**
 * Directs a storytelling-motivated camera setup from scene phase, motion activity, and previous shot.
 */
export function planCinematicCamera({
  phase = "HOOK",
  activity = "explain_present",
  existingShot = "",
  prevShot = "",
  sceneIndex = 0
} = {}) {
  const p = String(phase || "HOOK").toUpperCase();
  const act = String(activity || "explain_present");

  let chosen = existingShot && CINEMATIC_SHOT_PROFILES[existingShot] ? existingShot : "";

  if (!chosen || chosen === prevShot) {
    if (act === "walk_approach" || act === "run_urgent") {
      chosen = prevShot === "tracking_shot" ? "wide_establishing" : "tracking_shot";
    } else if (act.startsWith("character_")) {
      chosen = prevShot === "wide_establishing" ? "medium_shot" : "wide_establishing";
    } else if (act === "lift_two_hands") {
      chosen = prevShot === "medium_shot" ? "orbit_inspect" : "medium_shot";
    } else if (act === "pickup_drink" || act === "pickup_inspect") {
      chosen = prevShot === "extreme_closeup" ? "medium_shot" : "extreme_closeup";
    } else if (act === "push_slide" || act === "drop_release") {
      chosen = prevShot === "medium_shot" ? "orbit_inspect" : "medium_shot";
    } else if (act === "jump_leap") {
      chosen = prevShot === "low_angle_hazard" ? "tracking_shot" : "low_angle_hazard";
    } else if (p === "HOOK") {
      chosen = sceneIndex === 0 ? "wide_establishing" : "medium_shot";
    } else if (p === "TAPI") {
      chosen = prevShot === "low_angle_hazard" ? "closeup_drama" : "low_angle_hazard";
    } else if (p === "JADI") {
      chosen = prevShot === "orbit_inspect" ? "medium_shot" : "orbit_inspect";
    } else if (p === "CLIMAX") {
      chosen = "hero_climax_push";
    } else {
      chosen = "medium_shot";
    }
  }

  if (chosen === prevShot) {
    const rotation = [
      "wide_establishing",
      "tracking_shot",
      "closeup_drama",
      "orbit_inspect",
      "extreme_closeup",
      "low_angle_hazard",
      "hero_climax_push"
    ];
    chosen = rotation.find((s) => s !== prevShot) || "medium_shot";
  }

  const prof = CINEMATIC_SHOT_PROFILES[chosen] || CINEMATIC_SHOT_PROFILES.medium_shot;
  return {
    shotType: prof.shotType,
    movement: prof.movement,
    focusTarget: prof.focusTarget,
    fov: prof.fov,
    dofAperture: prof.dofAperture,
    angleDeg: Math.round((prof.elevBase * 180) / Math.PI),
    trackCharacter: prof.shotType === "tracking_shot" || prof.focusTarget === "character_root" || prof.focusTarget === "hand_object_contact"
  };
}
