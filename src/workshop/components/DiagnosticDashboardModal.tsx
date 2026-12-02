import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  Flame,
  Fuel,
  Gauge,
  KeyRound,
  ScanLine,
  ShieldAlert,
  Shuffle,
  Thermometer,
  Trash2,
  X,
} from 'lucide-react';
import { FAULT_SCENARIOS, WORKSHOP_COMPONENTS } from '../trades/automotiveData';
import type {
  CircuitState,
  EngineManagementState,
  FaultScenarioId,
  IgnitionKeyState,
  LiveTelemetry,
  MechanicalState,
  WorkOrderRecord,
} from '../trades/types';

interface DiagnosticDashboardModalProps {
  open: boolean;
  onClose: () => void;
  telemetry: LiveTelemetry;
  circuit: CircuitState;
  mechanical?: MechanicalState;
  ems?: EngineManagementState;
  workOrder?: WorkOrderRecord;
  onLaunchMysteryLevel1?: () => void;
  onCompleteWorkOrderInvoice?: () => { ok: boolean; message: string };
  keyState: IgnitionKeyState;
  onSelectKeyState: (key: IgnitionKeyState) => void;
  accessoryLoadOn: boolean;
  onToggleAccessoryLoad: () => void;
  engineRunning: boolean;
  onToggleEngine: () => void;
  onAccelerate?: () => void;
  onRpmChange: (rpm: number) => void;
  faultScenario: FaultScenarioId;
  onSelectScenario: (scenario: FaultScenarioId) => void;
  onJumpToRepairTask: (taskId: string) => void;
  obdScanned: boolean;
  onRunObdScan: () => void;
  onClearDtcs: () => boolean;
}

const KEY_STATES: IgnitionKeyState[] = ['OFF', 'ACC', 'RUN', 'CRANK'];

