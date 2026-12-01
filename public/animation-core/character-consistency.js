// MaouEdu Animation Core — Character Consistency Engine
// Single source of truth shared between Node.js Director/QC and Browser 2D/3D Production Engines.
// Locks facial geometry ratios, body proportions, skin/clothing materials, hair/horns, accessories,
// deterministic style seed, and canonical visual anchors across all scenes of a video.

export const CANONICAL_CHARACTERS = Object.freeze({
  ipul_worker: Object.freeze({
    id: "ipul_worker",
    displayName: "Ipul (Si Manusia Fana)",
    role: "3d_protagonist",
    engineSupport: ["classic_3d"],
    deterministicSeed: 40917,
    canonicalAnchor: null,
    proportions: Object.freeze({
      totalHeight: 1.56,
      headRadius: 0.228,
      torsoHeight: 0.54,
      shoulderHalfWidth: 0.26,
      upperArmLength: 0.24,
      forearmLength: 0.25,
      thighLength: 0.285,
      shinLength: 0.285,
      hipHalfWidth: 0.11
    }),
    appearance: Object.freeze({
      skinColor: "#fcd5b8",
      skinRoughness: 0.58,
      hairColor: "#18181b",
      eyeIrisColor: "#1e293b",
      hoodieColor: "#14b8a6",
      hoodieTrimColor: "#0f766e",
      pantsColor: "#1e293b",
      shoeColor: "#f8fafc",
      shoeSoleColor: "#ef4444",
      blushColor: "#fb7185"
    }),
    accessories: Object.freeze({
      defaultHat: "none",
      allowedHats: ["none", "caping", "chef_hat"],
      defaultTool: "none"
    }),
    identityTraitsPrompt:
      "Consistent 3D stylized male character Ipul: teal hoodie (#14b8a6) with dark teal trim (#0f766e), dark slate pants (#1e293b), white sneakers with red soles, warm peach skin (#fcd5b8), short dark hair (#18181b), expressive dark eyes and brows. Keep identical height, face shape, proportions, and outfit across every scene."
  }),

  budi_partner: Object.freeze({
    id: "budi_partner",
    displayName: "Budi (Rekan Eksperimen)",
    role: "3d_partner",
    engineSupport: ["classic_3d"],
    deterministicSeed: 61423,
    canonicalAnchor: null,
    proportions: Object.freeze({
      totalHeight: 1.58,
      headRadius: 0.225,
      torsoHeight: 0.55,
      shoulderHalfWidth: 0.265,
      upperArmLength: 0.24,
      forearmLength: 0.25,
      thighLength: 0.29,
      shinLength: 0.29,
      hipHalfWidth: 0.112
    }),
    appearance: Object.freeze({
      skinColor: "#eab68d",
      skinRoughness: 0.56,
      hairColor: "#451a03",
      eyeIrisColor: "#1e3a8a",
      hoodieColor: "#2563eb",
      hoodieTrimColor: "#f59e0b",
      pantsColor: "#334155",
      shoeColor: "#f1f5f9",
      shoeSoleColor: "#f59e0b",
      blushColor: "#fb7185"
    }),
    accessories: Object.freeze({
      defaultHat: "none",
      allowedHats: ["none"],
      defaultTool: "none"
    }),
    identityTraitsPrompt:
      "Consistent 3D stylized male partner character Budi: royal blue jacket (#2563eb) with amber trim (#f59e0b), slate charcoal pants (#334155), light sneakers with amber soles, warm tan skin (#eab68d), dark brown hair (#451a03). Distinct identity from Ipul."
  }),

  maou_overlord: Object.freeze({
    id: "maou_overlord",
    displayName: "Maou Vaelen (Sang Raja Iblis)",
    role: "2d_host_narrator",
    engineSupport: ["anime_mappa", "classic_3d"],
    deterministicSeed: 88109,
    canonicalAnchor: "/style-anchors/mc_default.jpg",
    lockedPosePack: Object.freeze({
      default: "/assets/mappa/poses_mc_locked/pose_default_smirk.png",
      explaining: "/assets/mappa/poses_mc_locked/pose_explaining.png",
      panic: "/assets/mappa/poses_mc_locked/pose_shock_panic.png",
      climax: "/assets/mappa/poses_mc_locked/pose_climax_domain.png"
    }),
    proportions: Object.freeze({
      adultHeadBodyRatio: 7.5,
      jawlineStyle: "sharp_adult_zero_chibi",
      asymmetricHorns: Object.freeze({
        viewerLeft: "intact_curved_obsidian",
        viewerRight: "cracked_broken_magma_glow",
        neverMirror: true
      })
    }),
    appearance: Object.freeze({
      skinColor: "#e8d5c8",
      hairColor: "#b8c0cc",
      hairAccentStreak: "#dc2626",
      eyeIrisColor: "#f59e0b",
      outfitPrimary: "#0f111a",
      outfitTrim: "#f59e0b",
      broochColor: "#e11d48",
      gloveColor: "#11131c"
    }),
    accessories: Object.freeze({
      crimsonBroochSide: "left_lapel",
      silverRingOnGlove: true
    }),
    identityTraitsPrompt:
      "Strict 1:1 identity lock to mc_default.jpg: adult Demon Lord Maou Vaelen (ZERO chibi), ash-silver hair with single crimson center bang, amber-gold sharp eyes, ASYMMETRIC horns (viewer-left intact curved, viewer-right broken with crimson magma cracks — NEVER mirrored), black high-collar tailored coat with gold trim, left-side crimson brooch, black gloves with silver ring."
  })
});

