// MaouEdu Animation Core — AI Motion Intelligence Engine
// Analyzes Indonesian/English scene scripts + visual context to decompose character activities
// into ordered physical sub-actions (gaze -> locomotion -> IK reach -> finger grasp -> lift/manipulate -> settle),
// plus cross-scene continuity linking & Phase 2 Dialogue-Driven Acting Intelligence.

import { buildDialogueActingPlan } from "./dialogue-acting-director.js";

export const MULTI_CHARACTER_ACTIVITIES = new Set([
  "character_conversation",
  "character_handshake",
  "character_handoff",
  "character_argument",
  "character_cooperation"
]);

export function isMultiCharacterActivity(activity = "") {
  return MULTI_CHARACTER_ACTIVITIES.has(String(activity || ""));
}

export const ALLOWED_ACTIVITIES = new Set([
  "walk_approach",
  "run_urgent",
  "pickup_drink",
  "pickup_inspect",
  "lift_two_hands",
  "push_slide",
  "drop_release",
  "pour_mix",
  "operate_build",
  "jump_leap",
  "squat_hold",
  "sit_observe",
  "inspect_observe",
  "panic_recoil",
  "celebrate_victory",
  "explain_present",
  "character_conversation",
  "character_handshake",
  "character_handoff",
  "character_argument",
  "character_cooperation"
]);

