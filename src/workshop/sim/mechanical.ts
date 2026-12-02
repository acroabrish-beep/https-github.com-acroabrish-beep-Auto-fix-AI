import type {
  CircuitState,
  ComponentId,
  FaultScenarioId,
  MeasurementReading,
  MechanicalState,
  MultimeterMode,
  PracticalStep,
  ToolId,
} from '../trades/types';

export interface MechanicalInput {
  faultScenario: FaultScenarioId;
  engineRunning: boolean;
  rpm: number;
  hoodOpen: boolean;
  liftRaised: boolean;
  oilDraining: boolean;
  oilRefilled: boolean;
  activeTaskId?: string;
  removedComponents: Set<ComponentId>;
  repairedComponents: Set<ComponentId>;
  torquedComponents: Partial<Record<ComponentId, number>>;
}

export const TORQUE_SPEC_NM: Partial<Record<ComponentId, number>> = {
  oil_drain_plug: 35,
  oil_filter: 18,
  spark_plugs: 22,
  ignition_coils: 9,
  valve_cover: 10,
  brake_caliper: 34,
  wheel_fl: 110,
};

/**
 * Deterministic mechanical & fluid physics solver.
 * Connects mechanical procedures (draining oil, replacing filter, torquing fasteners,
 * thermostat/coolant bleed, spark plugs, brake pads, air filter) directly to live
 * measurements, OBD-II warning lights, and dashboard gauges.
 */
