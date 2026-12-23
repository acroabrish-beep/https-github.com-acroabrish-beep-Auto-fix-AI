import { describe, expect, it } from 'vitest';
import {
  createInitialTourProgress,
  ENGINE_BAY_TOUR,
  getPartsBySystem,
  validateTourPick,
  VITZ_CAMERA_PRESETS,
  VITZ_PARTS,
  VITZ_SYSTEMS,
  type VitzPartId,
} from './vitzCatalog';
import { EXTERNAL_ASSET_AUDIT, loadOptionalVitzAsset } from './vitzModelLoader';

describe('Toyota Vitz XP130 advanced workshop catalog & tour', () => {
  it('registers 35 unique component IDs with complete bilingual EN/AM metadata', () => {
    const entries = Object.values(VITZ_PARTS);
    expect(entries.length).toBe(35);

    const uniqueIds = new Set(entries.map((p) => p.id));
    expect(uniqueIds.size).toBe(entries.length);

    for (const part of entries) {
      expect(part.name.trim().length).toBeGreaterThan(3);
      expect(part.nameAm.trim().length).toBeGreaterThan(1);
      expect(part.location.trim().length).toBeGreaterThan(5);
      expect(part.locationAm.trim().length).toBeGreaterThan(2);
      expect(part.healthyDesc.trim().length).toBeGreaterThan(10);
      expect(part.amharicSummary.trim().length).toBeGreaterThan(5);
      expect(part.operatingPrinciple.trim().length).toBeGreaterThan(10);
      expect(part.operatingPrincipleAm.trim().length).toBeGreaterThan(5);
      expect(part.inspectionAdvice.trim().length).toBeGreaterThan(10);
      expect(part.inspectionAdviceAm.trim().length).toBeGreaterThan(5);
      expect(part.commonFaults.trim().length).toBeGreaterThan(10);
      expect(part.commonFaultsAm.trim().length).toBeGreaterThan(5);
      expect(part.safetyNote.trim().length).toBeGreaterThan(10);
      expect(part.safetyNoteAm.trim().length).toBeGreaterThan(5);
      expect(['simulated', 'educational_reference']).toContain(part.dataSource);
      expect(part.focusPos).toHaveLength(3);
      expect(part.focusTarget).toHaveLength(3);
    }
  });

  it('groups components cleanly across all 5 workshop systems', () => {
    expect(VITZ_SYSTEMS.map((s) => s.id)).toEqual([
      'engine',
      'electrical',
      'cooling',
      'lubrication',
      'chassis',
    ]);
    expect(getPartsBySystem('engine').length).toBe(9);
    expect(getPartsBySystem('electrical').length).toBe(8);
    expect(getPartsBySystem('cooling').length).toBe(7);
    expect(getPartsBySystem('lubrication').length).toBe(6);
    expect(getPartsBySystem('chassis').length).toBe(5);
    expect(getPartsBySystem('all').length).toBe(35);
  });

  it('provides 9 unique camera presets with finite coordinates', () => {
    expect(VITZ_CAMERA_PRESETS.length).toBe(9);
    const ids = new Set(VITZ_CAMERA_PRESETS.map((c) => c.id));
    expect(ids.size).toBe(9);
    for (const preset of VITZ_CAMERA_PRESETS) {
      expect(preset.label.trim().length).toBeGreaterThan(1);
      expect(preset.labelAm.trim().length).toBeGreaterThan(1);
      expect(preset.pos.every(Number.isFinite)).toBe(true);
      expect(preset.target.every(Number.isFinite)).toBe(true);
    }
  });

  it('validates the exact 12-step guided Engine Bay Learning Mode sequence', () => {
    expect(ENGINE_BAY_TOUR.length).toBe(12);
    const expectedOrder: VitzPartId[] = [
      'battery',
      'battery_pos',
      'alternator',
      'starter_motor',
      'fuse_box',
      'air_box',
      'throttle_body',
      'radiator',
      'coolant_reservoir',
      'oil_cap',
      'oil_filter',
      'oil_drain_plug',
    ];
    expect(ENGINE_BAY_TOUR.map((s) => s.targetPartId)).toEqual(expectedOrder);

    for (const step of ENGINE_BAY_TOUR) {
      expect(VITZ_PARTS[step.targetPartId]).toBeDefined();
      for (const acc of step.acceptedPartIds) {
        expect(VITZ_PARTS[acc]).toBeDefined();
      }
      expect(step.instructionEn.length).toBeGreaterThan(10);
      expect(step.instructionAm.length).toBeGreaterThan(5);
      expect(step.feedbackCorrectEn.length).toBeGreaterThan(10);
      expect(step.feedbackCorrectAm.length).toBeGreaterThan(5);
    }

    let progress = createInitialTourProgress();
    // Mistake handling
    const wrong = validateTourPick(progress, 'radiator');
    expect(wrong.isMatch).toBe(false);
    expect(wrong.nextProgress.mistakes).toBe(1);
    expect(wrong.nextProgress.currentStepIndex).toBe(0);
    progress = wrong.nextProgress;

    // Walk all 12 steps using accepted IDs (testing battery_neg alias on step 2 & oil_pan on step 12)
    const picks: VitzPartId[] = [
      'battery',
      'battery_neg',
      'alternator',
      'starter_motor',
      'fuse_box',
      'air_box',
      'throttle_body',
      'radiator',
      'coolant_reservoir',
      'oil_cap',
      'oil_filter',
      'oil_pan',
    ];
    picks.forEach((pick, i) => {
      const res = validateTourPick(progress, pick);
      expect(res.isMatch).toBe(true);
      expect(res.nextProgress.completedStepNumbers.length).toBe(i + 1);
      progress = res.nextProgress;
    });

    expect(progress.completed).toBe(true);
    expect(progress.completedStepNumbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('documents external asset licensing and falls back cleanly without GLB URL', async () => {
    expect(EXTERNAL_ASSET_AUDIT.length).toBeGreaterThanOrEqual(2);
    const active = EXTERNAL_ASSET_AUDIT.find((e) => e.sourceStatus === 'procedural_active');
    expect(active?.licenseStatus).toBe('commercial_safe_internal');

    const excluded = EXTERNAL_ASSET_AUDIT.find((e) => e.sourceStatus === 'excluded');
    expect(excluded?.licenseStatus).toBe('unverified');

    const noUrl = await loadOptionalVitzAsset(null);
    expect(noUrl.source).toBe('procedural_fallback');
    expect(noUrl.model).toBeNull();

    const failed = await loadOptionalVitzAsset('/missing.glb', () => ({
      loadAsync: async () => {
        throw new Error('404 Not Found');
      },
    }));
    expect(failed.source).toBe('procedural_fallback');
    expect(failed.reason).toContain('404');
  });
});
