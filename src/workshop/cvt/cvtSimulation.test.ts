import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeCvtKinematics,
  CVT_PARTS,
  getDmmReadingForPart,
  getRecommendedStarLugs,
  getTreadReading,
  isNextLugStarValid,
} from './cvtData';
import { useCvtStore } from './useCvtStore';

describe('Toyota Vitz K410/K310 CVT 3D Simulation Logic', () => {
  beforeEach(() => {
    useCvtStore.getState().resetAll();
  });

  it('has complete bilingual EN/AM metadata for all CVT, harness, and alignment parts', () => {
    for (const part of Object.values(CVT_PARTS)) {
      expect(part.nameEn.trim().length).toBeGreaterThan(2);
      expect(part.nameAm.trim().length).toBeGreaterThan(2);
      expect(part.safetyEn.trim().length).toBeGreaterThan(5);
      expect(part.safetyAm.trim().length).toBeGreaterThan(5);
    }
  });

  it('simulates smooth healthy pulley ratio progression and triggers P0868/P2714 on slipping belt fault', () => {
    const low = computeCvtKinematics({
      engineRunning: true,
      gear: 'D',
      throttlePct: 5,
      faultScenario: 'none',
      fluidReplaced: false,
      beltServiced: false,
      wireSpliced: false,
      sensorUnplugged: false,
      elapsedSec: 1,
    });
    const high = computeCvtKinematics({
      engineRunning: true,
      gear: 'D',
      throttlePct: 85,
      faultScenario: 'none',
      fluidReplaced: false,
      beltServiced: false,
      wireSpliced: false,
      sensorUnplugged: false,
      elapsedSec: 1,
    });

    expect(low.pulleyRatio).toBeGreaterThan(high.pulleyRatio);
    expect(low.primarySheaveOffset).toBeLessThan(high.primarySheaveOffset);
    expect(high.activeDtcs).toHaveLength(0);

    const slipping = computeCvtKinematics({
      engineRunning: true,
      gear: 'D',
      throttlePct: 70,
      faultScenario: 'slipping_belt',
      fluidReplaced: false,
      beltServiced: false,
      wireSpliced: false,
      sensorUnplugged: false,
      elapsedSec: 2,
    });
    expect(slipping.beltSlipPct).toBeGreaterThan(15);
    expect(slipping.linePressureMpa).toBeLessThan(low.linePressureMpa * 1.4);
    expect(slipping.activeDtcs).toContain('P0868');
    expect(slipping.activeDtcs).toContain('P2714');
  });

  it('detects 0V / OL on broken NOUT sensor wire and restores 5V after splicing', () => {
    const broken = getDmmReadingForPart({
      partId: 'speed_sensor_nout',
      faultScenario: 'open_circuit_sensor',
      wireSpliced: false,
      detached: false,
    });
    expect(broken.openLoop).toBe(true);
    expect(broken.voltage).toContain('0.00');
    expect(broken.resistance).toContain('OL');

    const fixed = getDmmReadingForPart({
      partId: 'speed_sensor_nout',
      faultScenario: 'open_circuit_sensor',
      wireSpliced: true,
      detached: false,
    });
    expect(fixed.openLoop).toBe(false);
    expect(fixed.voltage).toContain('4.98');
  });

  it('enforces star-pattern 4x100mm lug sequence and flags < 1.6 mm inner tire wear', () => {
    expect(isNextLugStarValid([], 0)).toBe(true);
    expect(isNextLugStarValid([0], 1)).toBe(true); // Opposite pair
    expect(isNextLugStarValid([0], 2)).toBe(false); // Adjacent rejected
    expect(getRecommendedStarLugs([0])).toEqual([1]);

    const worn = getTreadReading({ faultScenario: 'tire_alignment', toeDeg: 0.65 });
    expect(worn.unsafe).toBe(true);
    expect(worn.innerMm).toBeLessThan(1.6);

    const healthy = getTreadReading({ faultScenario: 'none', toeDeg: 0.0 });
    expect(healthy.unsafe).toBe(false);
  });

  it('scores student rubric across all 3 fault scenarios and blocks unsafe lift actions', () => {
    const store = useCvtStore;

    // Fault 1: Slipping belt diagnosis + fluid & belt service
    store.getState().setFaultScenario('slipping_belt');
    store.getState().scanObdDtcs();
    store.getState().replaceCvtFluid();
    store.getState().serviceCvtBelt();
    expect(store.getState().completedChecks).toContain('f1_obd');
    expect(store.getState().completedChecks).toContain('f1_fluid');

    // Fault 2: Open sensor wire probe + scan + splice
    store.getState().setFaultScenario('open_circuit_sensor');
    store.getState().probeConnectorWithDmm('speed_sensor_nout');
    store.getState().scanObdDtcs();
    store.getState().spliceBrokenWire();
    expect(store.getState().completedChecks).toContain('f2_dmm');
    expect(store.getState().completedChecks).toContain('f2_obd');
    expect(store.getState().completedChecks).toContain('f2_splice');

    // Fault 3: Unsafe raise blocked before locking arms
    store.getState().setFaultScenario('tire_alignment');
    store.getState().toggleLiftRaised();
    expect(store.getState().liftRaised).toBe(false);
    expect(store.getState().safetyViolations).toBe(1);

    // Proper lock -> raise -> tread -> star loosen -> remove -> align -> balance -> reinstall -> torque
    store.getState().toggleLiftArmsLocked();
    store.getState().toggleLiftRaised();
    store.getState().measureTreadDepth();
    store.getState().interactWithLug(0);
    store.getState().interactWithLug(1);
    store.getState().interactWithLug(2);
    store.getState().interactWithLug(3);
    store.getState().removeWheel();
    store.getState().setTieRodToeDeg(0.02);
    store.getState().balanceWheel();
    store.getState().reinstallWheel();
    store.getState().setSelectedTool('torque_wrench');
    store.getState().interactWithLug(2);
    store.getState().interactWithLug(3);
    store.getState().interactWithLug(0);
    store.getState().interactWithLug(1);

    expect(store.getState().getScore()).toBe(100);
  });
});