export function solveMechanicalState(input: MechanicalInput): MechanicalState {
  const {
    faultScenario,
    engineRunning,
    rpm,
    oilDraining,
    oilRefilled,
    activeTaskId,
    removedComponents,
    repairedComponents,
    torquedComponents,
  } = input;

  // 1. Lubrication Physics
  const oilFilterNew =
    repairedComponents.has('oil_filter') ||
    (faultScenario !== 'low_oil' && activeTaskId !== 'oil-change');
  const drainPlugOpen = removedComponents.has('oil_drain_plug');

  let oilLevelLiters = 4.2;
  let oilClean = true;

  if (oilRefilled) {
    oilLevelLiters = 4.2;
    oilClean = true;
  } else if (oilDraining || drainPlugOpen) {
    oilLevelLiters = 0.2;
    oilClean = false;
  } else if (faultScenario === 'low_oil') {
    oilLevelLiters = 2.8;
    oilClean = false;
  }

  let oilPressurePsi = 0;
  if (engineRunning && rpm > 0) {
    const rpmFactor = Math.max(0, Math.min(1, (rpm - 700) / 3800));
    if (oilLevelLiters < 1.2 || drainPlugOpen) {
      // Dry sump — zero oil gallery pressure
      oilPressurePsi = 0;
    } else if (!oilClean && faultScenario === 'low_oil') {
      // Low degraded oil & clogged filter: starved gallery pressure
      oilPressurePsi = Number((13 + rpmFactor * 8).toFixed(0));
    } else {
      oilPressurePsi = Number((40 + rpmFactor * 22).toFixed(0));
    }
  }

  // 2. Cooling System Physics
  const thermostatReplaced = repairedComponents.has('thermostat_housing');
  const coolantToppedOff = repairedComponents.has('coolant_reservoir');
  const isOverheatScenario = faultScenario === 'overheating_p0117';
  const thermostatFaulty = isOverheatScenario && !thermostatReplaced;

  let coolantLevelPct = 96;
  let coolantTempC = engineRunning ? 90 : 28;
  let thermostatOpenPct = engineRunning ? 78 : 0;
  let coolingPressureBar = engineRunning ? 1.05 : 0.12;

  if (isOverheatScenario) {
    if (!thermostatReplaced) {
      // Stuck closed thermostat -> rapid overheating
      coolantLevelPct = 78;
      coolantTempC = engineRunning ? 114 : 58;
      thermostatOpenPct = 6;
      coolingPressureBar = engineRunning ? 1.58 : 0.35;
    } else if (!coolantToppedOff) {
      // Thermostat replaced, reservoir still needs air bleed & top-off
      coolantLevelPct = 72;
      coolantTempC = engineRunning ? 96 : 36;
      thermostatOpenPct = engineRunning ? 82 : 0;
      coolingPressureBar = engineRunning ? 1.18 : 0.14;
    } else {
      // Root cause fixed & bled
      coolantLevelPct = 100;
      coolantTempC = engineRunning ? 90 : 30;
      thermostatOpenPct = engineRunning ? 84 : 0;
      coolingPressureBar = engineRunning ? 1.05 : 0.12;
    }
  }

  // 3. Ignition & Cylinder Compression Physics
  const plugsReplaced = repairedComponents.has('spark_plugs');
  const coilsReplaced = repairedComponents.has('ignition_coils');
  const isMisfireScenario = faultScenario === 'misfire_p0301';

  const sparkPlugGapMm =
    isMisfireScenario && !plugsReplaced ? 1.32 : 0.80;
  const sparkPlugResistorKohm =
    isMisfireScenario && !plugsReplaced ? 42.5 : 4.8;
  const ignitionCoilPrimaryOhm =
    isMisfireScenario && !plugsReplaced && !coilsReplaced ? 3.90 : 0.85;
  const cyl1Compression =
    isMisfireScenario && !plugsReplaced ? 142 : 176;
  const cylinderCompressionPsi: [number, number, number, number] = [
    cyl1Compression,
    178,
    175,
    177,
  ];

  // 4. Brakes Physics
  const padsReplaced = repairedComponents.has('brake_pads');
  const brakePadThicknessMm =
    faultScenario === 'worn_brakes' && !padsReplaced ? 2.1 : 11.0;
  const brakeRotorThicknessMm = 24.6;

  // 5. Air Intake Physics
  const airFilterReplaced = repairedComponents.has('air_filter');
  const airFilterClogged = activeTaskId === 'air-filter' && !airFilterReplaced;
  const airFilterFlowPct = airFilterClogged ? 42 : 100;

  // 6. Active Mechanical Fault Summary
  const faultMessages: string[] = [];
  if (oilLevelLiters < 1.2 || drainPlugOpen) {
    faultMessages.push('Engine oil drained — refill 5W-30 & torque drain plug (35 Nm)');
  } else if (faultScenario === 'low_oil' && (!oilFilterNew || !oilClean)) {
    faultMessages.push('Low / degraded engine oil & clogged filter (P0524)');
  }
  if (thermostatFaulty) {
    faultMessages.push('Stuck-closed thermostat causing 114°C overheat (P0128)');
  } else if (isOverheatScenario && !coolantToppedOff) {
    faultMessages.push('Coolant reservoir low after thermostat swap — top off & bleed');
  }
  if (isMisfireScenario && !plugsReplaced) {
    faultMessages.push('Cylinder 1 ignition misfire — fouled spark plug / high coil Ω (P0301)');
  }
  if (faultScenario === 'worn_brakes' && !padsReplaced) {
    faultMessages.push('Front brake pads worn to 2.1 mm (< 3.0 mm limit)');
  }
  if (airFilterClogged) {
    faultMessages.push('Restricted intake air filter element (42% airflow)');
  }

  return {
    oilLevelLiters: Number(oilLevelLiters.toFixed(1)),
    oilDrained: oilDraining || drainPlugOpen,
    oilClean,
    oilFilterNew,
    oilPressurePsi,
    coolantLevelPct,
    coolantTempC,
    coolingPressureBar: Number(coolingPressureBar.toFixed(2)),
    thermostatOpenPct,
    thermostatFaulty,
    sparkPlugGapMm,
    ignitionCoilPrimaryOhm,
    sparkPlugResistorKohm,
    cylinderCompressionPsi,
    brakePadThicknessMm,
    brakeRotorThicknessMm,
    airFilterFlowPct,
    torquedComponents: { ...torquedComponents },
    hasActiveMechanicalFault: faultMessages.length > 0,
    activeFaultSummary: faultMessages[0] || 'All mechanical & fluid systems nominal',
  };
}

export interface StepValidationResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Electude-style cause-and-effect prerequisite & tool-mode validator.
 * Returns immediate, physically accurate feedback if a student performs an action
 * out of sequence, uses an unsafe test mode, or encounters a physical obstruction.
 */