export const ACTIVITY_TEMPLATES = Object.freeze({
  walk_approach: {
    activity: "walk_approach",
    summary: "Karakter berjalan natural mendekati subjek eksperimen lalu berhenti stabil di dalam bingkai kamera.",
    locomotion: { type: "walk", startOffset: [-0.66, 0, -0.52], endOffset: [0.10, 0, -0.36], speedNorm: 1.0 },
    interaction: { contactType: "none", attachSocket: null, objectReaction: "idle", massKg: 0.5 },
    steps: [
      { id: "orient_gaze", label: "Melihat arah tujuan", startPct: 0.0, endPct: 0.14, pose: "look_target", ikMode: "none", fingerCurl: 0.25 },
      { id: "walk_stride", label: "Berjalan dengan ayunan kaki & lengan terkoordinasi", startPct: 0.14, endPct: 0.78, pose: "walk_cycle", ikMode: "none", fingerCurl: 0.3 },
      { id: "settle_inspect", label: "Berhenti stabil dan mencondongkan tubuh mengamati objek", startPct: 0.78, endPct: 1.0, pose: "inspect_lean", ikMode: "point", fingerCurl: 0.2 }
    ]
  },

  run_urgent: {
    activity: "run_urgent",
    summary: "Karakter berlari cepat dengan condong tubuh dinamis lalu mengerem langkah secara natural sebelum objek.",
    locomotion: { type: "run", startOffset: [-0.74, 0, -0.52], endOffset: [0.06, 0, -0.38], speedNorm: 1.55 },
    interaction: { contactType: "none", attachSocket: null, objectReaction: "idle", massKg: 0.5 },
    steps: [
      { id: "lean_launch", label: "Antisipasi condong ke depan", startPct: 0.0, endPct: 0.12, pose: "crouch_launch", ikMode: "none", fingerCurl: 0.7 },
      { id: "sprint_stride", label: "Berlari cepat dengan lutut terangkat & ayunan lengan", startPct: 0.12, endPct: 0.76, pose: "run_cycle", ikMode: "none", fingerCurl: 0.75 },
      { id: "brake_brace", label: "Mengerem langkah kaki depan & menahan momentum tubuh", startPct: 0.76, endPct: 1.0, pose: "brake_decel", ikMode: "none", fingerCurl: 0.22 }
    ]
  },

  pickup_drink: {
    activity: "pickup_drink",
    summary: "Urutan fisik mengambil gelas/wadah: melihat gelas -> menjangkau dengan IK -> membuka & menggenggam jari -> mengangkat -> membawa ke mulut -> meletakkan kembali.",
    locomotion: { type: "step_adjust", startOffset: [-0.28, 0, -0.62], endOffset: [-0.14, 0, -0.54], speedNorm: 0.65 },
    interaction: { contactType: "grasp_lift", attachSocket: "rightHandSocket", objectReaction: "carried", massKg: 0.6 },
    steps: [
      { id: "look_at_object", label: "1. Karakter melihat objek target", startPct: 0.0, endPct: 0.12, pose: "look_target", ikMode: "prepare", fingerCurl: 0.2 },
      { id: "reach_hand_ik", label: "2. Menggerakkan tangan menuju objek via 2-bone IK", startPct: 0.12, endPct: 0.30, pose: "reach_forward", ikMode: "reach_object", fingerCurl: 0.06 },
      { id: "open_grasp", label: "3. Membuka lalu menggenggam objek dengan jari", startPct: 0.30, endPct: 0.44, pose: "grasp_hold", ikMode: "grasp_object", fingerCurl: 0.92 },
      { id: "lift_object", label: "4. Mengangkat objek ke tinggi dada dengan kompensasi berat tubuh", startPct: 0.44, endPct: 0.58, pose: "lift_weight", ikMode: "lift_up", fingerCurl: 0.95 },
      { id: "bring_to_mouth", label: "5. Menggerakkan gelas mulus ke mulut & menahan posisi teguk", startPct: 0.58, endPct: 0.84, pose: "drink_tilt", ikMode: "to_mouth", fingerCurl: 0.95 },
      { id: "return_place", label: "6. Menurunkan dan meletakkan kembali dengan follow-through lembut", startPct: 0.84, endPct: 1.0, pose: "place_gentle", ikMode: "place_object", fingerCurl: 0.14 }
    ]
  },

  pickup_inspect: {
    activity: "pickup_inspect",
    summary: "Mengambil objek dari meja, mengangkatnya setinggi mata untuk diperiksa detail, lalu meletakkannya rapi.",
    locomotion: { type: "step_adjust", startOffset: [-0.32, 0, -0.64], endOffset: [-0.14, 0, -0.54], speedNorm: 0.65 },
    interaction: { contactType: "grasp_lift", attachSocket: "rightHandSocket", objectReaction: "carried", massKg: 1.1 },
    steps: [
      { id: "look_at_object", label: "1. Karakter melihat objek target", startPct: 0.0, endPct: 0.16, pose: "look_target", ikMode: "prepare", fingerCurl: 0.2 },
      { id: "reach_hand_ik", label: "2. Menjangkau objek dengan tangan kanan IK", startPct: 0.16, endPct: 0.35, pose: "reach_forward", ikMode: "reach_object", fingerCurl: 0.05 },
      { id: "open_grasp", label: "3. Menyesuaikan jari dan menggenggam objek", startPct: 0.35, endPct: 0.47, pose: "grasp_hold", ikMode: "grasp_object", fingerCurl: 0.92 },
      { id: "lift_inspect", label: "4. Mengangkat objek ke garis pandang & memeriksa", startPct: 0.47, endPct: 0.82, pose: "inspect_held", ikMode: "to_eye_inspect", fingerCurl: 0.95 },
      { id: "place_back", label: "5. Meletakkan objek kembali menapak di meja", startPct: 0.82, endPct: 1.0, pose: "place_gentle", ikMode: "place_object", fingerCurl: 0.15 }
    ]
  },

  lift_two_hands: {
    activity: "lift_two_hands",
    summary: "Mengangkat objek berat dengan kedua tangan simultan: jongkok lutut -> kedua tangan IK menyentuh sisi kotak -> menggenggam dua sisi -> berdiri mengangkat ke dada -> menahan keseimbangan -> meletakkan kembali.",
    locomotion: { type: "step_adjust", startOffset: [-0.04, 0, -0.52], endOffset: [0.0, 0, -0.44], speedNorm: 0.5 },
    interaction: { contactType: "two_hand_lift", attachSocket: "dualHandMidpoint", objectReaction: "carried_two_hands", massKg: 3.4 },
    steps: [
      { id: "approach_align", label: "1. Menjajarkan tubuh & melihat sisi kotak berat", startPct: 0.0, endPct: 0.14, pose: "look_target", ikMode: "dual_prepare", fingerCurl: 0.15 },
      { id: "squat_reach_both", label: "2. Menekuk lutut (squat) & menjangkau kedua sisi kotak via Dual IK", startPct: 0.14, endPct: 0.34, pose: "squat_reach", ikMode: "dual_reach", fingerCurl: 0.08 },
      { id: "grasp_both", label: "3. Kedua telapak & jari mencengkeram kuat sisi kiri-kanan kotak", startPct: 0.34, endPct: 0.46, pose: "squat_grasp", ikMode: "dual_grasp", fingerCurl: 0.94 },
      { id: "lift_both_stand", label: "4. Mendorong tungkai berdiri sambil mengangkat beban dengan kompensasi torso", startPct: 0.46, endPct: 0.70, pose: "lift_two_hands_up", ikMode: "dual_lift", fingerCurl: 0.96 },
      { id: "hold_carry_balance", label: "5. Menahan kotak stabil setinggi dada dengan kedua tangan", startPct: 0.70, endPct: 0.85, pose: "carry_two_hands", ikMode: "dual_hold", fingerCurl: 0.95 },
      { id: "lower_place_both", label: "6. Menekuk lutut kembali & meletakkan kotak mulus di meja", startPct: 0.85, endPct: 1.0, pose: "lower_place", ikMode: "dual_place", fingerCurl: 0.14 }
    ]
  },

  character_conversation: {
    activity: "character_conversation",
    summary: "Dua karakter berdiri saling berhadapan dalam koordinat panggung bersama, bergantian berbicara dengan anggukan, kontak mata, dan gestur komunikatif.",
    locomotion: { type: "idle", startOffset: [-0.48, 0, -0.34], endOffset: [-0.46, 0, -0.34], speedNorm: 0.25 },
    interaction: { contactType: "social_dialogue", attachSocket: null, objectReaction: "idle", massKg: 0 },
    partnerRole: { startOffset: [0.50, 0, -0.30], endOffset: [0.48, 0, -0.30], action: "listen_and_reply" },
    steps: [
      { id: "greet_eye_contact", label: "1. Saling menatap & menyapa dengan anggukan", startPct: 0.0, endPct: 0.22, pose: "social_greet", ikMode: "none", fingerCurl: 0.18 },
      { id: "speaker_a_explain", label: "2. Karakter A menjelaskan dengan gestur tangan, Karakter B menyimak & mengangguk", startPct: 0.22, endPct: 0.62, pose: "social_talk_a", ikMode: "none", fingerCurl: 0.22 },
      { id: "speaker_b_reply", label: "3. Karakter B membalas dengan gestur ekspresif, Karakter A merespons", startPct: 0.62, endPct: 1.0, pose: "social_talk_b", ikMode: "none", fingerCurl: 0.20 }
    ]
  },

  character_handshake: {
    activity: "character_handshake",
    summary: "Dua karakter saling mendekat, menjulurkan tangan kanan bertemu presisi via IK, berjabat tangan dua ayunan, lalu melepas dengan ramah.",
    locomotion: { type: "step_adjust", startOffset: [-0.54, 0, -0.32], endOffset: [-0.42, 0, -0.32], speedNorm: 0.4 },
    interaction: { contactType: "hand_to_hand", attachSocket: null, objectReaction: "idle", massKg: 0 },
    partnerRole: { startOffset: [0.54, 0, -0.32], endOffset: [0.42, 0, -0.32], action: "handshake_partner" },
    steps: [
      { id: "step_greet", label: "1. Melangkah mendekat & membangun kontak mata", startPct: 0.0, endPct: 0.22, pose: "social_greet", ikMode: "handshake_prepare", fingerCurl: 0.15 },
      { id: "extend_hands", label: "2. Kedua karakter mengulurkan tangan bertemu di titik tengah", startPct: 0.22, endPct: 0.44, pose: "handshake_reach", ikMode: "handshake_meet", fingerCurl: 0.10 },
      { id: "clasp_shake", label: "3. Menggenggam erat & mengayunkan jabatan tangan secara sinkron", startPct: 0.44, endPct: 0.80, pose: "handshake_pump", ikMode: "handshake_pump", fingerCurl: 0.88 },
      { id: "release_nod", label: "4. Melepaskan tangan & mengangguk sepakat", startPct: 0.80, endPct: 1.0, pose: "social_agree", ikMode: "none", fingerCurl: 0.20 }
    ]
  },

  character_handoff: {
    activity: "character_handoff",
    summary: "Karakter A mengambil objek dari meja lalu menyerahkannya ke Karakter B di titik tengah; kepemilikan objek berpindah mulus dari tangan A ke tangan B.",
    locomotion: { type: "step_adjust", startOffset: [-0.48, 0, -0.36], endOffset: [-0.44, 0, -0.34], speedNorm: 0.35 },
    interaction: { contactType: "character_handoff", attachSocket: "rightHandSocket", objectReaction: "handoff", massKg: 0.5 },
    partnerRole: { startOffset: [0.50, 0, -0.34], endOffset: [0.44, 0, -0.34], action: "receive_handoff" },
    steps: [
      { id: "greet_pickup", label: "1. Karakter A menyapa & meraih objek di meja", startPct: 0.0, endPct: 0.26, pose: "handoff_pickup", ikMode: "handoff_pickup", fingerCurl: 0.88 },
      { id: "extend_offer", label: "2. Karakter A mengulurkan objek ke depan; Karakter B menjangkau menerima", startPct: 0.26, endPct: 0.54, pose: "handoff_offer", ikMode: "handoff_offer", fingerCurl: 0.92 },
      { id: "partner_receive_transfer", label: "3. Tangan Karakter B menggenggam objek & kepemilikan berpindah mulus", startPct: 0.54, endPct: 0.80, pose: "handoff_transfer", ikMode: "handoff_transfer", fingerCurl: 0.14 },
      { id: "acknowledge_settle", label: "4. Karakter B menarik objek dengan aman & keduanya mengangguk", startPct: 0.80, endPct: 1.0, pose: "social_agree", ikMode: "handoff_done", fingerCurl: 0.20 }
    ]
  },

  character_argument: {
    activity: "character_argument",
    summary: "Dua karakter berdebat dinamis: condong badan bergantian, gestur menunjuk tegas, ekspresi alis menukik, dan jarak aman tetap terjaga.",
    locomotion: { type: "idle", startOffset: [-0.48, 0, -0.34], endOffset: [-0.44, 0, -0.34], speedNorm: 0.45 },
    interaction: { contactType: "social_conflict", attachSocket: null, objectReaction: "idle", massKg: 0 },
    partnerRole: { startOffset: [0.48, 0, -0.32], endOffset: [0.46, 0, -0.32], action: "argue_counter" },
    steps: [
      { id: "challenge_a", label: "1. Karakter A condong menuding, Karakter B mundur waspada", startPct: 0.0, endPct: 0.45, pose: "argue_a", ikMode: "none", fingerCurl: 0.35 },
      { id: "counter_b", label: "2. Karakter B membalas tegas dengan gestur kedua tangan", startPct: 0.45, endPct: 0.82, pose: "argue_b", ikMode: "none", fingerCurl: 0.40 },
      { id: "tension_hold", label: "3. Keduanya menahan sikap berhadapan penuh ketegangan", startPct: 0.82, endPct: 1.0, pose: "argue_hold", ikMode: "none", fingerCurl: 0.30 }
    ]
  },

  character_cooperation: {
    activity: "character_cooperation",
    summary: "Dua karakter bekerja sama berdampingan di meja eksperimen: saling mengoordinasikan inspeksi, penstabilan objek, dan sinyal setuju.",
    locomotion: { type: "step_adjust", startOffset: [-0.46, 0, -0.44], endOffset: [-0.42, 0, -0.40], speedNorm: 0.35 },
    interaction: { contactType: "dual_actor_cooperate", attachSocket: null, objectReaction: "idle", massKg: 1.2 },
    partnerRole: { startOffset: [0.46, 0, -0.44], endOffset: [0.42, 0, -0.40], action: "cooperate_stabilize" },
    steps: [
      { id: "align_together", label: "1. Kedua karakter sejajar memeriksa objek bersama", startPct: 0.0, endPct: 0.28, pose: "coop_align", ikMode: "coop_inspect", fingerCurl: 0.25 },
      { id: "coordinate_work", label: "2. Karakter A mengoperasikan & Karakter B menstabilkan objek", startPct: 0.28, endPct: 0.78, pose: "coop_work", ikMode: "coop_work", fingerCurl: 0.72 },
      { id: "mutual_success", label: "3. Keduanya menoleh saling mengangguk puas", startPct: 0.78, endPct: 1.0, pose: "social_agree", ikMode: "none", fingerCurl: 0.25 }
    ]
  },

  push_slide: {
    activity: "push_slide",
    summary: "Karakter memasang kuda-kuda, menyentuh objek dengan kedua tangan, lalu mendorongnya hingga bergeser dengan gesekan lantai.",
    locomotion: { type: "step_adjust", startOffset: [-0.62, 0, -0.45], endOffset: [-0.28, 0, -0.42], speedNorm: 0.85 },
    interaction: { contactType: "push_contact", attachSocket: null, objectReaction: "pushed", massKg: 2.8 },
    steps: [
      { id: "brace_stance", label: "1. Melihat objek & memasang kuda-kuda dorong", startPct: 0.0, endPct: 0.22, pose: "brace_lean", ikMode: "prepare", fingerCurl: 0.1 },
      { id: "hand_contact", label: "2. Tangan menyentuh sisi objek", startPct: 0.22, endPct: 0.40, pose: "push_contact", ikMode: "reach_object", fingerCurl: 0.05 },
      { id: "apply_push", label: "3. Mendorong objek dengan transfer berat badan", startPct: 0.40, endPct: 0.78, pose: "push_effort", ikMode: "push_follow", fingerCurl: 0.08 },
      { id: "follow_through", label: "4. Follow-through saat objek meluncur melambat oleh gesekan", startPct: 0.78, endPct: 1.0, pose: "recover_watch", ikMode: "none", fingerCurl: 0.2 }
    ]
  },

  drop_release: {
    activity: "drop_release",
    summary: "Karakter memegang objek di ketinggian lalu melepaskannya sehingga jatuh karena gravitasi dan memantul lembut di lantai.",
    locomotion: { type: "idle", startOffset: [-0.18, 0, -0.58], endOffset: [-0.18, 0, -0.58], speedNorm: 0.0 },
    interaction: { contactType: "release_gravity", attachSocket: "rightHandSocket", objectReaction: "dropped", massKg: 1.4 },
    steps: [
      { id: "hold_high", label: "1. Mengangkat objek tinggi siap uji gravitasi", startPct: 0.0, endPct: 0.36, pose: "lift_weight", ikMode: "lift_up", fingerCurl: 0.92 },
      { id: "open_release", label: "2. Membuka jari dan melepaskan objek", startPct: 0.36, endPct: 0.48, pose: "release_open", ikMode: "release_hold", fingerCurl: 0.02 },
      { id: "watch_fall_bounce", label: "3. Mengikuti gerak jatuh gravitasi & pantulan lantai dengan kepala & mata", startPct: 0.48, endPct: 1.0, pose: "watch_ground", ikMode: "none", fingerCurl: 0.15 }
    ]
  },

  pour_mix: {
    activity: "pour_mix",
    summary: "Karakter condong ke depan, memiringkan wadah/alat untuk menuang atau mengaduk isi eksperimen.",
    locomotion: { type: "step_adjust", startOffset: [-0.24, 0, -0.68], endOffset: [-0.08, 0, -0.62], speedNorm: 0.5 },
    interaction: { contactType: "tool_pour", attachSocket: "rightHandSocket", objectReaction: "poured", massKg: 0.9 },
    steps: [
      { id: "focus_container", label: "1. Mengamati wadah tujuan", startPct: 0.0, endPct: 0.20, pose: "inspect_lean", ikMode: "prepare", fingerCurl: 0.75 },
      { id: "tilt_pour", label: "2. Mencondongkan lengan & menuang/mengaduk secara ritmis", startPct: 0.20, endPct: 0.84, pose: "pour_active", ikMode: "pour_target", fingerCurl: 0.88 },
      { id: "settle_observe", label: "3. Menarik tangan kembali dan mengamati reaksi", startPct: 0.84, endPct: 1.0, pose: "inspect_lean", ikMode: "none", fingerCurl: 0.3 }
    ]
  },

  operate_build: {
    activity: "operate_build",
    summary: "Karakter merakit/mengoperasikan mekanisme solusi: tangan kiri menstabilkan, tangan kanan menunjuk/mengatur komponen via IK.",
    locomotion: { type: "step_adjust", startOffset: [-0.22, 0, -0.72], endOffset: [0.0, 0, -0.66], speedNorm: 0.55 },
    interaction: { contactType: "manipulate", attachSocket: null, objectReaction: "idle", massKg: 1.2 },
    steps: [
      { id: "orient_mechanism", label: "1. Memeriksa bagian mekanisme", startPct: 0.0, endPct: 0.22, pose: "point_explain", ikMode: "prepare", fingerCurl: 0.35 },
      { id: "operate_controls", label: "2. Mengoperasikan komponen dengan koordinasi kedua lengan", startPct: 0.22, endPct: 0.82, pose: "build_operate", ikMode: "reach_object", fingerCurl: 0.7 },
      { id: "present_result", label: "3. Menunjuk hasil solusi yang bekerja", startPct: 0.82, endPct: 1.0, pose: "point_explain", ikMode: "point", fingerCurl: 0.2 }
    ]
  },

  jump_leap: {
    activity: "jump_leap",
    summary: "Antisipasi jongkok -> lompatan vertikal parabolik -> mendarat dengan lutut menekuk & squash-and-stretch.",
    locomotion: { type: "jump", startOffset: [-0.25, 0, -0.68], endOffset: [0.25, 0, -0.68], speedNorm: 1.2 },
    interaction: { contactType: "none", attachSocket: null, objectReaction: "idle", massKg: 0 },
    steps: [
      { id: "anticipation_crouch", label: "1. Jongkok antisipasi menekuk lutut & ayun lengan ke belakang", startPct: 0.0, endPct: 0.26, pose: "crouch_launch", ikMode: "none", fingerCurl: 0.5 },
      { id: "airborne_arc", label: "2. Melompat melayang dengan tubuh teregang & lutut terangkat", startPct: 0.26, endPct: 0.72, pose: "jump_air", ikMode: "none", fingerCurl: 0.2 },
      { id: "landing_recover", label: "3. Mendarat dengan redaman lutut lalu berdiri stabil", startPct: 0.72, endPct: 1.0, pose: "land_recover", ikMode: "none", fingerCurl: 0.3 }
    ]
  },

  squat_hold: {
    activity: "squat_hold",
    summary: "Karakter melakukan squat biomekanis penuh: lutut menekuk dalam, pinggul turun stabil, tulang belakang seimbang, telapak kaki rata di lantai, lalu berdiri kembali.",
    locomotion: { type: "idle", startOffset: [0.0, 0, -0.45], endOffset: [0.0, 0, -0.45], speedNorm: 0 },
    interaction: { contactType: "none", attachSocket: null, objectReaction: "idle", massKg: 0 },
    steps: [
      { id: "stance_prepare", label: "1. Membuka kuda-kuda & menurunkan pusat gravitasi", startPct: 0.0, endPct: 0.16, pose: "squat_prep", ikMode: "none", fingerCurl: 0.18 },
      { id: "descend_squat", label: "2. Menekuk lutut & pinggul dalam dengan tulang belakang netral", startPct: 0.16, endPct: 0.45, pose: "squat_down", ikMode: "none", fingerCurl: 0.15 },
      { id: "hold_balanced_squat", label: "3. Menahan keseimbangan jongkok penuh dengan kaki rata menapak", startPct: 0.45, endPct: 0.76, pose: "squat_bottom", ikMode: "none", fingerCurl: 0.18 },
      { id: "rise_recover", label: "4. Mendorong tungkai kembali ke posisi berdiri tegak", startPct: 0.76, endPct: 1.0, pose: "squat_rise", ikMode: "none", fingerCurl: 0.22 }
    ]
  },

  sit_observe: {
    activity: "sit_observe",
    summary: "Karakter menekuk lutut duduk/berjongkok dekat panggung untuk mengobservasi detail lalu berdiri kembali.",
    locomotion: { type: "idle", startOffset: [0.0, 0, -0.68], endOffset: [0.0, 0, -0.68], speedNorm: 0 },
    interaction: { contactType: "none", attachSocket: null, objectReaction: "idle", massKg: 0 },
    steps: [
      { id: "descend_sit", label: "1. Menekuk pinggul & lutut turun ke posisi duduk/jongkok", startPct: 0.0, endPct: 0.28, pose: "sit_down", ikMode: "none", fingerCurl: 0.25 },
      { id: "observe_seated", label: "2. Mengamati objek dari sudut rendah secara fokus", startPct: 0.28, endPct: 0.78, pose: "seated_hold", ikMode: "point", fingerCurl: 0.25 },
      { id: "stand_up", label: "3. Mendorong tubuh berdiri tegak kembali", startPct: 0.78, endPct: 1.0, pose: "stand_recover", ikMode: "none", fingerCurl: 0.25 }
    ]
  },

  panic_recoil: {
    activity: "panic_recoil",
    summary: "Karakter kaget mundur (langkah recoil), melindungi kepala/telinga dengan ekspresi panik melihat bahaya.",
    locomotion: { type: "recoil", startOffset: [0.0, 0, -0.68], endOffset: [-0.08, 0, -0.98], speedNorm: 0.9 },
    interaction: { contactType: "reactive_avoid", attachSocket: null, objectReaction: "shaken", massKg: 0 },
    steps: [
      { id: "startle_gasp", label: "1. Kaget dan melebarkan mata ke sumber bahaya", startPct: 0.0, endPct: 0.22, pose: "startle_freeze", ikMode: "none", fingerCurl: 0.05 },
      { id: "step_back_headgrip", label: "2. Melangkah mundur sambil memegang sisi kepala", startPct: 0.22, endPct: 1.0, pose: "panic_headgrip", ikMode: "none", fingerCurl: 0.45 }
    ]
  },

  celebrate_victory: {
    activity: "celebrate_victory",
    summary: "Karakter melompat gembira dengan koordinasi kaki, torso bangga, dan kedua tangan mengepal ke atas.",
    locomotion: { type: "jump_celebrate", startOffset: [0.0, 0, -0.78], endOffset: [0.0, 0, -0.72], speedNorm: 1.0 },
    interaction: { contactType: "none", attachSocket: null, objectReaction: "idle", massKg: 0 },
    steps: [
      { id: "crouch_cheer", label: "1. Antisipasi lompat selebrasi", startPct: 0.0, endPct: 0.18, pose: "crouch_launch", ikMode: "none", fingerCurl: 0.85 },
      { id: "victory_pump", label: "2. Lompatan selebrasi + ayunan kepalan tangan kemenangan", startPct: 0.18, endPct: 1.0, pose: "climax_victory", ikMode: "none", fingerCurl: 0.95 }
    ]
  },

  explain_present: {
    activity: "explain_present",
    summary: "Karakter mengambil posisi presenter percaya diri, menunjuk subjek edukasi dengan gestur tangan ekspresif.",
    locomotion: { type: "step_adjust", startOffset: [-0.15, 0, -0.76], endOffset: [0.0, 0, -0.72], speedNorm: 0.45 },
    interaction: { contactType: "point_reference", attachSocket: null, objectReaction: "idle", massKg: 0 },
    steps: [
      { id: "turn_present", label: "1. Menghadap kamera & mengarahkan pandangan ke subjek", startPct: 0.0, endPct: 0.25, pose: "point_explain", ikMode: "point", fingerCurl: 0.2 },
      { id: "gesture_explain", label: "2. Menjelaskan mekanisme dengan gestur terkoordinasi", startPct: 0.25, endPct: 1.0, pose: "point_explain", ikMode: "point", fingerCurl: 0.25 }
    ]
  },

  inspect_observe: {
    activity: "inspect_observe",
    summary: "Karakter mencondongkan badan ke depan mengamati objek secara saksama dengan koordinasi mata, kepala, dan tangan.",
    locomotion: { type: "step_adjust", startOffset: [0.0, 0, -0.82], endOffset: [0.0, 0, -0.79], speedNorm: 0.35 },
    interaction: { contactType: "visual_inspect", attachSocket: null, objectReaction: "idle", massKg: 0 },
    steps: [
      { id: "lean_in_gaze", label: "1. Mencondongkan tubuh & memfokuskan tatapan ke objek", startPct: 0.0, endPct: 0.30, pose: "inspect_lean", ikMode: "point", fingerCurl: 0.22 },
      { id: "detail_examine", label: "2. Memeriksa detail objek dengan anggukan & gestur tangan", startPct: 0.30, endPct: 1.0, pose: "inspect_lean", ikMode: "point", fingerCurl: 0.28 }
    ]
  }
});