function hashSeedString(input = "") {
  const s = String(input || "maouedu");
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0) % 999999;
}

/**
 * Builds an immutable per-video Character Consistency Lock carried across every scene.
 */
export function buildCharacterConsistencyLock({
  characterId = "ipul_worker",
  renderMode = "classic_3d",
  topic = "",
  hatOverride = "none"
} = {}) {
  const base =
    CANONICAL_CHARACTERS[characterId] ||
    (renderMode === "anime_mappa" ? CANONICAL_CHARACTERS.maou_overlord : CANONICAL_CHARACTERS.ipul_worker);

  const allowedHats = base.accessories?.allowedHats || ["none"];
  const lockedHat = allowedHats.includes(hatOverride) ? hatOverride : base.accessories?.defaultHat || "none";
  const videoSeed = base.deterministicSeed + (hashSeedString(topic) % 997);

  return {
    lockVersion: 1,
    characterId: base.id,
    displayName: base.displayName,
    role: base.role,
    renderMode,
    deterministicSeed: videoSeed,
    canonicalAnchor: base.canonicalAnchor || null,
    proportions: { ...base.proportions },
    appearance: { ...base.appearance },
    accessories: {
      ...(base.accessories || {}),
      lockedHat
    },
    identityHash: `${base.id}:${base.appearance.hoodieColor || base.appearance.outfitPrimary}:${base.appearance.hairColor}:${lockedHat}:${videoSeed}`,
    identityTraitsPrompt: base.identityTraitsPrompt
  };
}

/**
 * Formats a concise consistency anchor block for LLM Director / Image-to-Video prompts.
 */
export function formatCharacterConsistencyPrompt(lock) {
  if (!lock) return "";
  return [
    `CHARACTER CONSISTENCY LOCK (${lock.characterId} • seed=${lock.deterministicSeed}):`,
    lock.identityTraitsPrompt,
    lock.canonicalAnchor ? `Canonical Visual Reference: ${lock.canonicalAnchor}` : "",
    lock.accessories?.lockedHat && lock.accessories.lockedHat !== "none"
      ? `Locked Accessory: ${lock.accessories.lockedHat} (keep consistent unless scene explicitly removes it).`
      : ""
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Validates that a scene's character descriptor or rendered telemetry did not drift from the video's lock.
 */
export function validateCharacterIdentity(sceneCharacter = {}, lock = null) {
  if (!lock) return { consistent: true, driftIssues: [] };
  const driftIssues = [];
  if (sceneCharacter.characterId && sceneCharacter.characterId !== lock.characterId) {
    driftIssues.push(`characterId drifted (${sceneCharacter.characterId} != ${lock.characterId})`);
  }
  if (sceneCharacter.identityHash && sceneCharacter.identityHash !== lock.identityHash) {
    driftIssues.push(`identityHash mismatch (${sceneCharacter.identityHash} != ${lock.identityHash})`);
  }
  if (sceneCharacter.appearance) {
    for (const key of ["skinColor", "hairColor", "hoodieColor", "outfitPrimary", "pantsColor"]) {
      if (
        lock.appearance?.[key] &&
        sceneCharacter.appearance[key] &&
        String(sceneCharacter.appearance[key]).toLowerCase() !== String(lock.appearance[key]).toLowerCase()
      ) {
        driftIssues.push(`appearance.${key} drifted (${sceneCharacter.appearance[key]} != ${lock.appearance[key]})`);
      }
    }
  }
  if (
    lock.proportions?.totalHeight &&
    sceneCharacter.proportions?.totalHeight &&
    Math.abs(Number(sceneCharacter.proportions.totalHeight) - lock.proportions.totalHeight) > 0.04
  ) {
    driftIssues.push("character totalHeight proportion drifted");
  }
  return {
    consistent: driftIssues.length === 0,
    driftIssues
  };
}
