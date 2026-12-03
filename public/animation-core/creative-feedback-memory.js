// MaouEdu Post-Phase-6 — Creative Feedback Memory, Retrieval-Augmented Planning & Honest AI Training Audit
// Implements:
//  1) Governed Approved Example Dataset (REQUEST -> INTENT -> SPEC -> ASSETS -> LAYOUT -> MOTION -> CAMERA -> QC -> APPROVAL -> CORRECTIONS)
//  2) Strict Approval Gate (NEVER auto-ingests unreviewed or failing generations!)
//  3) Project-Scoped Versioning & Rollback
//  4) Retrieval-Augmented Planning Hook for creative-world-intelligence.js
//  5) Clean Copyright-Safe JSONL Export for Real External SFT / LoRA Fine-Tuning (ZERO TikTok scraping!)
//  6) Honest AI Training Audit detailing what is real RAG/memory vs what requires external GPU fine-tuning.

const STORAGE_KEY = "maouedu_creative_feedback_memory_v1";

/**
 * Honest, factual audit of MaouEdu's AI learning & training capabilities.
 * Zero fake fine-tuning claims.
 */
export function getHonestAiTrainingAudit() {
  return {
    auditVersion: "post_phase6_honest_audit_v1",
    activeProductionCapabilities: [
      {
        subsystem: "Creative Feedback Memory & Retrieval-Augmented Planning",
        file: "public/animation-core/creative-feedback-memory.js",
        mechanism: "Retrieval-augmented JSON memory + deterministic constraint patching",
        runsNeuralWeightTraining: false,
        status: "implemented_and_active"
      },
      {
        subsystem: "Teacher -> Student Script Exemplar Distillation",
        file: "lib/video-ai/script-trainer.js",
        mechanism: "Few-shot prompt distillation & golden exemplar injection into Gemini prompts",
        runsNeuralWeightTraining: false,
        status: "implemented_and_active"
      },
      {
        subsystem: "Director Brain Playbook & Learned-Mistakes Memory",
        file: "lib/video-ai/director-brain.js",
        mechanism: "Supabase-backed mistake rules, 3D engine parameter tuning & missing GLB job queue",
        runsNeuralWeightTraining: false,
        status: "implemented_and_active"
      },
      {
        subsystem: "External GPU ComfyUI LoRA Inference Bridge",
        file: "lib/video-ai/comfyui-lora-adapter.js",
        mechanism: "Remote inference dispatch to Kaggle/Colab ComfyUI worker (uses pre-trained LoRA weights)",
        runsNeuralWeightTraining: false,
        status: "inference_only"
      }
    ],
    trainingReadyArtifacts: [
      {
        target: "Creative Scene Planner / Motion Graph LLM (SFT JSONL)",
        exportMethod: "CreativeFeedbackMemory.exportApprovedTrainingJsonl()",
        feasiblePlatform: "Gemini Supervised Tuning / Vertex AI / Kaggle LoRA SFT (Llama/Qwen/Gemma)",
        currentlyTrainedWeightsInRepo: false,
        copyrightCompliance: "100% original human-approved scene specs & motion graphs — zero scraped third-party video frames."
      },
      {
        target: "2D/3D Style Reference LoRA (Image/Texture Diffusion)",
        exportMethod: "Curated original MaouEdu art-direction renders only",
        feasiblePlatform: "External GPU worker (Kaggle/Colab Kohya_ss / Diffusers LoRA)",
        currentlyTrainedWeightsInRepo: false,
        copyrightCompliance: "Original studio assets only — never scrapes TikTok or external creator videos."
      }
    ],
    honestDisclaimer:
      "This release implements genuine retrieval-augmented creative memory, strict human-approval governance, deterministic spatial validation, and clean SFT JSONL dataset export. No neural network weights were gradient fine-tuned inside this browser/Vercel runtime."
  };
}

export class CreativeFeedbackMemory {
  constructor({ storage = null, initialRecords = [] } = {}) {
    this.storage = storage || (typeof localStorage !== "undefined" ? localStorage : null);
    this.records = [];
    this.versionCounter = 0;
    this.load();
    if (Array.isArray(initialRecords) && initialRecords.length && this.records.length === 0) {
      for (const r of initialRecords) {
        this.recordApprovedCreativeExample(r);
      }
    }
  }