/**
 * Infers the most physically faithful character activity from scene narration, phase, and workerAction.
 */
export function inferActivityFromScene(scene = {}) {
  const phase = String(scene?.phase || "HOOK").toUpperCase();
  const rawExplicit = String(
    scene?.animationPlan?.motionInstructions?.activity ||
      scene?.visual?.motionPlan?.activity ||
      scene?.visual?.activity ||
      ""
  ).trim();
  const explicit = rawExplicit === "walk_to_target" ? "walk_approach" : rawExplicit;
  if (ALLOWED_ACTIVITIES.has(explicit)) return explicit;

  const action = String(scene?.visual?.workerAction || "").toLowerCase();
  if (action === "walk") return "walk_approach";
  if (action === "run") return "run_urgent";
  if (action === "lift_both" || action === "lift_two_hands") return "lift_two_hands";
  if (action === "handoff" || action === "character_handoff") return "character_handoff";
  if (action === "handshake" || action === "character_handshake") return "character_handshake";
  if (action === "converse" || action === "character_conversation") return "character_conversation";
  if (action === "argue" || action === "character_argument") return "character_argument";
  if (action === "cooperate" || action === "character_cooperation") return "character_cooperation";

  const text = `${scene?.narration || ""} ${scene?.plainNarration || ""} ${scene?.componentLabel || ""}`.toLowerCase();

  // 1. Multi-character social interaction cues MUST take priority over solo pickup_drink!
  const hasPartnerCue = /\b(rekan|rekannya|teman|budi|partner|karakter lain|berdua|lawan bicara|kolega|asisten)\b/.test(text);
  if (/\b(jabat tangan|salaman|berjabat|handshake)\b/.test(text)) {
    return "character_handshake";
  }
  if (hasPartnerCue && /\b(serah|menyerah|oper|mengoper|berikan|memberikan|kasih|handoff)/.test(text)) {
    return "character_handoff";
  }
  if (/\b(debat|berdebat|adu argumen|bertengkar|protes keras|bantah)\b/.test(text) && (hasPartnerCue || /\b(saling|berdua)\b/.test(text))) {
    return "character_argument";
  }
  if ((hasPartnerCue || /\b(bersama|berdua|bareng)\b/.test(text)) && /\b(kerja sama|bekerja sama|bantu|membantu|kooperatif|kolaborasi)\b/.test(text)) {
    return "character_cooperation";
  }
  if (hasPartnerCue && /\b(sapa|menyapa|diskusi|berdiskusi|ngobrol|bicara|berbicara|dialog|bertanya|menjelaskan ke)\b/.test(text)) {
    return "character_conversation";
  }

  // 2. Two-hand heavy lifting MUST take priority over single-hand pickup_inspect!
  if (
    (/\b(kedua tangan|dua tangan|both hands|two hands)\b/.test(text) && /\b(angkat|mengangkat|bawa|membawa|pindah|memindahkan|pegang|tahan)\b/.test(text)) ||
    (/\b(kotak berat|beban berat|peti berat|crate|heavy box)\b/.test(text) && /\b(angkat|mengangkat|bawa)\b/.test(text))
  ) {
    return "lift_two_hands";
  }

  if (action === "drink") return "pickup_drink";
  if (action === "pickup" || action === "grab") return "pickup_inspect";
  if (action === "push") return "push_slide";
  if (action === "drop") return "drop_release";
  if (action === "jump") return "jump_leap";
  if (action === "squat") return "squat_hold";
  if (action === "sit") return "sit_observe";

  if (/\b(minum|teguk|gelas|cangkir|kopi|teh|cup_mug)\b/.test(text) && /\b(ambil|mengambil|pegang|memegang|angkat|mengangkat|minum|teguk|coba|seduh)\b/.test(text)) {
    return "pickup_drink";
  }
  if (/\b(ambil|mengambil|pegang|memegang|angkat|mengangkat|genggam|pungut)\b/.test(text)) {
    return "pickup_inspect";
  }
  if (/\b(dorong|mendorong|geser|menggeser|tolak|tendang)\b/.test(text)) {
    return "push_slide";
  }
  if (/\b(jatuh|menjatuhkan|lepas|melepaskan|lempar|melempar|gravitasi)\b/.test(text)) {
    return "drop_release";
  }
  if (/\b(lari|berlari|kabur|kejar|bergegas)\b/.test(text)) {
    return "run_urgent";
  }
  if (/\b(jalan|berjalan|melangkah|mendekat|menuju|datang)\b/.test(text)) {
    return "walk_approach";
  }
  if (/\b(lompat|melompat|loncat|meloncat)\b/.test(text)) {
    return "jump_leap";
  }
  if (/\b(squat|jongkok dalam|berjongkok dalam|latihan jongkok)\b/.test(text)) {
    return "squat_hold";
  }
  if (/\b(duduk|jongkok|berjongkok|rebah)\b/.test(text)) {
    return "sit_observe";
  }
  if (/\b(tuang|menuang|aduk|mengaduk|campur|isi air)\b/.test(text)) {
    return "pour_mix";
  }

  if (action === "panic" || action === "cover_ears" || phase === "TAPI") return "panic_recoil";
  if (action === "celebrate" || phase === "CLIMAX") return "celebrate_victory";
  if (action === "pour" || action === "stir") return "pour_mix";
  if (action === "inspect") return "inspect_observe";
  if (action === "build" || action === "heat") return "operate_build";
  if (action === "point_explain") return "explain_present";
  if (phase === "HOOK") return "inspect_observe";
  if (phase === "JADI") return "operate_build";
  return "explain_present";
}