export function validateElectudeStepInteraction(params: {
  step: PracticalStep;
  clickedComponentId: ComponentId;
  activeTool: ToolId;
  multimeterMode: MultimeterMode;
  measurement?: MeasurementReading | null;
  circuit: CircuitState;
  mechanical: MechanicalState;
  liftRaised: boolean;
  hoodOpen: boolean;
  removedComponents: Set<ComponentId>;
}): StepValidationResult {
  const {
    step,
    clickedComponentId,
    activeTool,
    multimeterMode,
    measurement,
    circuit,
    liftRaised,
    hoodOpen,
    removedComponents,
  } = params;

  // 1. Universal Battery Safety Order:
  // Disconnecting: Negative (-) BEFORE Positive (+)
  if (
    clickedComponentId === 'battery_pos' &&
    step.targetComponentId === 'battery_neg' &&
    !removedComponents.has('battery_neg')
  ) {
    return {
      allowed: false,
      reason:
        'Safety warning: Always disconnect the Negative (-) terminal FIRST. Touching chassis metal with a wrench on Positive (+) risks a high-current short circuit!',
    };
  }
  // Reconnecting: Positive (+) BEFORE Negative (-)
  if (
    clickedComponentId === 'battery_neg' &&
    step.targetComponentId === 'battery_pos' &&
    removedComponents.has('battery_pos')
  ) {
    return {
      allowed: false,
      reason:
        'Safety warning: Reconnect the Positive (+) terminal FIRST before attaching Negative (-), otherwise tightening Positive (+) with ground connected risks arcing!',
    };
  }

  // 2. Physical obstruction & mechanical sequence checks (cause & effect)
  if (
    clickedComponentId === 'oil_drain_plug' &&
    activeTool === 'wrench' &&
    !removedComponents.has('oil_drain_plug')
  ) {
    if (!removedComponents.has('oil_filler_cap') && step.targetComponentId === 'oil_filler_cap') {
      return {
        allowed: false,
        reason:
          'Vacuum lock: Open the top Oil Filler Cap first to vent the crankcase so old oil drains smoothly without glugging.',
      };
    }
    if (!liftRaised && step.targetComponentId !== 'oil_drain_plug') {
      return {
        allowed: false,
        reason:
          'Vehicle clearance blocked: Raise the car on the Hydraulic Lift first so the drain pan fits safely under the sump.',
      };
    }
  }

  if (
    clickedComponentId === 'spark_plugs' &&
    activeTool === 'wrench' &&
    step.targetComponentId === 'ignition_coils' &&
    !removedComponents.has('ignition_coils')
  ) {
    return {
      allowed: false,
      reason:
        'Physical obstruction: The Ignition Coils sit directly above the spark plug wells. Unbolt and remove the Ignition Coils first.',
    };
  }

  if (
    clickedComponentId === 'brake_pads' &&
    (step.targetComponentId === 'wheel_fl' || step.targetComponentId === 'brake_caliper') &&
    (!removedComponents.has('wheel_fl') || !removedComponents.has('brake_caliper'))
  ) {
    return {
      allowed: false,
      reason:
        'Access blocked: Remove the Front Left Wheel and unbolt the Brake Caliper before sliding out the worn brake pads.',
    };
  }

  if (
    clickedComponentId === 'air_filter' &&
    step.targetComponentId === 'air_filter_box' &&
    !removedComponents.has('air_filter_box')
  ) {
    return {
      allowed: false,
      reason:
        'Housing closed: Use the Workshop Screwdriver on the Air Filter Housing clips first before pulling the filter element.',
    };
  }

  // 3. Correct target & tool — verify physical test conditions (Electrical / OBD-II / Hood)
  if (clickedComponentId === step.targetComponentId && activeTool === step.requiredToolId) {
    if (step.actionType === 'scan') {
      if (!circuit.mainFuseIntact || circuit.activeFaults.batteryDisconnected) {
        return {
          allowed: false,
          reason:
            'NO OBD-II COMMUNICATION: Pin 16 has 0.00V because the 40A Main Fuse is open or Battery (-) is disconnected. Check primary power first.',
        };
      }
    }

    if (step.actionType === 'measure' && activeTool === 'multimeter') {
      if (measurement?.safetyBlocked) {
        return {
          allowed: false,
          reason:
            'LIVE CIRCUIT LOCKOUT: Never measure Resistance (Ω) or Continuity (🔊) on an energized circuit (>0.5V). Switch the DMM to DC Volts (20V⎓) or disconnect Battery (-) first.',
        };
      }

      if (
        (step.targetComponentId === 'main_fuse' ||
          step.targetComponentId === 'battery' ||
          step.targetComponentId === 'alternator') &&
        (multimeterMode === 'resistance' || multimeterMode === 'continuity')
      ) {
        return {
          allowed: false,
          reason:
            'Wrong DMM dial mode: This live circuit voltage check requires DC Volts (20V⎓) — not Ohms/Continuity.',
        };
      }

      if (step.targetComponentId === 'alternator' && !circuit.engineRunning) {
        return {
          allowed: false,
          reason:
            'Alternator is stationary (0 RPM): Start the engine (Key RUN / Start button) first so the belt drives the alternator and you can measure live charging output.',
        };
      }
    }

    if (
      step.targetComponentId === 'oil_filler_cap' &&
      step.actionType === 'install' &&
      !hoodOpen &&
      step.id === 'oil-7'
    ) {
      // Automatically allowed; hood is already open in oil-change, but guard safe
    }

    return { allowed: true };
  }

  return { allowed: true };
}