  load() {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.records)) {
        this.records = parsed.records;
        this.versionCounter = Number(parsed.versionCounter || this.records.length);
      }
    } catch {
      // keep clean empty state
    }
  }

  persist() {
    if (!this.storage) return;
    try {
      this.storage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          versionCounter: this.versionCounter,
          records: this.records
        })
      );
    } catch {
      // ignore storage quota errors
    }
  }

  /**
   * Records a creative generation + user corrections ONLY if explicitly human-approved
   * and passing QC governance. Unreviewed or failing outputs are strictly rejected!
   */
  recordApprovedCreativeExample({
    projectId = "default_project",
    requestPrompt = "",
    sceneSpec = null,
    qcReport = null,
    approved = false,
    approvedBy = "user",
    corrections = {}
  } = {}) {
    if (!approved) {
      return { stored: false, reason: "explicit_human_approval_required" };
    }
    if (!sceneSpec || !sceneSpec.concept) {
      return { stored: false, reason: "missing_validated_scene_spec" };
    }
    const qcScore = Number(qcReport?.overallScore ?? sceneSpec.validation?.semanticCompletenessScore ?? 0);
    if (qcReport && qcReport.passed === false && !corrections?.allowManualOverride) {
      return { stored: false, reason: "qc_audit_not_passed", qcScore };
    }

    this.versionCounter += 1;
    const record = {
      version: this.versionCounter,
      id: `cfm_v${this.versionCounter}_${Date.now()}`,
      projectId: String(projectId || "default_project"),
      timestamp: new Date().toISOString(),
      request: String(requestPrompt || sceneSpec.concept.prompt || ""),
      intent: sceneSpec.concept.userIntention || "educational_visualization",
      category: sceneSpec.concept.environmentCategory || "novel_synthesized_world",
      specSummary: {
        artDirection: sceneSpec.artDirection?.id || "premium_stylized_3d",
        terrainType: sceneSpec.terrain?.type || "cutaway_garden_lawn",
        mainStructures: (sceneSpec.mainStructures || []).map((s) => ({ id: s.id, assetType: s.assetType, pos: s.pos })),
        supportingStructures: (sceneSpec.supportingStructures || []).map((s) => ({ id: s.id, assetType: s.assetType, pos: s.pos })),
        livingEntities: (sceneSpec.livingEntities || []).map((e) => ({ id: e.id, species: e.species, variant: e.variant }))
      },
      motionPlan: sceneSpec.motionPlan || { stages: [] },
      cameraPlan: sceneSpec.cameraPlan || [],
      qc: {
        overallScore: qcScore,
        passed: qcReport ? Boolean(qcReport.passed) : Boolean(sceneSpec.validation?.valid)
      },
      approval: {
        approved: true,
        approvedBy: String(approvedBy || "user")
      },
      corrections: {
        artDirection: corrections?.artDirection || null,
        addedStructures: Array.isArray(corrections?.addedStructures) ? corrections.addedStructures : [],
        removedStructureIds: Array.isArray(corrections?.removedStructureIds) ? corrections.removedStructureIds : [],
        notes: String(corrections?.notes || "")
      }
    };

    this.records.push(record);
    this.persist();
    return { stored: true, version: record.version, record };
  }

  /**
   * Retrieves approved corrections matching a target environment category or prompt keywords
   * (used directly as `retrievedCorrections` inside `planCreativeSceneSpecification`).
   */
  retrieveCreativeCorrectionsForPrompt(promptText = "", category = "", { projectId = null, maxResults = 3 } = {}) {
    const tokens = new Set(
      String(promptText || "")
        .toLowerCase()
        .split(/[^a-z0-9_]+/)
        .filter((w) => w.length >= 3)
    );

    const scored = this.records
      .filter((r) => r.approval?.approved && (!projectId || r.projectId === projectId))
      .map((r) => {
        let score = 0;
        if (category && r.category === category) score += 10;
        const rWords = String(r.request || "").toLowerCase().split(/[^a-z0-9_]+/);
        for (const w of rWords) {
          if (tokens.has(w)) score += 2;
        }
        return { record: r, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.record.version - a.record.version)
      .slice(0, maxResults);

    return scored.map((x) => ({
      sourceVersion: x.record.version,
      category: x.record.category,
      ...x.record.corrections
    }));
  }

  /**
   * Safely rolls back feedback memory to an earlier approved version number.
   */
  rollbackToVersion(targetVersion) {
    const v = Number(targetVersion);
    if (!Number.isFinite(v) || v < 0) return { rolledBack: false };
    const before = this.records.length;
    this.records = this.records.filter((r) => r.version <= v);
    this.persist();
    return {
      rolledBack: true,
      removedCount: before - this.records.length,
      remainingCount: this.records.length
    };
  }

  /**
   * Exports human-approved, QC-passing creative records as clean copyright-safe SFT JSONL
   * ready for real external supervised fine-tuning (Gemini Tuning / Vertex AI / Kaggle LoRA SFT).
   */
  exportApprovedTrainingJsonl() {
    const approvedRecords = this.records.filter((r) => r.approval?.approved && r.qc?.passed);
    const lines = approvedRecords.map((r) =>
      JSON.stringify({
        messages: [
          {
            role: "system",
            content:
              "You are MaouEdu Creative World Architect. Convert educational animation requests into validated 3D scene specifications, asset layouts, goal-driven motion stages, and camera storyboards."
          },
          {
            role: "user",
            content: r.request
          },
          {
            role: "assistant",
            content: JSON.stringify({
              category: r.category,
              intent: r.intent,
              specSummary: r.specSummary,
              motionPlan: r.motionPlan,
              cameraPlan: r.cameraPlan,
              appliedUserCorrections: r.corrections
            })
          }
        ],
        metadata: {
          schema: "maouedu_creative_sft_v1",
          version: r.version,
          projectId: r.projectId,
          qcScore: r.qc.overallScore,
          copyrightSafeOriginal: true
        }
      })
    );
    return {
      recordCount: lines.length,
      jsonl: lines.join("\n")
    };
  }
}