/**
 * Selects the best target object descriptor from stage3d.objects for physical hand interaction.
 */
export function selectInteractionTarget(scene = {}, activity = "explain_present") {
  const objects = Array.isArray(scene?.visual?.stage3d?.objects) ? scene.visual.stage3d.objects : [];
  const interactiveKinds = new Set([
    "cup_mug",
    "beaker",
    "pot_pan",
    "battery_cell",
    "box",
    "cylinder",
    "sphere",
    "glb_model",
    "lathe",
    "extrude_poly",
    "glass_tank",
    "filter_sump",
    "miner_rig",
    "gear",
    "fan"
  ]);

  let targetIdx = -1;
  if (activity === "pickup_drink") {
    targetIdx = objects.findIndex((o) => o && (o.kind === "cup_mug" || o.kind === "beaker" || /bottle|cup|mug|gelas/i.test(`${o.assetSlug || ""} ${o.modelUrl || ""}`)));
  }
  if (targetIdx < 0) {
    targetIdx = objects.findIndex((o) => o && interactiveKinds.has(o.kind) && !/fish|ikan|arwana|betta|barramundi/i.test(`${o.assetSlug || ""}`));
  }

  const targetObj = targetIdx >= 0 ? objects[targetIdx] : null;
  const tpl = ACTIVITY_TEMPLATES[activity] || ACTIVITY_TEMPLATES.explain_present;
  const targetPos = targetObj
    ? [Number(targetObj.x) || 0, Number(targetObj.y ?? 0.35), Number(targetObj.z) || 0]
    : [0.18, 0.34, -0.18];

  return {
    targetIndex: targetIdx,
    targetKind: targetObj?.kind || (activity === "pickup_drink" ? "cup_mug" : "prop"),
    targetPos,
    contactType: tpl.interaction.contactType,
    attachSocket: tpl.interaction.attachSocket,
    objectReaction: tpl.interaction.objectReaction,
    massKg: tpl.interaction.massKg
  };
}