export const DiagnosticDashboardModal: React.FC<DiagnosticDashboardModalProps> = ({
  open,
  onClose,
  telemetry,
  circuit,
  mechanical,
  ems,
  workOrder,
  onLaunchMysteryLevel1,
  onCompleteWorkOrderInvoice,
  keyState,
  onSelectKeyState,
  accessoryLoadOn,
  onToggleAccessoryLoad,
  engineRunning,
  onToggleEngine,
  onAccelerate,
  onRpmChange,
  faultScenario,
  onSelectScenario,
  onJumpToRepairTask,
  obdScanned,
  onRunObdScan,
  onClearDtcs,
}) => {
  const { t } = useTranslation();
  const [clearNotice, setClearNotice] = useState<string | null>(null);
  const [invoiceNotice, setInvoiceNotice] = useState<{ ok: boolean; message: string } | null>(null);

  if (!open) return null;

  const hasWarning = (flag: LiveTelemetry['warningLights'][number]) =>
    telemetry.warningLights.includes(flag);

  const rpmPct = Math.min(100, Math.max(0, (telemetry.rpm / 7000) * 100));
  const tempOverheat = telemetry.coolantTemp >= 105;
  const voltageLow = telemetry.batteryVoltage < 12.1 || telemetry.batteryVoltage > 15.0;
  const oilLow = telemetry.oilPressurePsi < 22 && engineRunning;

  const handleClearClick = () => {
    const cleared = onClearDtcs();
    if (cleared) {
      setClearNotice(
        t('workshop.dtc_cleared_ok', {
          defaultValue: 'DTC memory cleared cleanly. All monitored circuits nominal.',
        })
      );
    } else {
      setClearNotice(
        t('workshop.dtc_clear_blocked', {
          defaultValue:
            'Cannot permanently clear DTCs while an active fault remains in the circuit — the fault immediately re-trips!',
        })
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="diag-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700 bg-[#0d131d] text-slate-100 shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <Gauge className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 id="diag-modal-title" className="text-lg font-bold text-white">
                {t('workshop.diag_title', {
                  defaultValue: 'Vehicle Diagnostic Simulator & Instrument Cluster',
                })}
              </h2>
              <p className="text-xs text-slate-400">
                {t('workshop.sim_disclaimer', {
                  defaultValue:
                    'Physics-Based Virtual Training Simulation — No real vehicle ECU or OBD hardware attached.',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close diagnostic simulator"
            className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-5 p-6">
          {/* Scenario Injection + Ignition Key + Load Bar */}
          <div className="space-y-3 rounded-lg border border-slate-800 bg-[#121a26] p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-slate-400">
                  {t('workshop.training_scenario', { defaultValue: 'Training Fault Scenario' })}
                </p>
                <p className="mt-0.5 text-sm font-medium text-white">
                  {FAULT_SCENARIOS[faultScenario].name}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {FAULT_SCENARIOS[faultScenario].description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={faultScenario}
                  onChange={(e) => {
                    setClearNotice(null);
                    onSelectScenario(e.target.value as FaultScenarioId);
                  }}
                  aria-label="Select training fault scenario"
                  className="rounded-lg border border-slate-700 bg-[#0a1018] px-3 py-2 text-sm text-white outline-none focus:border-cyan-400"
                >
                  {Object.values(FAULT_SCENARIOS).map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onToggleEngine}
                  className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                    engineRunning
                      ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                      : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                  }`}
                >
                  {engineRunning ? 'Engine Running (Stop)' : 'Crank / Start Engine'}
                </button>
                {onLaunchMysteryLevel1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setClearNotice(null);
                      setInvoiceNotice(null);
                      onLaunchMysteryLevel1();
                    }}
                    className="flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    <span>Mystery L1 No-Start</span>
                  </button>
                )}
                {onAccelerate && (
                  <button
                    type="button"
                    onClick={onAccelerate}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Flame className="h-3.5 w-3.5" />
                    <span>Accelerate</span>
                  </button>
                )}
              </div>
            </div>

            {/* Key Switch & Accessory Load Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="flex items-center gap-1 text-xs font-semibold text-slate-300">
                  <KeyRound className="h-3.5 w-3.5 text-amber-400" />
                  <span>Ignition Key:</span>
                </span>
                {KEY_STATES.map((ks) => (
                  <button
                    key={ks}
                    type="button"
                    onClick={() => onSelectKeyState(ks)}
                    className={`rounded-md px-2.5 py-1 font-mono text-xs font-bold transition-colors ${
                      keyState === ks
                        ? ks === 'CRANK'
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-cyan-500 text-slate-950'
                        : 'border border-slate-700 bg-[#0b1018] text-slate-300 hover:text-white'
                    }`}
                  >
                    {ks}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onToggleAccessoryLoad}
                className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  accessoryLoadOn
                    ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                    : 'border-slate-700 bg-[#0b1018] text-slate-300 hover:text-white'
                }`}
              >
                Accessory Load (12A): {accessoryLoadOn ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Simulated Dashboard Warning Lights */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { id: 'check_engine', label: 'Check Engine (MIL)', icon: AlertTriangle, active: hasWarning('check_engine') },
              { id: 'battery', label: 'Battery / Charging', icon: BatteryCharging, active: hasWarning('battery') },
              { id: 'oil', label: 'Oil Pressure', icon: Droplets, active: hasWarning('oil') },
              { id: 'coolant_temp', label: 'Coolant Temp', icon: Thermometer, active: hasWarning('coolant_temp') },
              { id: 'brake_abs', label: 'Brake / Pad Wear', icon: Activity, active: hasWarning('brake_abs') },
            ].map(({ id, label, icon: Icon, active }) => (
              <div
                key={id}
                className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border p-3 text-center ${
                  active
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                    : 'border-slate-800 bg-[#101722] text-slate-500'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="text-xs font-medium">{label}</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {active ? 'ACTIVE' : 'OFF'}
                </span>
              </div>
            ))}
          </div>

          {/* Instrument Gauges */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-800 bg-[#101722] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Engine RPM</span>
                <Gauge className="h-4 w-4 text-cyan-400" />
              </div>
              <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
                {Math.round(telemetry.rpm)}
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${
                    telemetry.rpm > 5500 ? 'bg-red-500' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${rpmPct}%` }}
                />
              </div>
              <label className="mt-3 block text-xs text-slate-400">
                Throttle Test ({Math.round(telemetry.rpm)} RPM)
                <input
                  type="range"
                  min={0}
                  max={6500}
                  step={50}
                  value={Math.round(telemetry.rpm)}
                  disabled={!engineRunning}
                  onChange={(e) => onRpmChange(Number(e.target.value))}
                  className="mt-1 w-full accent-cyan-400"
                />
              </label>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#101722] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Coolant Temperature</span>
                <Thermometer className={`h-4 w-4 ${tempOverheat ? 'text-red-400' : 'text-emerald-400'}`} />
              </div>
              <div
                className={`mt-2 font-mono text-3xl font-bold tabular-nums ${
                  tempOverheat ? 'text-red-400' : 'text-emerald-300'
                }`}
              >
                {telemetry.coolantTemp.toFixed(0)} °C
              </div>
              <p className="mt-2 text-xs text-slate-400">
                {tempOverheat ? 'OVERHEATING — Normal range 88–95 °C' : 'Normal operating temperature'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#101722] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Battery / Alternator Bus</span>
                <BatteryCharging className={`h-4 w-4 ${voltageLow ? 'text-amber-400' : 'text-emerald-400'}`} />
              </div>
              <div
                className={`mt-2 font-mono text-3xl font-bold tabular-nums ${
                  voltageLow ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {telemetry.batteryVoltage.toFixed(2)} V
              </div>
              <p className="mt-2 font-mono text-[11px] text-slate-400">
                Alt: {circuit.alternatorOutputV.toFixed(2)}V · I_bat: {circuit.batteryCurrentA.toFixed(1)}A · SoC {circuit.batterySocPct}%
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#101722] p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Oil Pressure &amp; Fuel</span>
                <Fuel className="h-4 w-4 text-cyan-400" />
              </div>
              <div
                className={`mt-2 font-mono text-3xl font-bold tabular-nums ${
                  oilLow ? 'text-red-400' : 'text-white'
                }`}
              >
                {telemetry.oilPressurePsi.toFixed(0)} PSI
              </div>
              <p className="mt-2 font-mono text-xs tabular-nums text-slate-400">
                Fuel: {telemetry.fuelLevel.toFixed(0)}% · Starter: {circuit.starterCurrentA.toFixed(0)}A
              </p>
            </div>
          </div>

          {/* Live System Readiness & Mechanical/Electrical Verification Strip */}
          {mechanical && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {[
                {
                  name: '12V Bus',
                  val: `${circuit.systemBusVoltageV.toFixed(2)} V`,
                  ok: !circuit.hasActiveElectricalFault && circuit.systemBusVoltageV >= 12.1,
                },
                {
                  name: 'Oil & Filter',
                  val: `${mechanical.oilLevelLiters.toFixed(1)}L · ${mechanical.oilPressurePsi} PSI`,
                  ok: !mechanical.oilDrained && mechanical.oilClean && mechanical.oilFilterNew,
                },
                {
                  name: 'Cooling Loop',
                  val: `${mechanical.coolantTempC}°C · ${mechanical.coolingPressureBar} bar`,
                  ok: !mechanical.thermostatFaulty && mechanical.coolantTempC < 102 && mechanical.coolantLevelPct >= 90,
                },
                {
                  name: 'Ignition Gap/Coil',
                  val: `${mechanical.sparkPlugGapMm.toFixed(2)}mm · ${mechanical.ignitionCoilPrimaryOhm.toFixed(2)}Ω`,
                  ok: mechanical.sparkPlugGapMm <= 0.9 && mechanical.ignitionCoilPrimaryOhm <= 1.2,
                },
                {
                  name: 'Front Brakes',
                  val: `${mechanical.brakePadThicknessMm.toFixed(1)} mm`,
                  ok: mechanical.brakePadThicknessMm >= 3.0,
                },
              ].map((sys) => (
                <div
                  key={sys.name}
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    sys.ok
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-red-500/40 bg-red-500/10 text-red-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-[11px]">{sys.name}</span>
                    <span className="font-mono text-[10px] font-bold">
                      {sys.ok ? 'OK' : 'FAULT'}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] tabular-nums">{sys.val}</p>
                </div>
              ))}
            </div>
          )}

          {/* Electude Level 1 Engine Management Live Telemetry Strip */}
          {ems && (
            <div className="rounded-lg border border-cyan-500/30 bg-[#0b1320] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-300">
                  Electude Level 1 Engine Management Live Telemetry
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  ECM: {ems.ecmPowered ? 'ONLINE' : 'OFFLINE'} · 5V Ref: {ems.ecm5vRefV.toFixed(2)}V
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-5">
                <div className="rounded bg-[#090e16] p-2">
                  <span className="block text-[9px] text-slate-400">FUEL RAIL</span>
                  <span className={ems.fuelRailPressureBar < 3.0 ? 'font-bold text-red-400' : 'font-bold text-emerald-300'}>
                    {ems.fuelRailPressureBar.toFixed(2)} bar
                  </span>
                </div>
                <div className="rounded bg-[#090e16] p-2">
                  <span className="block text-[9px] text-slate-400">CKP 60-2</span>
                  <span className={ems.ckpFaulty ? 'font-bold text-red-400' : 'font-bold text-cyan-300'}>
                    {ems.ckpSignalVpp.toFixed(1)} Vpp · {ems.ckpHz} Hz
                  </span>
                </div>
                <div className="rounded bg-[#090e16] p-2">
                  <span className="block text-[9px] text-slate-400">INJECTOR #1</span>
                  <span className={ems.injectorFaulty ? 'font-bold text-red-400' : 'font-bold text-white'}>
                    {ems.injectorPulseMs.toFixed(2)} ms · {ems.injectorCoilOhm > 1000 ? 'OL' : `${ems.injectorCoilOhm}Ω`}
                  </span>
                </div>
                <div className="rounded bg-[#090e16] p-2">
                  <span className="block text-[9px] text-slate-400">TPS / MAF</span>
                  <span className={ems.tpsFaulty ? 'font-bold text-red-400' : 'font-bold text-white'}>
                    {ems.tpsPct}% ({ems.tpsVoltageV.toFixed(2)}V) · {ems.mafGramsPerSec.toFixed(1)}g/s
                  </span>
                </div>
                <div className="rounded bg-[#090e16] p-2">
                  <span className="block text-[9px] text-slate-400">ECT / O2 B1S1</span>
                  <span className={ems.ectFaulty ? 'font-bold text-amber-300' : 'font-bold text-emerald-300'}>
                    {ems.ectTempC}°C ({ems.ectVoltageV.toFixed(2)}V) · {ems.o2VoltageV.toFixed(2)}V
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Work Order & Invoice Sign-Off (Electude Level 1 Service Ticket) */}
          {workOrder && (
            <div className="rounded-lg border border-slate-800 bg-[#101722] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-emerald-400" />
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Work Order {workOrder.orderNumber} · {workOrder.vehicleLabel}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Customer Complaint: {workOrder.customerComplaint}
                    </p>
                  </div>
                </div>
                {onCompleteWorkOrderInvoice && (
                  <button
                    type="button"
                    onClick={() => setInvoiceNotice(onCompleteWorkOrderInvoice())}
                    className={`rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                      workOrder.invoiceCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    {workOrder.invoiceCompleted ? 'Invoice Completed ✓' : 'Verify Fix & Complete Invoice'}
                  </button>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <span className="font-semibold text-slate-400">Replaced / Repaired Parts:</span>
                {workOrder.replacedParts.length === 0 ? (
                  <span className="text-slate-500">None logged yet</span>
                ) : (
                  workOrder.replacedParts.map((pid) => (
                    <span
                      key={pid}
                      className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-200"
                    >
                      {WORKSHOP_COMPONENTS[pid]?.name || pid}
                    </span>
                  ))
                )}
              </div>

              {invoiceNotice && (
                <p
                  className={`mt-2 text-xs font-medium ${
                    invoiceNotice.ok ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {invoiceNotice.message}
                </p>
              )}
            </div>
          )}

          {/* OBD-II Scanner + Freeze Frame + Gated Clear DTCs */}
          <div className="rounded-lg border border-slate-800 bg-[#101722] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ScanLine className="h-5 w-5 text-cyan-400" />
                <h3 className="font-semibold text-white">OBD-II Trouble Codes &amp; Freeze Frame</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setClearNotice(null);
                    onRunObdScan();
                  }}
                  className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                >
                  Scan ECU Now
                </button>
                <button
                  type="button"
                  onClick={handleClearClick}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0b1018] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear DTCs</span>
                </button>
              </div>
            </div>

            {clearNotice && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>{clearNotice}</span>
              </div>
            )}

            {!obdScanned ? (
              <p className="mt-3 text-sm text-slate-400">
                Click &quot;Scan ECU Now&quot; or connect the OBD-II Scanner to Pin 16 inside the cabin (with Main Fuse intact &amp; Battery connected) to read stored codes and freeze frames.
              </p>
            ) : !circuit.mainFuseIntact || circuit.activeFaults.batteryDisconnected ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>
                  NO OBD-II COMMUNICATION — OBD Pin 16 has 0.00V (40A Main Fuse open or Battery disconnected).
                </span>
              </div>
            ) : telemetry.dtcCodes.length === 0 ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>No fault codes stored (0 DTCs). All monitored systems nominal.</span>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {telemetry.dtcCodes.map((dtc) => {
                  const ff = circuit.freezeFrames.find((f) => f.dtcCode === dtc.code);
                  return (
                    <div
                      key={dtc.code}
                      className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <span className="font-mono text-sm font-bold text-amber-300">{dtc.code}</span>
                          <p className="mt-0.5 text-sm text-slate-200">{dtc.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onJumpToRepairTask(dtc.recommendedTaskId);
                            onClose();
                          }}
                          className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                        >
                          Launch Guided Repair
                        </button>
                      </div>

                      {ff && (
                        <div className="mt-2.5 grid grid-cols-3 gap-2 rounded border border-slate-800 bg-[#0b1018] p-2 font-mono text-[11px] text-slate-300 sm:grid-cols-6">
                          <div>
                            <span className="block text-[9px] text-slate-500">KEY</span>
                            {ff.keyState}
                          </div>
                          <div>
                            <span className="block text-[9px] text-slate-500">RPM</span>
                            {ff.rpm}
                          </div>
                          <div>
                            <span className="block text-[9px] text-slate-500">BUS V</span>
                            {ff.systemVoltageV.toFixed(2)}V
                          </div>
                          <div>
                            <span className="block text-[9px] text-slate-500">ALT V</span>
                            {ff.alternatorVoltageV.toFixed(2)}V
                          </div>
                          <div>
                            <span className="block text-[9px] text-slate-500">SOC</span>
                            {ff.batterySocPct}%
                          </div>
                          <div>
                            <span className="block text-[9px] text-slate-500">TEMP</span>
                            {ff.coolantTempC}°C
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