/**
 * Builds a complete, ordered Motion Intelligence instruction plan for a single scene.
 */
export function planSceneMotionIntelligence(scene = {}, prevPlan = null) {
  const activity = inferActivityFromScene(scene);
  const tpl = ACTIVITY_TEMPLATES[activity] || ACTIVITY_TEMPLATES.explain_present;
  const interaction = selectInteractionTarget(scene, activity);

  const startOffset =
    prevPlan?.motionInstructions?.locomotion?.endOffset &&
    tpl.locomotion.type !== "walk" &&
    tpl.locomotion.type !== "run"
      ? [...prevPlan.motionInstructions.locomotion.endOffset]
      : [...tpl.locomotion.startOffset];

  const endOffset = [...tpl.locomotion.endOffset];
  if (
    (activity === "pickup_drink" || activity === "pickup_inspect" || activity === "lift_two_hands" || activity === "push_slide") &&
    interaction.targetIndex >= 0
  ) {
    const [tx, , tz] = interaction.targetPos;
    if (activity === "lift_two_hands") {
      endOffset[0] = Math.max(-1.1, Math.min(1.1, tx));
      endOffset[2] = Math.max(-0.95, Math.min(0.45, tz - 0.44));
    } else if (activity === "push_slide") {
      endOffset[0] = Math.max(-1.2, Math.min(1.2, tx - 0.46));
      endOffset[2] = Math.max(-0.95, Math.min(0.45, tz - 0.14));
    } else {
      endOffset[0] = Math.max(-1.2, Math.min(1.2, tx - 0.14));
      endOffset[2] = Math.max(-0.95, Math.min(0.45, tz - 0.42));
    }
  }

  const dialogueActingPlan = buildDialogueActingPlan(scene, {
    activity,
    sceneIndex: Math.max(0, Number(scene?.sceneNumber || 1) - 1)
  });

  return {
    activity,
    summary: tpl.summary,
    isMultiCharacter: isMultiCharacterActivity(activity),
    partnerRole: tpl.partnerRole ? { ...tpl.partnerRole } : null,
    locomotion: {
      type: tpl.locomotion.type,
      startOffset: scene?.visual?.motionPlan?.locomotion?.startOffset || startOffset,
      endOffset: scene?.visual?.motionPlan?.locomotion?.endOffset || endOffset,
      speedNorm: scene?.visual?.motionPlan?.locomotion?.speedNorm ?? tpl.locomotion.speedNorm
    },
    steps: tpl.steps.map((s) => ({ ...s })),
    objectInteraction: interaction,
    dialogueActingPlan,
    continuityFromPrev: prevPlan
      ? {
          prevActivity: prevPlan.motionInstructions?.activity || null,
          prevEndOffset: prevPlan.motionInstructions?.locomotion?.endOffset || null,
          blendInSec: 0.35
        }
      : null
  };
}

/**
 * Evaluates which sub-action step & normalized progress [0..1] is active at progressP = sceneElapsed / sceneDuration.
 */
export function evaluateMotionTimeline(motionInstructions, progressP = 0) {
  const p = Math.max(0, Math.min(1, Number(progressP) || 0));
  const steps = Array.isArray(motionInstructions?.steps) && motionInstructions.steps.length
    ? motionInstructions.steps
    : ACTIVITY_TEMPLATES.explain_present.steps;

  let activeStep = steps[steps.length - 1];
  let stepIndex = steps.length - 1;
  for (let i = 0; i < steps.length; i++) {
    if (p >= steps[i].startPct && p <= steps[i].endPct) {
      activeStep = steps[i];
      stepIndex = i;
      break;
    }
  }

  const span = Math.max(0.001, activeStep.endPct - activeStep.startPct);
  const localU = Math.max(0, Math.min(1, (p - activeStep.startPct) / span));
  const smoothU = localU * localU * (3 - 2 * localU);

  return {
    activity: motionInstructions?.activity || "explain_present",
    stepIndex,
    stepId: activeStep.id,
    stepLabel: activeStep.label,
    pose: activeStep.pose,
    ikMode: activeStep.ikMode || "none",
    fingerCurl: activeStep.fingerCurl ?? 0.25,
    localU,
    smoothU,
    overallP: p
  };
}
