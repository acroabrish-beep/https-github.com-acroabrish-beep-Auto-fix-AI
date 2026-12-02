import type {
  CircuitNodeId,
  ComponentId,
  EngineManagementState,
  FaultScenarioDef,
  FaultScenarioId,
  LabModuleDescriptor,
  LiveTelemetry,
  MeasurementReading,
  MechanicalState,
  MultimeterMode,
  PracticalTask,
  ToolId,
  VehicleSystemDef,
  WorkshopComponentMeta,
  WorkshopToolDef,
} from './types';
import {
  COMPONENT_TO_DEFAULT_NODES,
  measureCircuitWithMultimeter,
  type CircuitState,
} from '../sim/circuit';

export const VEHICLE_SYSTEMS: VehicleSystemDef[] = [
  {
    id: 'engine',
    name: 'Engine & Valvetrain',
    summary: '4-cylinder DOHC internal combustion assembly, pistons, valves, and crankshaft.',
    componentIds: [
      'engine_block',
      'valve_cover',
      'pistons',
      'crankshaft',
      'valves',
      'air_filter_box',
      'air_filter',
    ],
  },
  {
    id: 'engine_management',
    name: 'Engine Management & Sensors',
    summary:
      'Electude Level 1 ECM, 12-pin Breakout Box, electric fuel pump, fuel injectors, 60-2 CKP, Hall CMP, MAF, electronic TPS, NTC ECT, and Lambda O2.',
    componentIds: [
      'ecm_ecu',
      'fuel_pump',
      'fuel_injectors',
      'ckp_sensor',
      'cmp_sensor',
      'maf_sensor',
      'tps_throttle',
      'ect_sensor',
      'o2_sensor',
    ],
  },
  {
    id: 'lubrication',
    name: 'Lubrication System',
    summary: 'Oil sump, drain plug, spin-on filter, filler cap, and dipstick.',
    componentIds: ['oil_filler_cap', 'oil_dipstick', 'oil_filter', 'oil_drain_plug'],
  },
  {
    id: 'cooling',
    name: 'Cooling System',
    summary: 'Radiator, electric cooling fan, thermostat housing, and coolant reservoir.',
    componentIds: ['radiator', 'coolant_reservoir', 'thermostat_housing'],
  },
  {
    id: 'ignition',
    name: 'Ignition System',
    summary: 'Coil-on-plug ignition modules and spark plugs firing each cylinder.',
    componentIds: ['ignition_coils', 'spark_plugs'],
  },
  {
    id: 'electrical',
    name: 'Battery, Starting & Charging',
    summary:
      '12V AGM battery, positive/negative terminals, ground strap, main fuse, fusible link, ignition switch, starter relay/motor, and belt-driven alternator/regulator.',
    componentIds: [
      'battery',
      'battery_pos',
      'battery_neg',
      'ground_strap',
      'fusible_link',
      'main_fuse',
      'ignition_switch',
      'starter_relay',
      'starter_motor',
      'alternator',
      'voltage_regulator',
    ],
  },
  {
    id: 'brakes',
    name: 'Braking System',
    summary: 'Ventilated disc rotor, hydraulic caliper, and friction brake pads.',
    componentIds: ['wheel_fl', 'brake_caliper', 'brake_pads', 'brake_rotor'],
  },
  {
    id: 'suspension',
    name: 'Suspension & Steering',
    summary: 'MacPherson coil-over strut assembly and lower control arm.',
    componentIds: ['suspension_strut', 'control_arm'],
  },
  {
    id: 'transmission',
    name: 'Drivetrain & Exhaust',
    summary: 'Transaxle gearbox assembly and exhaust manifold/catalytic line.',
    componentIds: ['transmission', 'exhaust'],
  },
  {
    id: 'body',
    name: 'Body & Cabin',
    summary: 'Articulated hood, doors, trunk, instrument cluster, and OBD-II port.',
    componentIds: ['hood', 'door_fl', 'door_fr', 'trunk', 'dashboard', 'obd_port'],
  },
];

export const WORKSHOP_COMPONENTS: Record<ComponentId, WorkshopComponentMeta> = {
  hood: {
    id: 'hood',
    name: 'Engine Hood (Bonnet)',
    system: 'body',
    functionSummary: 'Hinged front access panel protecting the engine compartment.',
    practicalExplanation:
      'Always support the hood securely with its prop rod or gas struts before working in the engine bay. Closing or inspecting latches safely prevents accidental drops.',
    inspectionTips: 'Verify hood hinges, latch striker, and prop rod alignment.',
    removable: false,
    cameraPreset: 'exterior',
  },
  door_fl: {
    id: 'door_fl',
    name: 'Driver Door (Front Left)',
    system: 'body',
    functionSummary: 'Provides entry to the driver station, instrument cluster, and OBD-II port.',
    practicalExplanation:
      'Open the driver door to access the under-dash OBD-II DLC connector, ignition switch, and steering wheel controls.',
    inspectionTips: 'Check door check-strap, hinges, and weatherstripping seal.',
    removable: false,
    cameraPreset: 'interior',
  },
  door_fr: {
    id: 'door_fr',
    name: 'Passenger Door (Front Right)',
    system: 'body',
    functionSummary: 'Provides cabin access to passenger side and glovebox fuse panel.',
    practicalExplanation:
      'Houses window regulator wiring and side impact protection beam.',
    inspectionTips: 'Verify latch operation and smooth hinge travel.',
    removable: false,
    cameraPreset: 'exterior',
  },
  trunk: {
    id: 'trunk',
    name: 'Rear Trunk Lid',
    system: 'body',
    functionSummary: 'Covers rear cargo compartment and spare tire/jack storage.',
    practicalExplanation:
      'In many vehicles the trunk houses the spare wheel, emergency jack, and rear tail-lamp harness.',
    inspectionTips: 'Inspect lift struts and trunk weather seal for moisture.',
    removable: false,
    cameraPreset: 'exterior',
  },
  engine_block: {
    id: 'engine_block',
    name: '4-Cylinder Engine Block',
    system: 'engine',
    functionSummary: 'Cast aluminum alloy cylinder block housing cylinders, coolant jackets, and oil galleries.',
    practicalExplanation:
      'The engine block is the structural foundation of the engine. Use the Engine Hoist tool to raise the engine out of the bay for full 360-degree cutaway study.',
    inspectionTips: 'Inspect freeze plugs, gasket mating surfaces, and oil pan seam for leaks.',
    removable: false,
    cameraPreset: 'engine_bay',
  },
  valve_cover: {
    id: 'valve_cover',
    name: 'DOHC Valve Cover',
    system: 'engine',
    functionSummary: 'Seals the top of the cylinder head, keeping engine oil inside the valvetrain.',
    practicalExplanation:
      'Removing the valve cover exposes the intake/exhaust valves and camshafts. Always torque perimeter bolts in a criss-cross pattern to avoid warping.',
    inspectionTips: 'Check perimeter gasket for oil weeping around spark plug wells.',
    torqueSpec: '10 Nm (criss-cross sequence)',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  pistons: {
    id: 'pistons',
    name: 'Pistons & Connecting Rods (4x)',
    system: 'engine',
    functionSummary: 'Reciprocating cylinders that compress the air-fuel mixture and transfer combustion force.',
    practicalExplanation:
      'Each piston travels between Top Dead Center (TDC) and Bottom Dead Center (BDC) through the four strokes: Intake, Compression, Power, and Exhaust. Compression rings seal combustion pressure while oil control rings scrape cylinder walls.',
    inspectionTips: 'Remove valve cover or enable Cutaway View to observe all 4 pistons synchronized at 180° firing intervals (1-3-4-2).',
    removable: false,
    cameraPreset: 'engine_bay',
  },
  crankshaft: {
    id: 'crankshaft',
    name: 'Forged Crankshaft',
    system: 'engine',
    functionSummary: 'Converts linear piston motion into rotational torque delivered to the transmission.',
    practicalExplanation:
      'Counterweights balance reciprocating piston forces. Main bearings support the crankshaft inside the block, lubricated by pressurized engine oil.',
    inspectionTips: 'Inspect crank pulley alignment and front crank seal for oil seepage.',
    removable: false,
    cameraPreset: 'engine_bay',
  },
  valves: {
    id: 'valves',
    name: 'Intake & Exhaust Valves',
    system: 'engine',
    functionSummary: 'Precision poppet valves that admit fresh air-fuel charge and expel burnt exhaust gases.',
    practicalExplanation:
      'Intake valves open during the Intake stroke as the piston moves down. Both valves stay closed during Compression and Power, and the Exhaust valve opens on the Exhaust stroke.',
    inspectionTips: 'Listen for valve ticking noise and check valve stem clearance specs.',
    removable: false,
    cameraPreset: 'engine_bay',
  },
  ignition_coils: {
    id: 'ignition_coils',
    name: 'Ignition Coils (Coil-on-Plug)',
    system: 'ignition',
    functionSummary: 'Steps up 12V battery voltage to 25,000–40,000V to fire each spark plug.',
    practicalExplanation:
      'Modern engines use individual Coil-on-Plug (COP) units mounted directly above each spark plug. Unbolt the 10mm retaining bolt before pulling straight up.',
    inspectionTips: 'Check rubber boots for carbon tracking or oil contamination.',
    torqueSpec: '9 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
    safetyWarning: 'Turn ignition OFF and disconnect negative battery terminal before removing coils.',
  },
  spark_plugs: {
    id: 'spark_plugs',
    name: 'Spark Plugs (Set of 4)',
    system: 'ignition',
    functionSummary: 'Ignites the compressed air-fuel mixture at the top of the compression stroke.',
    practicalExplanation:
      'A worn or fouled spark plug causes cylinder misfires (DTC P0301), rough idle, and poor fuel economy. Always verify electrode gap and use a torque wrench when installing new plugs in aluminum cylinder heads.',
    inspectionTips: 'Light tan deposits are normal; black soot indicates rich mixture or oil fouling.',
    torqueSpec: '22 Nm (hand-thread first to avoid cross-threading)',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  air_filter_box: {
    id: 'air_filter_box',
    name: 'Air Filter Housing',
    system: 'engine',
    functionSummary: 'Encloses the intake air filter and routes filtered air to the throttle body.',
    practicalExplanation:
      'Unfasten the retaining clips or screws with a screwdriver to lift the upper housing cover and inspect or replace the air filter element.',
    inspectionTips: 'Ensure housing seals tightly after service so unfiltered dust cannot bypass.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  air_filter: {
    id: 'air_filter',
    name: 'Pleated Air Filter Element',
    system: 'engine',
    functionSummary: 'Traps dust, sand, and debris before air enters the combustion chambers.',
    practicalExplanation:
      'A clogged air filter restricts airflow, reduces acceleration, and increases fuel consumption. Replace every 15,000–30,000 km or earlier in dusty conditions.',
    inspectionTips: 'Hold pleats up to workshop light; replace if heavily darkened or oily.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  oil_filler_cap: {
    id: 'oil_filler_cap',
    name: 'Engine Oil Filler Cap (5W-30)',
    system: 'lubrication',
    functionSummary: 'Seals the top oil fill port on the valve cover.',
    practicalExplanation:
      'Remove the filler cap before draining oil to relieve crankcase vacuum for faster draining, and pour fresh SAE 5W-30 synthetic oil here after torquing the drain plug and new filter.',
    inspectionTips: 'Milky foam on the underside of the cap can indicate coolant mixing with oil.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  oil_dipstick: {
    id: 'oil_dipstick',
    name: 'Engine Oil Dipstick',
    system: 'lubrication',
    functionSummary: 'Allows quick manual inspection of crankcase oil level and oil condition.',
    practicalExplanation:
      'Pull the dipstick, wipe clean, reinsert fully, and pull again. Oil should sit between the MIN and MAX marks and appear amber-brown rather than thick black sludge.',
    inspectionTips: 'Check on level ground with engine off for at least 3 minutes.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  oil_filter: {
    id: 'oil_filter',
    name: 'Spin-On Oil Filter',
    system: 'lubrication',
    functionSummary: 'Filters microscopic metal wear particles and carbon soot from circulating engine oil.',
    practicalExplanation:
      'Always replace the oil filter during every oil change. Lightly lubricate the new rubber O-ring gasket with clean oil before threading on and torquing to specification.',
    inspectionTips: 'Confirm the old rubber gasket came off with the old filter—never double-gasket.',
    torqueSpec: '18 Nm (or 3/4 turn past gasket contact)',
    removable: true,
    cameraPreset: 'undercarriage',
  },
  oil_drain_plug: {
    id: 'oil_drain_plug',
    name: 'Oil Sump Drain Plug',
    system: 'lubrication',
    functionSummary: 'Threaded bolt at the lowest point of the oil pan used to drain old engine oil.',
    practicalExplanation:
      'Raise the vehicle safely on the lift, position a drain pan underneath, and loosen the drain plug with a socket wrench. Always fit a new crush washer and tighten with a torque wrench—over-tightening strips aluminum oil pans.',
    inspectionTips: 'Inspect magnetic tip for excessive metallic shavings.',
    torqueSpec: '35 Nm (with new crush washer)',
    removable: true,
    cameraPreset: 'undercarriage',
    safetyWarning: 'Engine oil can be hot. Support the raised car securely before working underneath.',
  },
  battery: {
    id: 'battery',
    name: '12V Automotive Battery',
    system: 'electrical',
    functionSummary: 'Supplies 12.6V DC power to the starter motor, ignition, and vehicle ECUs.',
    practicalExplanation:
      'A healthy rested 12V battery measures 12.5V–12.7V on a digital multimeter. Below 12.0V indicates discharge or failing cells. Always disconnect Negative (-) first and reconnect Positive (+) first.',
    inspectionTips: 'Check case for swelling, terminal corrosion, and load-test voltage.',
    torqueSpec: 'Hold-down bracket: 12 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
    safetyWarning: 'Remove jewelry and disconnect NEGATIVE (-) terminal first to prevent short circuits.',
  },
  battery_neg: {
    id: 'battery_neg',
    name: 'Negative (-) Battery Terminal',
    system: 'electrical',
    functionSummary: 'Connects battery negative post to the vehicle chassis ground.',
    practicalExplanation:
      'Always disconnect the Negative (-) clamp FIRST before touching the positive terminal or electrical components. If your wrench touches metal chassis while loosening (-), no short circuit occurs.',
    inspectionTips: 'Clean white/green sulfation buildup with a wire brush.',
    torqueSpec: '8 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  battery_pos: {
    id: 'battery_pos',
    name: 'Positive (+) Battery Terminal',
    system: 'electrical',
    functionSummary: 'Feeds fused 12V+ power to the starter solenoid, alternator, and fuse box.',
    practicalExplanation:
      'Disconnect ONLY after the negative terminal is safely isolated. Reconnect Positive (+) FIRST when installing a battery.',
    inspectionTips: 'Keep red protective boot seated over the positive clamp.',
    torqueSpec: '8 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
    safetyWarning: 'Never touch positive terminal to chassis ground with a metal spanner.',
  },
  alternator: {
    id: 'alternator',
    name: 'Belt-Driven Alternator',
    system: 'electrical',
    functionSummary: 'Generates 3-phase AC rectified to ~14.2V DC to recharge the battery and power loads while the engine runs.',
    practicalExplanation:
      'When the engine runs, alternator B+ should read 13.8V–14.5V. Compare alternator B+ stud voltage against the battery positive post under load to spot charging cable voltage drop.',
    inspectionTips: 'Check belt tension, B+ stud voltage drop, and AC ripple (<150 mV).',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  main_fuse: {
    id: 'main_fuse',
    name: '40A Main Ignition Fuse',
    system: 'electrical',
    functionSummary: 'Protects the ignition switch, ECU/fuel/coil rail, and OBD-II DLC Pin 16 from short-circuit overcurrent.',
    practicalExplanation:
      'A blown 40A main fuse cuts power downstream (MAIN_FUSE_OUT = 0V), leaving the cabin dead and the OBD-II scanner unpowered. Isolate the battery negative terminal before testing fuse continuity (Ω/🔊).',
    inspectionTips: 'Measure DC voltage on both top test tabs (key ON), or disconnect battery negative and verify <0.5 Ω continuity.',
    removable: true,
    cameraPreset: 'engine_bay',
    safetyWarning: 'Never replace a blown fuse with a higher-ampere fuse or wire jumper.',
  },
  fusible_link: {
    id: 'fusible_link',
    name: '80A Fusible Link (ALT/Starter Feed)',
    system: 'electrical',
    functionSummary: 'Heavy-duty sacrificial link protecting the alternator B+ and main battery feed cable.',
    practicalExplanation:
      'Located between the battery positive junction and the alternator/power distribution block. An open fusible link prevents alternator charge current from reaching the battery.',
    inspectionTips: 'Verify DC voltage on both studs (BAT+ side and ALT output side).',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  ignition_switch: {
    id: 'ignition_switch',
    name: 'Ignition Key Switch (OFF/ACC/RUN/CRANK)',
    system: 'electrical',
    functionSummary: 'Routes 12V main fuse power to ACC accessories, RUN ignition/ECU rail, and momentary CRANK starter relay coil.',
    practicalExplanation:
      'Operates in 4 detents: OFF (parasitic keep-alive only), ACC (accessories), RUN (ignition & ECU energized), and CRANK (engages starter relay and starter solenoid).',
    inspectionTips: 'Verify IG1 (RUN) stays powered during CRANK so ignition coils fire while cranking.',
    removable: false,
    cameraPreset: 'interior',
  },
  starter_relay: {
    id: 'starter_relay',
    name: 'Starter Motor Control Relay',
    system: 'electrical',
    functionSummary: 'Electromagnetic relay using a 0.18A signal from Ignition START to close high-current starter solenoid feed.',
    practicalExplanation:
      'When key turns to CRANK, pin 85/86 coil energizes and closes contacts 30→87 to trigger the starter solenoid. Clicking without cranking points to low battery voltage or faulty starter contacts.',
    inspectionTips: 'Listen for relay click at CRANK and probe Pin 87 (STARTER_RELAY_OUT) for 12V during CRANK.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  starter_motor: {
    id: 'starter_motor',
    name: 'High-Torque Starter Motor & Solenoid',
    system: 'electrical',
    functionSummary: 'Draws 150–240 A DC to spin the engine flywheel above ~220 RPM during starting.',
    practicalExplanation:
      'Starter current draw causes battery terminal voltage to sag normally to ~9.6–10.8V. Excessive drop across corroded battery cables or weak cells causes slow cranking or solenoid chatter.',
    inspectionTips: 'Test voltage at STARTER_B stud during CRANK and perform positive/negative cable voltage drop tests.',
    torqueSpec: 'Starter mounting bolts: 38 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
    safetyWarning: 'Keep hands and loose tools clear of the flywheel/belt area before turning the key to CRANK.',
  },
  voltage_regulator: {
    id: 'voltage_regulator',
    name: 'Solid-State Voltage Regulator',
    system: 'electrical',
    functionSummary: 'Controls alternator rotor field current to hold charging bus voltage within 13.8–14.5V.',
    practicalExplanation:
      'If the regulator fails open, the alternator undercharges (<12.6V, P0562). If shorted full-field, system voltage spikes >15.5V (P0563) risking battery boiling and ECU damage.',
    inspectionTips: 'Monitor DC voltage and AC ripple while revving from idle to 2,500 RPM.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  ground_strap: {
    id: 'ground_strap',
    name: 'Braided Chassis & Engine Ground Strap',
    system: 'electrical',
    functionSummary: 'Completes the high-current return path from engine block and vehicle chassis back to Battery Negative (-).',
    practicalExplanation:
      'Every amp drawn by the starter motor and alternator must return through the ground strap. Even 0.30 Ω corrosion causes >1.5V ground elevation under load, starving the starter and sensors.',
    inspectionTips: 'Perform a loaded voltage-drop test between CHASSIS_GND and BAT_NEG post (must be ≤ 0.20V).',
    torqueSpec: 'Chassis ground bolt: 18 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  radiator: {
    id: 'radiator',
    name: 'Radiator & Cooling Fan',
    system: 'cooling',
    functionSummary: 'Transfers heat from hot engine coolant to outside air via aluminum fins and electric fan.',
    practicalExplanation:
      'Coolant circulates through thin radiator tubes while the electric cooling fan draws airflow at idle. Blocked fins or an inoperative fan cause rapid overheating.',
    inspectionTips: 'Inspect fins for debris, hose clamps for leaks, and verify fan turns on above 95°C.',
    removable: false,
    cameraPreset: 'engine_bay',
    safetyWarning: 'NEVER open radiator cap when engine is hot—pressurized steam causes severe burns.',
  },
  coolant_reservoir: {
    id: 'coolant_reservoir',
    name: 'Coolant Expansion Reservoir',
    system: 'cooling',
    functionSummary: 'Stores overflow ethylene-glycol coolant as temperature rises and falls.',
    practicalExplanation:
      'Check coolant level between COLD MIN and MAX marks on the translucent tank. Low coolant is a primary cause of engine overheating (DTC P0117 / temp warning).',
    inspectionTips: 'Verify 50/50 coolant mix and inspect cap seal.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  thermostat_housing: {
    id: 'thermostat_housing',
    name: 'Thermostat Housing',
    system: 'cooling',
    functionSummary: 'Regulates coolant flow to the radiator until the engine reaches ~88–92°C operating temp.',
    practicalExplanation:
      'A thermostat stuck closed blocks hot coolant from reaching the radiator, causing coolant temperature to spike above 110°C while the lower radiator hose stays cool.',
    inspectionTips: 'Compare upper and lower radiator hose temperatures during warmup.',
    torqueSpec: '15 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  transmission: {
    id: 'transmission',
    name: '5-Speed Transaxle Gearbox',
    system: 'transmission',
    functionSummary: 'Multiplies engine torque through gear ratios and drives the front axle shafts.',
    practicalExplanation:
      'Bolted directly to the rear of the engine block. Contains synchronizers, gearsets, and differential.',
    inspectionTips: 'Check axle seals and transmission fluid level/color.',
    removable: false,
    cameraPreset: 'undercarriage',
  },
  exhaust: {
    id: 'exhaust',
    name: 'Exhaust Manifold & Catalytic Pipe',
    system: 'transmission',
    functionSummary: 'Channels burnt exhaust gases through the catalytic converter and muffler.',
    practicalExplanation:
      'Houses oxygen (O2) sensors that feed air-fuel mixture feedback to the ECU.',
    inspectionTips: 'Check hangers, flange gaskets, and listen for exhaust leaks.',
    removable: false,
    cameraPreset: 'undercarriage',
  },
  wheel_fl: {
    id: 'wheel_fl',
    name: 'Front Left Wheel & Tire',
    system: 'brakes',
    functionSummary: 'Transfers vehicle weight, traction, and braking forces to the road.',
    practicalExplanation:
      'Loosen lug nuts slightly on the ground, raise the car on the lift, then remove lug nuts and wheel to access the brake caliper, pads, rotor, and suspension strut.',
    inspectionTips: 'Inspect tread depth (>1.6 mm minimum) and tire sidewall for bulges.',
    torqueSpec: '110 Nm (star pattern)',
    removable: true,
    cameraPreset: 'wheel_brake',
  },
  brake_caliper: {
    id: 'brake_caliper',
    name: 'Hydraulic Brake Caliper',
    system: 'brakes',
    functionSummary: 'Uses hydraulic brake fluid pressure to clamp brake pads against the spinning rotor.',
    practicalExplanation:
      'Unbolt the two caliper slide pins to pivot or lift the caliper off the rotor. Never let a removed caliper hang by its rubber brake hose—support it securely.',
    inspectionTips: 'Check piston dust boot and lubricate slide pins with silicone brake grease.',
    torqueSpec: '34 Nm (slide bolts)',
    removable: true,
    cameraPreset: 'wheel_brake',
  },
  brake_pads: {
    id: 'brake_pads',
    name: 'Disc Brake Pads',
    system: 'brakes',
    functionSummary: 'High-friction composite pads that convert kinetic energy into heat to stop the wheel.',
    practicalExplanation:
      'Replace brake pads when friction material wears below 3 mm or the wear indicator squeals. Always compress the caliper piston smoothly before installing thicker new pads.',
    inspectionTips: 'Check inner and outer pad thickness evenly; uneven wear indicates stuck slide pins.',
    removable: true,
    cameraPreset: 'wheel_brake',
  },
  brake_rotor: {
    id: 'brake_rotor',
    name: 'Ventilated Brake Disc Rotor',
    system: 'brakes',
    functionSummary: 'Cast-iron disc rotating with the wheel hub that dissipates braking heat.',
    practicalExplanation:
      'Inspect rotor surface for deep scoring, heat spots, or lip wear on the outer edge.',
    inspectionTips: 'Measure rotor thickness with a micrometer against minimum discard spec.',
    removable: false,
    cameraPreset: 'wheel_brake',
  },
  suspension_strut: {
    id: 'suspension_strut',
    name: 'MacPherson Strut & Coil Spring',
    system: 'suspension',
    functionSummary: 'Absorbs road bumps and supports vehicle ride height and steering pivot geometry.',
    practicalExplanation:
      'Combines a hydraulic shock absorber damper inside a helical coil spring. Look for oil weeping on the damper shaft, cracked spring coils, or worn upper strut mounts.',
    inspectionTips: 'Perform bounce check and visually inspect damper shaft for fluid leaks.',
    removable: false,
    cameraPreset: 'wheel_brake',
    safetyWarning: 'Never disassemble a coil spring without a rated spring compressor.',
  },
  control_arm: {
    id: 'control_arm',
    name: 'Lower Control Arm & Ball Joint',
    system: 'suspension',
    functionSummary: 'Links the wheel steering knuckle to the subframe via rubber bushings and a ball joint.',
    practicalExplanation:
      'Maintains wheel camber and caster alignment during suspension travel. Torn rubber bushings or loose ball joints cause clunking noises and uneven tire wear.',
    inspectionTips: 'Check rubber boots for splits and pry gently to verify zero ball-joint play.',
    removable: false,
    cameraPreset: 'undercarriage',
  },
  dashboard: {
    id: 'dashboard',
    name: 'Instrument Cluster & Ignition',
    system: 'interior',
    functionSummary: 'Displays live RPM, speed, coolant temperature, fuel level, and warning indicators.',
    practicalExplanation:
      'Check warning indicators at key-on bulb check and during idle. Check Engine (MIL), Battery, Oil Pressure, and Coolant Temp lamps guide diagnostic priorities.',
    inspectionTips: 'Confirm warning lamps extinguish once engine starts.',
    removable: false,
    cameraPreset: 'interior',
  },
  obd_port: {
    id: 'obd_port',
    name: 'OBD-II 16-Pin Diagnostic Port',
    system: 'interior',
    functionSummary: 'Standardized SAE J1962 connector providing ECU fault codes and live sensor data.',
    practicalExplanation:
      'Located beneath the driver dashboard. Plug in the OBD-II Diagnostic Scanner tool here to read stored Diagnostic Trouble Codes (DTCs) and clear codes after repair.',
    inspectionTips: 'Verify pin 16 (+12V) and pins 4/5 (ground) if scanner fails to power up.',
    removable: false,
    cameraPreset: 'interior',
  },
  ecm_ecu: {
    id: 'ecm_ecu',
    name: 'Engine Control Module (ECM) & Breakout',
    system: 'engine_management',
    functionSummary:
      'Microprocessor ECU controlling fuel injection pulse width, ignition timing, idle throttle, and regulated 5.00V sensor supply.',
    practicalExplanation:
      'Use the 12-Pin Breakout Box inside Schematic view to measure live ECM pin voltages, unplug harness connectors safely, or route pins directly to the Dual-Channel Oscilloscope.',
    inspectionTips:
      'Verify Pin 1 B+ (12.0–14.4V Key RUN), Pin 2 Ground (<0.15V), and Pin 3 Regulated 5.00V Ref before condemning downstream sensors.',
    removable: true,
    cameraPreset: 'engine_bay',
    safetyWarning: 'Turn ignition OFF before unplugging the 32-pin ECM harness connector.',
  },
  fuel_pump: {
    id: 'fuel_pump',
    name: 'Electric Fuel Pump & Supply Module',
    system: 'engine_management',
    functionSummary:
      'In-tank brushless electric turbine pump pressurized to 3.80 bar (55.1 PSI) controlled by the ECM Fuel Pump Relay.',
    practicalExplanation:
      'Primes for ~2 seconds at Key RUN and runs continuously during cranking/idle. An open pump winding or blown relay drops fuel rail pressure to 0.0 bar, causing a crank-no-start (P0230).',
    inspectionTips:
      'Connect the Fuel Pressure Gauge (spec 3.50–4.20 bar) and verify Pin 10 12V drive & 1.8 Ω armature resistance.',
    torqueSpec: 'Lock ring: 35 Nm',
    removable: true,
    cameraPreset: 'undercarriage',
    safetyWarning: 'Relieve fuel rail pressure before opening fuel lines.',
  },
  fuel_injectors: {
    id: 'fuel_injectors',
    name: 'Fuel Rail & Solenoid Injectors (1–4)',
    system: 'engine_management',
    functionSummary:
      'High-impedance saturated solenoid injectors (12.4 Ω) metered by low-side ECM driver pulses (2.6–9.5 ms).',
    practicalExplanation:
      'Each injector receives fused 12V ignition feed while the ECM switches the ground side. Inspecting on the oscilloscope reveals a crisp 12V pull-down followed by a ~48–55V inductive flyback spike.',
    inspectionTips:
      'Measure coil resistance (11.0–15.0 Ω spec, OL = open coil P0202) and verify pulse width on Channel 1/2.',
    torqueSpec: 'Fuel rail bolts: 14 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  ckp_sensor: {
    id: 'ckp_sensor',
    name: 'Crankshaft Position Sensor (CKP 60-2)',
    system: 'engine_management',
    functionSummary:
      'Inductive magnetic pickup reading a 60-2 missing-tooth reluctor ring to report engine RPM and TDC phase.',
    practicalExplanation:
      'Without a CKP sync signal during cranking, the ECM detects 0 RPM and inhibits both injector pulse and spark (crank-no-start, P0335). Healthy coil resistance is ~820 Ω with an AC sine wave + 2-tooth sync gap.',
    inspectionTips:
      'Probe on the Lab Oscilloscope during CRANK for 2.5–12.0 Vpp AC waveform or measure 500–1200 Ω unplugged.',
    torqueSpec: '9 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  cmp_sensor: {
    id: 'cmp_sensor',
    name: 'Camshaft Position Hall Sensor (CMP)',
    system: 'engine_management',
    functionSummary:
      '3-wire Hall-effect sensor outputting a clean 0V / 5.0V digital square wave for sequential injection phase.',
    practicalExplanation:
      'Powered by ECM 5V reference and chassis ground; outputs one cam cycle per two crankshaft revolutions.',
    inspectionTips: 'Verify 5.00V supply and 0–5V crisp digital square pulses on the Oscilloscope.',
    torqueSpec: '9 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  maf_sensor: {
    id: 'maf_sensor',
    name: 'Mass Airflow Sensor (MAF)',
    system: 'engine_management',
    functionSummary:
      'Hot-film airflow meter reporting intake air mass (g/s) so the ECM calculates base fuel injection volume.',
    practicalExplanation:
      'Reads ~3.0 g/s (~1.15V) at warm idle and rises smoothly toward ~35+ g/s under throttle acceleration.',
    inspectionTips: 'Watch MAF voltage sweep smoothly when clicking Accelerate or opening throttle.',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  tps_throttle: {
    id: 'tps_throttle',
    name: 'Electronic Throttle Body & TPS',
    system: 'engine_management',
    functionSummary:
      'Motorized throttle butterfly with dual-potentiometer TPS reporting pedal/throttle opening (0.55V–4.45V).',
    practicalExplanation:
      'A low/shorted TPS signal (<0.20V, DTC P0122) limits throttle authority and triggers Check Engine warning.',
    inspectionTips:
      'Sweep throttle via Accelerate or Dashboard RPM slider while observing Pin 8 (0.55V idle -> 4.45V WOT).',
    torqueSpec: '10 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  ect_sensor: {
    id: 'ect_sensor',
    name: 'Coolant Temperature Sensor (ECT NTC)',
    system: 'engine_management',
    functionSummary:
      'Negative Temperature Coefficient (NTC) thermistor whose resistance drops as coolant warms up.',
    practicalExplanation:
      'Open circuit or unplugged connector lets the ECM 5V pull-up float to ~4.98V, causing the ECU to read -40°C (DTC P0118) and over-fuel the engine.',
    inspectionTips:
      'Check Pin 7 voltage (~1.5–2.2V warm, 4.98V = open P0118) or test 180–3500 Ω de-energized.',
    torqueSpec: '20 Nm',
    removable: true,
    cameraPreset: 'engine_bay',
  },
  o2_sensor: {
    id: 'o2_sensor',
    name: 'Heated Oxygen / Lambda Sensor (B1S1)',
    system: 'engine_management',
    functionSummary:
      'Zirconia exhaust gas sensor switching between 0.10V (lean) and 0.90V (rich) during closed-loop stoich control.',
    practicalExplanation:
      'Once warm at ~14.7:1 AFR, the O2 trace oscillates around 0.45V at ~1 Hz. Rich faults (like -40°C ECT bias) lock O2 high near 0.84V.',
    inspectionTips: 'Inspect switching trace on Oscilloscope Channel 2 at warm idle.',
    torqueSpec: '40 Nm',
    removable: true,
    cameraPreset: 'undercarriage',
  },
};

export const WORKSHOP_TOOLS: WorkshopToolDef[] = [
  {
    id: 'inspect',
    name: 'Inspect / Hand',
    shortName: 'Inspect',
    category: 'inspection',
    description: 'Select parts, open/close hood, doors & trunk, and read technical specs.',
    bestFor: 'Opening panels and inspecting components',
  },
  {
    id: 'wrench',
    name: 'Spanners & Socket Wrench',
    shortName: 'Socket Wrench',
    category: 'hand_tool',
    description: 'Loosen, remove, or install bolts, drain plugs, oil filters, terminals, and wheels.',
    bestFor: 'Bolts, drain plug, oil filter, spark plugs, battery clamps',
  },
  {
    id: 'screwdriver',
    name: 'Workshop Screwdriver',
    shortName: 'Screwdriver',
    category: 'hand_tool',
    description: 'Unfasten intake housing clips, trim retainers, and hose clamps.',
    bestFor: 'Air filter box, covers, clamps',
  },
  {
    id: 'torque_wrench',
    name: 'Calibrated Torque Wrench',
    shortName: 'Torque Wrench',
    category: 'hand_tool',
    description: 'Tighten critical fasteners (drain plug, spark plugs, lug nuts, caliper bolts) to exact Nm spec.',
    bestFor: 'Final calibrated tightening',
  },
  {
    id: 'jack',
    name: 'Hydraulic Lift / Jack',
    shortName: 'Hydraulic Lift',
    category: 'lifting',
    description: 'Safely raise or lower the vehicle on the 2-post workshop lift for undercarriage & wheel service.',
    bestFor: 'Oil drain, brake pads, suspension inspection',
  },
  {
    id: 'obd_scanner',
    name: 'OBD-II Diagnostic Scanner',
    shortName: 'OBD-II Scanner',
    category: 'diagnostic',
    description: 'Connect to the OBD-II port to scan ECU fault codes (DTCs) and live sensor telemetry.',
    bestFor: 'Fault codes & ECU diagnostics',
  },
  {
    id: 'multimeter',
    name: 'Digital Multimeter',
    shortName: 'Multimeter',
    category: 'diagnostic',
    description: 'Measure DC voltage (20V), circuit resistance (Ω), continuity beep, and alternator ripple.',
    bestFor: 'Battery, alternator, coils, sensors & ground tests',
  },
  {
    id: 'thickness_gauge',
    name: 'Brake Caliper & Feeler Gauge',
    shortName: 'Caliper / Feeler',
    category: 'diagnostic',
    description: 'Measure brake pad thickness (mm), rotor wear, spark plug electrode gap, and dipstick fluid level.',
    bestFor: 'Brake pads, rotors, spark plug gaps',
  },
  {
    id: 'compression_gauge',
    name: 'Compression & Pressure Tester',
    shortName: 'Pressure Gauge',
    category: 'diagnostic',
    description: 'Measure cylinder compression (PSI), oil gallery pressure, and cooling system bar pressure.',
    bestFor: 'Engine cylinders, lubrication & cooling pressure',
  },
  {
    id: 'oscilloscope',
    name: 'Dual-Channel Lab Oscilloscope',
    shortName: 'Oscilloscope',
    category: 'diagnostic',
    description:
      'Electude-grade 2-channel digital storage scope for CKP 60-2, CMP Hall, Injector #1 flyback, Ignition, TPS & O2 waveforms.',
    bestFor: 'Real-time sensor & actuator waveforms',
  },
  {
    id: 'fuel_pressure_gauge',
    name: 'Fuel Rail Pressure Gauge',
    shortName: 'Fuel Pressure',
    category: 'diagnostic',
    description: 'Measure EFI fuel rail supply pressure in bar / PSI (nominal 3.80 bar / 55.1 PSI).',
    bestFor: 'Fuel pump & rail pressure no-start checks',
  },
  {
    id: 'engine_hoist',
    name: 'Engine Hoist Crane',
    shortName: 'Engine Hoist',
    category: 'lifting',
    description: 'Lift the 4-cylinder engine out onto the workshop crane for full cutaway inspection.',
    bestFor: 'Full engine inspection & internal study',
  },
];

export const FAULT_SCENARIOS: Record<FaultScenarioId, FaultScenarioDef> = {
  healthy: {
    id: 'healthy',
    name: 'Healthy Baseline Vehicle',
    description: 'Normal operating parameters across engine, cooling, oil pressure, and charging systems.',
    symptoms: ['Smooth idle at 800 RPM', 'Normal coolant temp (90°C)', 'No warning lights illuminated'],
    warningLights: [],
    telemetry: {
      idleRpm: 800,
      coolantTemp: 90,
      batteryVoltage: 12.6,
      alternatorVoltage: 14.2,
      oilPressurePsi: 42,
      fuelLevel: 76,
    },
    dtcCodes: [],
    repairTaskId: 'engine-inspection',
  },
  low_oil: {
    id: 'low_oil',
    name: 'Degraded Oil & Clogged Filter',
    description: 'Oil pressure is below nominal spec and oil change interval has expired.',
    symptoms: ['Low oil pressure warning light', 'Tappet ticking from valvetrain', 'Dark sludge on dipstick'],
    warningLights: ['oil'],
    telemetry: {
      idleRpm: 820,
      coolantTemp: 96,
      batteryVoltage: 12.5,
      alternatorVoltage: 14.1,
      oilPressurePsi: 14,
      fuelLevel: 68,
    },
    dtcCodes: [
      {
        code: 'P0524',
        description: 'Engine Oil Pressure Too Low — inspect oil level, drain & replace oil and filter.',
        severity: 'critical',
        suspectedComponents: ['oil_filter', 'oil_drain_plug', 'oil_dipstick'],
        recommendedTaskId: 'oil-change',
      },
    ],
    repairTaskId: 'oil-change',
  },
  misfire_p0301: {
    id: 'misfire_p0301',
    name: 'Cylinder 1 Ignition Misfire',
    description: 'Fouled spark plug causing incomplete combustion in Cylinder 1.',
    symptoms: ['Rough engine idle', 'Check Engine Light flashing/on', 'Loss of power under load'],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 680,
      coolantTemp: 91,
      batteryVoltage: 12.6,
      alternatorVoltage: 14.1,
      oilPressurePsi: 40,
      fuelLevel: 54,
    },
    dtcCodes: [
      {
        code: 'P0301',
        description: 'Cylinder 1 Misfire Detected — inspect and replace spark plugs & coils.',
        severity: 'warning',
        suspectedComponents: ['spark_plugs', 'ignition_coils'],
        recommendedTaskId: 'spark-plugs',
      },
    ],
    repairTaskId: 'spark-plugs',
  },
  overheating_p0117: {
    id: 'overheating_p0117',
    name: 'Cooling System Overheating',
    description: 'Stuck thermostat and low coolant reservoir causing coolant temperatures above 112°C.',
    symptoms: ['High coolant temperature gauge in red zone', 'Coolant warning lamp', 'Low reservoir level'],
    warningLights: ['coolant_temp', 'check_engine'],
    telemetry: {
      idleRpm: 950,
      coolantTemp: 114,
      batteryVoltage: 12.4,
      alternatorVoltage: 14.0,
      oilPressurePsi: 36,
      fuelLevel: 62,
    },
    dtcCodes: [
      {
        code: 'P0128',
        description: 'Coolant Thermostat / Temperature Above Threshold — check reservoir and thermostat.',
        severity: 'critical',
        suspectedComponents: ['thermostat_housing', 'coolant_reservoir', 'radiator'],
        recommendedTaskId: 'overheating-diag',
      },
    ],
    repairTaskId: 'overheating-diag',
  },
  weak_battery_p0562: {
    id: 'weak_battery_p0562',
    name: 'Weak / Sulfated Battery (High R_int)',
    description: 'High internal resistance (0.048 Ω) and 42% SoC; voltage collapses below 8.5V under starter cranking load.',
    symptoms: ['Battery warning light on', 'Slow sluggish cranking', 'Heavy terminal voltage sag (<8.5V on crank)'],
    warningLights: ['battery', 'check_engine'],
    telemetry: {
      idleRpm: 760,
      coolantTemp: 86,
      batteryVoltage: 12.1,
      alternatorVoltage: 13.9,
      oilPressurePsi: 39,
      fuelLevel: 82,
    },
    dtcCodes: [
      {
        code: 'P0562',
        description: 'System Voltage Low — weak/sulfated battery fails cranking load retention.',
        severity: 'warning',
        suspectedComponents: ['battery', 'battery_neg', 'alternator'],
        recommendedTaskId: 'electrical-faults',
      },
    ],
    repairTaskId: 'battery-service',
  },
  discharged_battery: {
    id: 'discharged_battery',
    name: 'Discharged Battery (15% SoC / 11.45V)',
    description: 'Severely discharged 12V battery (~11.45V OCV); solenoid chatters on CRANK without starting.',
    symptoms: ['Rapid starter relay clicking', 'Engine fails to turn over', 'Dim cabin cluster & P0562'],
    warningLights: ['battery', 'check_engine'],
    telemetry: {
      idleRpm: 0,
      coolantTemp: 28,
      batteryVoltage: 11.45,
      alternatorVoltage: 0,
      oilPressurePsi: 0,
      fuelLevel: 76,
    },
    dtcCodes: [
      {
        code: 'P0562',
        description: 'System Voltage Low — battery severely discharged (15% SoC). Recharge or replace.',
        severity: 'critical',
        suspectedComponents: ['battery'],
        recommendedTaskId: 'battery-service',
      },
    ],
    repairTaskId: 'battery-service',
  },
  high_resistance_terminal: {
    id: 'high_resistance_terminal',
    name: 'High-Resistance Positive Terminal Clamp',
    description: 'Sulfated positive clamp (0.28 Ω contact resistance) causes >1.5V drop between BAT_POS and MAIN_FUSE_IN under load.',
    symptoms: ['Battery post tests 12.6V but system bus sags under load', 'Slow or failed cranking', 'Voltage drop > 0.25V across clamp'],
    warningLights: ['battery', 'check_engine'],
    telemetry: {
      idleRpm: 780,
      coolantTemp: 88,
      batteryVoltage: 12.6,
      alternatorVoltage: 13.8,
      oilPressurePsi: 41,
      fuelLevel: 74,
    },
    dtcCodes: [
      {
        code: 'P0562',
        description: 'System Voltage Low — high-resistance corrosion at Positive (+) battery clamp.',
        severity: 'warning',
        suspectedComponents: ['battery_pos', 'main_fuse'],
        recommendedTaskId: 'starting-circuit-diag',
      },
    ],
    repairTaskId: 'starting-circuit-diag',
  },
  loose_ground: {
    id: 'loose_ground',
    name: 'Loose / Corroded Chassis Ground Strap',
    description: 'High resistance (0.30 Ω) on negative ground strap elevates chassis ground voltage >1.0V above BAT_NEG under load.',
    symptoms: ['Excessive voltage drop (>0.20V) between CHASSIS_GND and BAT_NEG', 'Intermittent starting', 'Dim lights under load'],
    warningLights: ['battery', 'check_engine'],
    telemetry: {
      idleRpm: 770,
      coolantTemp: 87,
      batteryVoltage: 12.6,
      alternatorVoltage: 13.8,
      oilPressurePsi: 40,
      fuelLevel: 72,
    },
    dtcCodes: [
      {
        code: 'P0562',
        description: 'System Voltage Low — loose or oxidized negative chassis ground connection.',
        severity: 'warning',
        suspectedComponents: ['ground_strap', 'battery_neg'],
        recommendedTaskId: 'starting-circuit-diag',
      },
    ],
    repairTaskId: 'starting-circuit-diag',
  },
  open_fuse: {
    id: 'open_fuse',
    name: 'Blown 40A Main Ignition Fuse',
    description: 'Open main fuse cuts 12V supply downstream (MAIN_FUSE_OUT = 0V, OBD Pin 16 = 0V, OL continuity across fuse).',
    symptoms: ['No dash lights when key turned to RUN', 'No crank', 'OBD-II scanner unpowered (0V Pin 16)'],
    warningLights: [],
    telemetry: {
      idleRpm: 0,
      coolantTemp: 28,
      batteryVoltage: 12.6,
      alternatorVoltage: 0,
      oilPressurePsi: 0,
      fuelLevel: 76,
    },
    dtcCodes: [],
    repairTaskId: 'starting-circuit-diag',
  },
  broken_wire: {
    id: 'broken_wire',
    name: 'Broken Starter Control Harness Wire',
    description: 'Open circuit wire between Ignition Switch START and Starter Relay; key CRANK sends 0V to relay coil.',
    symptoms: ['Dash lights ON in RUN, silent when turned to CRANK', '0.00 A starter draw', 'DTC P0615 stored'],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 0,
      coolantTemp: 30,
      batteryVoltage: 12.6,
      alternatorVoltage: 0,
      oilPressurePsi: 0,
      fuelLevel: 76,
    },
    dtcCodes: [
      {
        code: 'P0615',
        description: 'Starter Relay Control Circuit Open — broken wire between ignition switch START and starter relay.',
        severity: 'critical',
        suspectedComponents: ['starter_relay', 'ignition_switch'],
        recommendedTaskId: 'starting-circuit-diag',
      },
    ],
    repairTaskId: 'starting-circuit-diag',
  },
  starter_circuit_fault: {
    id: 'starter_circuit_fault',
    name: 'Starter Relay / Solenoid Coil Fault',
    description: 'Defective starter relay contacts or open starter solenoid; 12V arrives at relay input but 0A reaches starter motor.',
    symptoms: ['No crank on key CRANK', 'Battery resting at 12.6V with zero cranking sag', 'DTC P0615 active'],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 0,
      coolantTemp: 29,
      batteryVoltage: 12.6,
      alternatorVoltage: 0,
      oilPressurePsi: 0,
      fuelLevel: 76,
    },
    dtcCodes: [
      {
        code: 'P0615',
        description: 'Starter Relay / Solenoid Circuit Fault — inspect starter relay & motor solenoid.',
        severity: 'critical',
        suspectedComponents: ['starter_relay', 'starter_motor'],
        recommendedTaskId: 'starting-circuit-diag',
      },
    ],
    repairTaskId: 'starting-circuit-diag',
  },
  alternator_undercharging: {
    id: 'alternator_undercharging',
    name: 'Alternator Undercharging (12.1V Running)',
    description: 'Worn alternator brushes or open field circuit prevents output rising above 12.15V even while engine runs.',
    symptoms: ['Battery warning light stays ON while running', 'Voltage remains ~12.1V instead of 14.2V', 'Battery discharges during operation'],
    warningLights: ['battery', 'check_engine'],
    telemetry: {
      idleRpm: 800,
      coolantTemp: 90,
      batteryVoltage: 12.15,
      alternatorVoltage: 12.15,
      oilPressurePsi: 42,
      fuelLevel: 76,
    },
    dtcCodes: [
      {
        code: 'P0562',
        description: 'System Voltage Low — alternator output <13.0V while engine running.',
        severity: 'warning',
        suspectedComponents: ['alternator', 'voltage_regulator'],
        recommendedTaskId: 'charging-system-diag',
      },
    ],
    repairTaskId: 'charging-system-diag',
  },
  alternator_overcharging: {
    id: 'alternator_overcharging',
    name: 'Alternator Overcharging (16.0V / Regulator Short)',
    description: 'Shorted voltage regulator drives charging bus to ~16.0V DC with >350 mV AC diode ripple.',
    symptoms: ['System voltage >15.5V DC', 'High AC ripple (>350 mV AC)', 'DTC P0563 System Voltage High'],
    warningLights: ['battery', 'check_engine'],
    telemetry: {
      idleRpm: 850,
      coolantTemp: 92,
      batteryVoltage: 16.0,
      alternatorVoltage: 16.05,
      oilPressurePsi: 43,
      fuelLevel: 76,
    },
    dtcCodes: [
      {
        code: 'P0563',
        description: 'System Voltage High — failed alternator voltage regulator overcharging battery.',
        severity: 'critical',
        suspectedComponents: ['voltage_regulator', 'alternator'],
        recommendedTaskId: 'charging-system-diag',
      },
    ],
    repairTaskId: 'charging-system-diag',
  },
  charging_circuit_voltage_drop: {
    id: 'charging_circuit_voltage_drop',
    name: 'Charging Circuit B+ Cable Voltage Drop',
    description: 'Corroded B+ cable (0.22 Ω) between alternator stud and battery drops >1.0V under accessory load.',
    symptoms: ['Alternator stud reads 14.3V+ while battery post stays ~12.7V', 'ΔV(ALT_B+ - BAT_POS) > 0.40V', 'Battery undercharged'],
    warningLights: ['battery', 'check_engine'],
    telemetry: {
      idleRpm: 800,
      coolantTemp: 90,
      batteryVoltage: 12.7,
      alternatorVoltage: 14.4,
      oilPressurePsi: 42,
      fuelLevel: 76,
    },
    dtcCodes: [
      {
        code: 'P0562',
        description: 'System Voltage Low — excessive B+ charging cable voltage drop between alternator and battery.',
        severity: 'warning',
        suspectedComponents: ['alternator', 'fusible_link', 'battery_pos'],
        recommendedTaskId: 'charging-system-diag',
      },
    ],
    repairTaskId: 'charging-system-diag',
  },
  worn_brakes: {
    id: 'worn_brakes',
    name: 'Worn Front Brake Pads',
    description: 'Front left brake pads worn below 2 mm minimum thickness causing brake warning.',
    symptoms: ['Metallic squeal while braking', 'ABS / Brake warning indicator', 'Longer stopping distance'],
    warningLights: ['brake_abs'],
    telemetry: {
      idleRpm: 800,
      coolantTemp: 89,
      batteryVoltage: 12.6,
      alternatorVoltage: 14.2,
      oilPressurePsi: 42,
      fuelLevel: 64,
    },
    dtcCodes: [
      {
        code: 'C0035',
        description: 'Front Left Wheel Brake Wear / Sensor Alert — inspect and replace brake pads.',
        severity: 'warning',
        suspectedComponents: ['brake_pads', 'brake_caliper', 'wheel_fl'],
        recommendedTaskId: 'brake-pads',
      },
    ],
    repairTaskId: 'brake-pads',
  },
  fuel_pump_no_start: {
    id: 'fuel_pump_no_start',
    name: 'Level 1 No-Start: Fuel Pump Circuit Open (P0230)',
    description:
      'Starter cranks strongly at ~260 RPM, CKP signal is healthy, but fuel rail pressure stays 0.00 bar due to an open Fuel Pump winding/relay.',
    symptoms: [
      'Engine cranks cleanly on CRANK but will not fire',
      'Fuel rail pressure gauge reads 0.00 bar (spec 3.80 bar)',
      'DTC P0230 Fuel Pump Primary Circuit stored',
    ],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 800,
      coolantTemp: 82,
      batteryVoltage: 12.6,
      alternatorVoltage: 0,
      oilPressurePsi: 18,
      fuelLevel: 76,
    },
    dtcCodes: [
      {
        code: 'P0230',
        description: 'Fuel Pump Primary Circuit Open — 0.00 bar rail pressure prevents start.',
        severity: 'critical',
        suspectedComponents: ['fuel_pump', 'ecm_ecu'],
        recommendedTaskId: 'ems-no-start-fuel',
      },
    ],
    repairTaskId: 'ems-no-start-fuel',
  },
  ckp_sensor_no_start: {
    id: 'ckp_sensor_no_start',
    name: 'Level 1 No-Start: CKP 60-2 Sensor Open (P0335)',
    description:
      'Fuel rail primes to 3.80 bar, starter cranks normally, but ECM receives 0.0 Vpp from Crankshaft Sensor (P0335) and disables fuel injectors & spark.',
    symptoms: [
      'Normal cranking and normal 3.80 bar fuel pressure, yet no start',
      'Oscilloscope CKP trace flatlines at 0.00 V during CRANK',
      '0.0 ms injector pulse width & OL CKP coil resistance',
    ],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 800,
      coolantTemp: 78,
      batteryVoltage: 12.6,
      alternatorVoltage: 0,
      oilPressurePsi: 18,
      fuelLevel: 74,
    },
    dtcCodes: [
      {
        code: 'P0335',
        description: 'Crankshaft Position Sensor "A" Circuit Malfunction — no RPM sync during cranking.',
        severity: 'critical',
        suspectedComponents: ['ckp_sensor', 'fuel_injectors'],
        recommendedTaskId: 'ems-ckp-scope',
      },
    ],
    repairTaskId: 'ems-ckp-scope',
  },
  injector_open_misfire: {
    id: 'injector_open_misfire',
    name: 'Level 1 Engine Mgmt: Injector Winding Open (P0202)',
    description:
      'Cylinder 2 fuel injector solenoid coil is open (OL Ω instead of 12.4 Ω), eliminating the 48V inductive flyback pulse and causing rough idle.',
    symptoms: [
      'Engine starts and runs roughly with MIL illuminated',
      'Oscilloscope Injector #1/Rail channel shows missing inductive flyback spike',
      'Multimeter Ohms check reads OL (spec 11–15 Ω)',
    ],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 720,
      coolantTemp: 89,
      batteryVoltage: 12.6,
      alternatorVoltage: 14.1,
      oilPressurePsi: 39,
      fuelLevel: 72,
    },
    dtcCodes: [
      {
        code: 'P0202',
        description: 'Cylinder 2 Injector Circuit / Open Solenoid Winding.',
        severity: 'warning',
        suspectedComponents: ['fuel_injectors', 'ecm_ecu'],
        recommendedTaskId: 'ems-injector-diag',
      },
    ],
    repairTaskId: 'ems-injector-diag',
  },
  ect_sensor_open: {
    id: 'ect_sensor_open',
    name: 'Level 1 Sensor Fault: ECT NTC Open (-40°C / P0118)',
    description:
      'Open Coolant Temperature Sensor circuit lets the ECM 5V pull-up float to 4.98V, forcing -40°C cold enrichment and rich O2 readings.',
    symptoms: [
      'Breakout Box Pin 7 reads 4.98V instead of ~1.6V',
      'ECU defaults coolant reading to -40°C and increases injector ms',
      'DTC P0118 Engine Coolant Temp Circuit High Input',
    ],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 940,
      coolantTemp: 88,
      batteryVoltage: 12.6,
      alternatorVoltage: 14.1,
      oilPressurePsi: 42,
      fuelLevel: 70,
    },
    dtcCodes: [
      {
        code: 'P0118',
        description: 'Engine Coolant Temperature Sensor Circuit High (Open NTC Thermistor).',
        severity: 'warning',
        suspectedComponents: ['ect_sensor', 'ecm_ecu'],
        recommendedTaskId: 'ems-sensor-bench',
      },
    ],
    repairTaskId: 'ems-sensor-bench',
  },
  tps_signal_fault: {
    id: 'tps_signal_fault',
    name: 'Level 1 Sensor Fault: TPS Signal Low (P0122)',
    description:
      'Electronic Throttle Position Sensor wiper circuit stuck near 0.12V (below 0.55V idle minimum), triggering reduced throttle power and P0122.',
    symptoms: [
      'Breakout Box Pin 8 reads 0.12V even when accelerating',
      'Oscilloscope TPS channel stays flat at 0.12V',
      'DTC P0122 Throttle Position Sensor Circuit Low',
    ],
    warningLights: ['check_engine'],
    telemetry: {
      idleRpm: 760,
      coolantTemp: 88,
      batteryVoltage: 12.6,
      alternatorVoltage: 14.1,
      oilPressurePsi: 41,
      fuelLevel: 75,
    },
    dtcCodes: [
      {
        code: 'P0122',
        description: 'Throttle/Pedal Position Sensor Circuit Low Input (0.12V).',
        severity: 'warning',
        suspectedComponents: ['tps_throttle', 'ecm_ecu'],
        recommendedTaskId: 'ems-sensor-bench',
      },
    ],
    repairTaskId: 'ems-sensor-bench',
  },
};

export const PRACTICAL_TASKS: PracticalTask[] = [
  {
    id: 'oil-change',
    title: 'Change Engine Oil & Oil Filter',
    category: 'maintenance',
    difficulty: 'Beginner',
    estimatedMinutes: 12,
    featured: true,
    summary:
      'Perform a complete TVET engine oil and filter service in safe sequence: open the hood, check dipstick, raise vehicle on the hydraulic lift, drain old oil, swap the spin-on filter, torque the drain plug, and refill fresh 5W-30 oil.',
    linkedFaultScenario: 'low_oil',
    recommendedCamera: 'exterior',
    steps: [
      {
        id: 'oil-1',
        title: 'Open the Engine Hood',
        instruction: 'Select the Inspect tool and click the Engine Hood to open the engine compartment.',
        hint: 'Use Inspect (Hand) at the bottom dock and click the front hood panel.',
        safetyNote: 'Ensure the vehicle is parked in neutral/park and engine is cool enough to service.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened! You now have clear access to the oil filler cap and dipstick.',
        wrongToolFeedback: 'Use the Inspect / Hand tool to release and open the hood safely.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'oil-2',
        title: 'Remove Oil Filler Cap (Vent Crankcase)',
        instruction: 'Use Inspect / Hand on the Oil Filler Cap to relieve crankcase vacuum before draining.',
        hint: 'Click the Oil Filler Cap on top of the DOHC valve cover.',
        safetyNote: 'Opening the top filler cap allows oil to drain smoothly without glugging.',
        targetComponentId: 'oil_filler_cap',
        requiredToolId: 'inspect',
        actionType: 'remove',
        expectedFeedback: 'Oil filler cap removed and placed safely on the tray.',
        wrongToolFeedback: 'Use Inspect / Hand to twist off the oil filler cap by hand.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'oil-3',
        title: 'Raise Vehicle on Hydraulic Lift',
        instruction: 'Select the Hydraulic Lift tool and click the Engine Block or undercarriage area to raise the car.',
        hint: 'Select "Hydraulic Lift" in the bottom tool dock, then click the car body or engine.',
        safetyNote: 'Always engage mechanical lift safety locks before stepping under a raised vehicle.',
        targetComponentId: 'engine_block',
        requiredToolId: 'jack',
        actionType: 'lift',
        expectedFeedback: '2-post hydraulic lift engaged! Vehicle raised and drain pan positioned beneath the oil sump.',
        wrongToolFeedback: 'Select the Hydraulic Lift tool first to raise the car safely.',
        cameraPreset: 'undercarriage',
      },
      {
        id: 'oil-4',
        title: 'Drain Old Oil (Remove Drain Plug)',
        instruction: 'Use the Socket Wrench on the Oil Sump Drain Plug underneath the engine to drain the used oil.',
        hint: 'Switch to Undercarriage view if needed, select Socket Wrench, and click the brass Drain Plug under the oil pan.',
        safetyNote: 'Keep the drain pan centered to catch all used oil and prevent workshop slip hazards.',
        targetComponentId: 'oil_drain_plug',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Drain plug loosened! Dark used oil drained cleanly into the catch pan.',
        wrongToolFeedback: 'Use the Spanners & Socket Wrench to loosen the drain plug.',
        cameraPreset: 'undercarriage',
      },
      {
        id: 'oil-5',
        title: 'Replace Spin-On Oil Filter',
        instruction: 'Use the Socket Wrench on the Oil Filter to unscrew the clogged filter and spin on a new lubricated filter.',
        hint: 'Click the orange/blue Spin-On Oil Filter mounted on the lower engine block with the Socket Wrench.',
        safetyNote: 'Always confirm the old rubber O-ring is not stuck to the engine block before fitting the new filter.',
        targetComponentId: 'oil_filter',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Old clogged filter removed and fresh filter seated with lightly oiled gasket!',
        wrongToolFeedback: 'Select the Socket Wrench / Filter Wrench to remove and replace the oil filter.',
        cameraPreset: 'undercarriage',
      },
      {
        id: 'oil-6',
        title: 'Torque Drain Plug to 35 Nm',
        instruction: 'Select the Calibrated Torque Wrench and click the Oil Drain Plug to reinstall and torque it to 35 Nm.',
        hint: 'Choose "Torque Wrench" in the bottom dock and click the Oil Drain Plug.',
        safetyNote: 'Never over-tighten an aluminum sump drain plug—calibrated torque prevents stripped threads.',
        targetComponentId: 'oil_drain_plug',
        requiredToolId: 'torque_wrench',
        actionType: 'torque',
        expectedFeedback: 'Click! Drain plug torqued to 35 Nm.',
        wrongToolFeedback: 'Use the Calibrated Torque Wrench (not a regular spanner) for final drain plug torque.',
        cameraPreset: 'undercarriage',
      },
      {
        id: 'oil-7',
        title: 'Lower Lift & Refill Fresh 5W-30 Oil',
        instruction: 'Use the Inspect / Hand tool on the Oil Filler Cap to pour fresh 5W-30 oil and seal the cap.',
        hint: 'Switch back to Inspect / Hand and click the Oil Filler Cap slot on the valve cover.',
        safetyNote: 'Verify oil level on the dipstick and check for leaks after starting the engine.',
        targetComponentId: 'oil_filler_cap',
        requiredToolId: 'inspect',
        actionType: 'install',
        expectedFeedback: 'Fresh 5W-30 oil added, cap sealed, and oil pressure restored to 42 PSI!',
        wrongToolFeedback: 'Select Inspect / Hand to refill and tighten the oil filler cap by hand.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-oil-1',
        question: 'Why should you verify the old rubber gasket came off with the old oil filter?',
        options: [
          'To increase engine compression ratio',
          'Preventing double-gasketing, which causes severe high-pressure oil leaks',
          'To keep coolant out of the radiator',
          'Because the drain plug shares the same gasket',
        ],
        correctIndex: 1,
        explanation:
          'If the old O-ring sticks to the block and a new filter is installed over it, oil pressure will blow out between the two gaskets within seconds.',
      },
      {
        id: 'q-oil-2',
        question: 'Which tool must be used for final tightening of the oil sump drain plug to 35 Nm?',
        options: ['Screwdriver', 'OBD-II Scanner', 'Calibrated Torque Wrench', 'Engine Hoist'],
        correctIndex: 2,
        explanation:
          'A torque wrench ensures the drain plug meets manufacturer spec (35 Nm) without stripping soft aluminum oil pan threads.',
      },
      {
        id: 'q-oil-3',
        question: 'What is the purpose of removing the oil filler cap before opening the drain plug?',
        options: [
          'To vent the crankcase so oil drains smoothly without vacuum glugging',
          'To increase battery voltage',
          'To depressurize the brake caliper',
          'To disconnect the spark plugs',
        ],
        correctIndex: 0,
        explanation:
          'Allowing air in at the top of the crankcase lets oil flow evenly out of the bottom sump.',
      },
    ],
  },
  {
    id: 'engine-inspection',
    title: 'Engine Inspection & 4-Stroke Operation',
    category: 'engine',
    difficulty: 'Beginner',
    estimatedMinutes: 10,
    featured: true,
    summary:
      'Open the engine bay, remove the DOHC valve cover, raise the engine with the Engine Hoist if desired, and inspect pistons, crankshaft, valves, and spark plugs in live 4-stroke motion.',
    linkedFaultScenario: 'healthy',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'eng-1',
        title: 'Open the Engine Hood',
        instruction: 'Use the Inspect / Hand tool on the Hood to expose the engine bay.',
        hint: 'Click the front hood with Inspect selected.',
        safetyNote: 'Keep loose clothing and hair away from pulleys and cooling fans.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened. The 4-cylinder DOHC engine bay is now accessible.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'eng-2',
        title: 'Remove DOHC Valve Cover',
        instruction: 'Use the Socket Wrench on the Valve Cover to unbolt it and expose the internal pistons and valves.',
        hint: 'Select Socket Wrench and click the silver/dark Valve Cover on top of the engine.',
        safetyNote: 'Track bolt positions so every fastener returns to its proper bore.',
        targetComponentId: 'valve_cover',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Valve cover removed! You can now see all 4 pistons, valves, and crankshaft motion.',
        wrongToolFeedback: 'Use the Socket Wrench to unbolt the valve cover perimeter bolts.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'eng-3',
        title: 'Inspect Pistons & 4-Stroke Cycle',
        instruction: 'Use the Inspect tool on the Pistons to examine how they reciprocate through Intake, Compression, Power, and Exhaust.',
        hint: 'Click directly on the moving Pistons inside the cylinder head.',
        safetyNote: 'Never place hands inside moving valvetrain components while cranking.',
        targetComponentId: 'pistons',
        requiredToolId: 'inspect',
        actionType: 'inspect',
        expectedFeedback: 'Pistons inspected! Firing order 1-3-4-2 keeps torque smooth across all four strokes.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'eng-4',
        title: 'Inspect Crankshaft Rotation',
        instruction: 'Click the Crankshaft with the Inspect tool to verify how linear piston thrust becomes rotational torque.',
        hint: 'Select the lower rotating Crankshaft assembly inside the block.',
        safetyNote: 'Verify front harmonic balancer pulley runs true without wobble.',
        targetComponentId: 'crankshaft',
        requiredToolId: 'inspect',
        actionType: 'inspect',
        expectedFeedback: 'Crankshaft inspected! Main bearings convert reciprocating force into smooth rotation.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'eng-5',
        title: 'Hoist Engine for 360° Cutaway Study',
        instruction: 'Select the Engine Hoist tool and click the Engine Block to lift the engine clear of the bay.',
        hint: 'Choose "Engine Hoist" in the bottom dock and click the Engine Block.',
        safetyNote: 'Confirm lifting chains are rated above engine mass and attached to designated lift brackets.',
        targetComponentId: 'engine_block',
        requiredToolId: 'engine_hoist',
        actionType: 'lift',
        expectedFeedback: 'Engine hoisted! Inspect block, pistons, crankshaft, and radiator clearance from all angles.',
        wrongToolFeedback: 'Select the Engine Hoist Crane tool from the bottom dock.',
        cameraPreset: 'engine_stand',
      },
      {
        id: 'eng-6',
        title: 'Reinstall & Torque Valve Cover (10 Nm)',
        instruction: 'Use the Torque Wrench on the Valve Cover slot to seat and torque the valve cover to 10 Nm.',
        hint: 'Select Torque Wrench and click the Valve Cover area.',
        safetyNote: 'Tighten valve cover bolts evenly from center outward to 10 Nm.',
        targetComponentId: 'valve_cover',
        requiredToolId: 'torque_wrench',
        actionType: 'torque',
        expectedFeedback: 'Engine lowered and valve cover torqued to 10 Nm. Engine inspection complete!',
        wrongToolFeedback: 'Use the Torque Wrench to reinstall and torque the valve cover to spec.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-eng-1',
        question: 'Which stroke produces mechanical work that turns the crankshaft?',
        options: ['Intake stroke', 'Compression stroke', 'Power (Combustion) stroke', 'Exhaust stroke'],
        correctIndex: 2,
        explanation:
          'During the Power stroke, spark ignition causes rapid gas expansion that pushes the piston down to turn the crankshaft.',
      },
      {
        id: 'q-eng-2',
        question: 'What component converts reciprocating up-and-down piston motion into rotation?',
        options: ['Alternator', 'Crankshaft', 'Thermostat', 'Brake caliper'],
        correctIndex: 1,
        explanation:
          'Connecting rods link each piston to offset crankpins on the crankshaft, converting linear force into rotational torque.',
      },
    ],
  },
  {
    id: 'spark-plugs',
    title: 'Replace Spark Plugs',
    category: 'ignition',
    difficulty: 'Intermediate',
    estimatedMinutes: 14,
    summary:
      'Resolve a Cylinder 1 misfire (P0301) by isolating the battery, removing ignition coils, extracting worn spark plugs, torquing new plugs to 22 Nm, and reconnecting power.',
    linkedFaultScenario: 'misfire_p0301',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'sp-1',
        title: 'Open Hood',
        instruction: 'Use Inspect / Hand to open the Engine Hood.',
        hint: 'Click the front hood.',
        safetyNote: 'Make sure the ignition key is OFF before touching ignition coils.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sp-2',
        title: 'Disconnect Negative Battery Terminal',
        instruction: 'Select Socket Wrench and disconnect the Negative (-) Battery Terminal for electrical safety.',
        hint: 'Click the black Negative (-) terminal on the 12V battery.',
        safetyNote: 'Disconnecting the negative terminal prevents accidental coil discharge or short circuits.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Negative battery cable safely isolated!',
        wrongToolFeedback: 'Use Socket Wrench / Spanner to loosen the negative terminal clamp.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sp-3',
        title: 'Remove Ignition Coils',
        instruction: 'Use the Socket Wrench on the Ignition Coils to unbolt and lift the coil packs.',
        hint: 'Click the Ignition Coils row atop the cylinder head.',
        safetyNote: 'Pull straight upward so rubber insulator boots do not tear.',
        targetComponentId: 'ignition_coils',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Ignition coils removed, exposing the 4 spark plug wells.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sp-4',
        title: 'Remove Fouled Spark Plugs',
        instruction: 'Use the Socket Wrench on the Spark Plugs to extract the fouled plugs.',
        hint: 'Click the Spark Plugs inside the cylinder head.',
        safetyNote: 'Blow away loose debris before extracting plugs so dirt never falls into cylinders.',
        targetComponentId: 'spark_plugs',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Fouled spark plugs removed! Cylinder 1 shows heavy carbon fouling.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sp-5',
        title: 'Install & Torque New Spark Plugs (22 Nm)',
        instruction: 'Select the Calibrated Torque Wrench and click Spark Plugs to seat and torque new gapped plugs to 22 Nm.',
        hint: 'Select Torque Wrench and click the Spark Plugs slot.',
        safetyNote: 'Never over-torque spark plugs in aluminum heads.',
        targetComponentId: 'spark_plugs',
        requiredToolId: 'torque_wrench',
        actionType: 'torque',
        expectedFeedback: 'New spark plugs seated and torqued to 22 Nm!',
        wrongToolFeedback: 'Use the Torque Wrench to install spark plugs to 22 Nm.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sp-6',
        title: 'Reinstall Coils & Reconnect Battery',
        instruction: 'Use the Socket Wrench on the Negative Battery Terminal to reconnect ground after coils seat automatically.',
        hint: 'Click the Negative (-) battery terminal with the Socket Wrench to finish reassembly.',
        safetyNote: 'Scan OBD-II to confirm DTC P0301 clears after repair.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Coils seated and battery negative reconnected. Misfire P0301 cleared!',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-sp-1',
        question: 'What OBD-II fault code specifically identifies a misfire in Cylinder 1?',
        options: ['P0562', 'P0301', 'P0128', 'C0035'],
        correctIndex: 1,
        explanation: 'P0301 indicates Cylinder 1 Misfire Detected (P0302 = Cylinder 2, etc.).',
      },
    ],
  },
  {
    id: 'brake-pads',
    title: 'Replace Front Brake Pads',
    category: 'brakes_suspension',
    difficulty: 'Intermediate',
    estimatedMinutes: 15,
    summary:
      'Raise the vehicle safely, remove the front left wheel, unbolt the hydraulic brake caliper, replace worn brake pads, and torque caliper & wheel fasteners to spec.',
    linkedFaultScenario: 'worn_brakes',
    recommendedCamera: 'wheel_brake',
    steps: [
      {
        id: 'brk-1',
        title: 'Raise Vehicle on Hydraulic Lift',
        instruction: 'Select the Hydraulic Lift tool and click the vehicle/wheel to raise the car safely.',
        hint: 'Use Hydraulic Lift on the car.',
        safetyNote: 'Ensure rear wheels are chocked and lift arms contact pinch-weld lift points.',
        targetComponentId: 'wheel_fl',
        requiredToolId: 'jack',
        actionType: 'lift',
        expectedFeedback: 'Vehicle raised safely on hydraulic lift.',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'brk-2',
        title: 'Remove Front Left Wheel',
        instruction: 'Use the Socket Wrench on the Front Left Wheel to remove the lug nuts and pull the wheel.',
        hint: 'Select Socket Wrench and click the Front Left Tire/Wheel.',
        safetyNote: 'Place removed wheel flat under vehicle sill as an extra safety backup.',
        targetComponentId: 'wheel_fl',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Wheel removed! Brake rotor, caliper, and suspension strut are exposed.',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'brk-3',
        title: 'Unbolt Hydraulic Brake Caliper',
        instruction: 'Use the Socket Wrench on the red Brake Caliper to unbolt the slide pins.',
        hint: 'Click the Brake Caliper straddling the brake disc rotor.',
        safetyNote: 'Support the caliper—never let it dangle by the flexible brake hose.',
        targetComponentId: 'brake_caliper',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Caliper unbolted and supported safely aside.',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'brk-4',
        title: 'Replace Worn Brake Pads',
        instruction: 'Use Inspect / Hand on the Brake Pads to swap the worn pads for fresh friction pads.',
        hint: 'Select Inspect / Hand and click the Brake Pads inside the caliper bracket.',
        safetyNote: 'Verify brake fluid reservoir does not overflow when compressing the caliper piston.',
        targetComponentId: 'brake_pads',
        requiredToolId: 'inspect',
        actionType: 'remove',
        expectedFeedback: 'Worn 2mm pads replaced with fresh 11mm ceramic brake pads!',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'brk-5',
        title: 'Torque Caliper Slide Bolts (34 Nm)',
        instruction: 'Use the Torque Wrench on the Brake Caliper to refit and torque slide bolts to 34 Nm.',
        hint: 'Select Torque Wrench and click the Brake Caliper.',
        safetyNote: 'Pump the brake pedal several times before driving to seat pads against the rotor.',
        targetComponentId: 'brake_caliper',
        requiredToolId: 'torque_wrench',
        actionType: 'torque',
        expectedFeedback: 'Brake caliper seated and torqued to 34 Nm.',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'brk-6',
        title: 'Reinstall Wheel & Torque Lug Nuts (110 Nm)',
        instruction: 'Use the Torque Wrench on the Front Left Wheel to mount and torque lug nuts in a star pattern.',
        hint: 'Select Torque Wrench and click the Front Left Wheel hub.',
        safetyNote: 'Always torque wheel lug nuts in a criss-cross star pattern to prevent rotor warp.',
        targetComponentId: 'wheel_fl',
        requiredToolId: 'torque_wrench',
        actionType: 'torque',
        expectedFeedback: 'Wheel reinstalled and lug nuts torqued to 110 Nm. Brake warning cleared!',
        cameraPreset: 'wheel_brake',
      },
    ],
    quiz: [
      {
        id: 'q-brk-1',
        question: 'Why must a removed brake caliper never hang by its flexible rubber hose?',
        options: [
          'It drains the radiator',
          'It can internally damage or tear the hydraulic brake hose, causing brake failure',
          'It resets the OBD-II port',
          'It discharges the battery',
        ],
        correctIndex: 1,
        explanation:
          'Weight on the brake hose can crack the inner lining and cause leaks or restriction under braking pressure.',
      },
    ],
  },
  {
    id: 'battery-service',
    title: 'Remove & Install Car Battery',
    category: 'electrical',
    difficulty: 'Beginner',
    estimatedMinutes: 10,
    summary:
      'Practice the golden TVET battery safety sequence: disconnect Negative (-) first, Positive (+) second, replace battery, then reconnect Positive (+) first and Negative (-) last.',
    linkedFaultScenario: 'weak_battery_p0562',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'bat-1',
        title: 'Open the Engine Hood',
        instruction: 'Use Inspect / Hand to open the Engine Hood.',
        hint: 'Click the front hood.',
        safetyNote: 'Remove metal watches and rings before working near a 12V battery.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened. Locate the 12V battery on the driver side of the bay.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'bat-2',
        title: 'Disconnect Negative (-) Terminal FIRST',
        instruction: 'Use Socket Wrench on the black Negative (-) Terminal FIRST to isolate chassis ground.',
        hint: 'Click the black Negative (-) post on the battery.',
        safetyNote: 'Disconnecting Negative first eliminates arc risk if your wrench touches chassis metal.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Correct safety order! Negative (-) ground clamp disconnected.',
        wrongToolFeedback: 'Use the Socket Wrench / Spanner on the black Negative (-) terminal.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'bat-3',
        title: 'Disconnect Positive (+) Terminal SECOND',
        instruction: 'Now use Socket Wrench on the red Positive (+) Terminal.',
        hint: 'Click the red Positive (+) post on the battery.',
        safetyNote: 'Verify negative clamp is tucked away so it cannot spring back onto the post.',
        targetComponentId: 'battery_pos',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Positive (+) terminal disconnected safely.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'bat-4',
        title: 'Swap Weak Battery for Fresh 12.6V Unit',
        instruction: 'Use Inspect / Hand on the Battery body to lift out the weak battery and seat a new 12.6V AGM unit.',
        hint: 'Select Inspect / Hand and click the main 12V Battery body.',
        safetyNote: 'Keep batteries upright and tighten the hold-down bracket securely.',
        targetComponentId: 'battery',
        requiredToolId: 'inspect',
        actionType: 'remove',
        expectedFeedback: 'Fresh 12.6V battery installed in tray!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'bat-5',
        title: 'Reconnect Positive (+) Terminal FIRST',
        instruction: 'Use Socket Wrench on the red Positive (+) Terminal FIRST.',
        hint: 'Click the Positive (+) terminal with Socket Wrench.',
        safetyNote: 'Reverse order on reassembly: Positive (+) goes on before Negative (-).',
        targetComponentId: 'battery_pos',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Positive (+) terminal secured first.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'bat-6',
        title: 'Reconnect Negative (-) & Verify 12.6V',
        instruction: 'Use Socket Wrench on the Negative (-) Terminal, then verify voltage.',
        hint: 'Click the Negative (-) terminal with Socket Wrench.',
        safetyNote: 'Confirm clamps cannot twist by hand.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Battery replacement complete! Resting voltage restored to 12.6V.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-bat-1',
        question: 'Which battery terminal must ALWAYS be disconnected first and reconnected last?',
        options: ['Positive (+) terminal', 'Negative (-) ground terminal', 'Alternator B+ lead', 'Starter solenoid'],
        correctIndex: 1,
        explanation:
          'Disconnecting Negative (-) first isolates the vehicle chassis ground so a tool touching metal near Positive (+) cannot cause a dead short.',
      },
    ],
  },
  {
    id: 'overheating-diag',
    title: 'Diagnose Engine Overheating',
    category: 'diagnostics',
    difficulty: 'Intermediate',
    estimatedMinutes: 12,
    summary:
      'Use the OBD-II scanner, inspect the coolant expansion tank and radiator cooling fan, replace a stuck thermostat, and restore safe 90°C operating temperature.',
    linkedFaultScenario: 'overheating_p0117',
    recommendedCamera: 'interior',
    steps: [
      {
        id: 'ovh-1',
        title: 'Scan ECU via OBD-II Port',
        instruction: 'Select the OBD-II Scanner tool and click the OBD-II Port inside the cabin (or Dashboard).',
        hint: 'Switch to Interior view or X-Ray mode, select OBD-II Scanner, and click the OBD-II Port.',
        safetyNote: 'Never open a pressurized hot cooling system before checking temperature safely.',
        targetComponentId: 'obd_port',
        requiredToolId: 'obd_scanner',
        actionType: 'scan',
        expectedFeedback: 'OBD-II read DTC P0128 / Coolant Temp 114°C!',
        wrongToolFeedback: 'Select the OBD-II Diagnostic Scanner tool first.',
        cameraPreset: 'interior',
      },
      {
        id: 'ovh-2',
        title: 'Open Hood to Inspect Cooling System',
        instruction: 'Use Inspect / Hand to open the Engine Hood.',
        hint: 'Click the Engine Hood.',
        safetyNote: 'Allow engine to cool below 50°C before opening any coolant cap.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened. Inspect radiator and coolant reservoir.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'ovh-3',
        title: 'Inspect Radiator & Cooling Fan',
        instruction: 'Use Inspect / Hand on the Radiator to check fin airflow and electric fan operation.',
        hint: 'Click the front Radiator assembly.',
        safetyNote: 'Keep fingers clear—electric cooling fans can turn on automatically even with engine off.',
        targetComponentId: 'radiator',
        requiredToolId: 'inspect',
        actionType: 'inspect',
        expectedFeedback: 'Radiator fins clean and fan runs, yet lower hose stays cool—pointing to a stuck thermostat!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'ovh-4',
        title: 'Replace Stuck Thermostat Housing',
        instruction: 'Use the Socket Wrench on the Thermostat Housing to replace the stuck-closed thermostat.',
        hint: 'Select Socket Wrench and click the Thermostat Housing near the front of the engine.',
        safetyNote: 'Place a catch pan under the coolant outlet and fit a fresh sealing gasket.',
        targetComponentId: 'thermostat_housing',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Faulty thermostat replaced with new 88°C unit and torqued cleanly!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'ovh-5',
        title: 'Top Off Coolant Expansion Reservoir',
        instruction: 'Use Inspect / Hand on the Coolant Reservoir to top off 50/50 coolant to MAX and bleed air.',
        hint: 'Click the translucent Coolant Expansion Reservoir.',
        safetyNote: 'Verify cabin heater blows warm air and temp stabilizes at 90°C.',
        targetComponentId: 'coolant_reservoir',
        requiredToolId: 'inspect',
        actionType: 'install',
        expectedFeedback: 'Coolant topped off! Operating temperature stabilized at 90°C.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-ovh-1',
        question: 'If the engine overheats while the radiator remains cool, what component is likely stuck closed?',
        options: ['Air filter', 'Thermostat', 'Oil dipstick', 'Ignition coil'],
        correctIndex: 1,
        explanation: 'A thermostat stuck closed blocks hot engine coolant from entering the radiator to cool down.',
      },
    ],
  },
  {
    id: 'suspension-inspect',
    title: 'Inspect Suspension Components',
    category: 'brakes_suspension',
    difficulty: 'Beginner',
    estimatedMinutes: 10,
    summary:
      'Raise the vehicle on the hydraulic lift, remove the front wheel for clear visibility, and inspect the MacPherson strut, coil spring, lower control arm, and ball joint.',
    recommendedCamera: 'wheel_brake',
    steps: [
      {
        id: 'sus-1',
        title: 'Raise Vehicle on Hydraulic Lift',
        instruction: 'Select Hydraulic Lift and click the vehicle to elevate it for suspension access.',
        hint: 'Choose Hydraulic Lift in the bottom tool dock and click the car.',
        safetyNote: 'Never inspect undercarriage suspension without lift safety locks engaged.',
        targetComponentId: 'wheel_fl',
        requiredToolId: 'jack',
        actionType: 'lift',
        expectedFeedback: 'Vehicle raised cleanly on the 2-post lift.',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'sus-2',
        title: 'Remove Front Wheel for Full Access',
        instruction: 'Use Socket Wrench on the Front Left Wheel to clear the wheel arch.',
        hint: 'Select Socket Wrench and click the Front Left Wheel.',
        safetyNote: 'Support vehicle safely before removing any wheel.',
        targetComponentId: 'wheel_fl',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Wheel removed; strut tower and control arm clearly visible.',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'sus-3',
        title: 'Inspect MacPherson Strut & Coil Spring',
        instruction: 'Use Inspect / Hand on the Suspension Strut to check damper seals and spring coils.',
        hint: 'Click the upright coiled MacPherson Strut behind the brake rotor.',
        safetyNote: 'Never loosen the center strut shaft nut without a spring compressor.',
        targetComponentId: 'suspension_strut',
        requiredToolId: 'inspect',
        actionType: 'inspect',
        expectedFeedback: 'Strut damper dry with intact helical coil spring and upper mount.',
        cameraPreset: 'wheel_brake',
      },
      {
        id: 'sus-4',
        title: 'Inspect Lower Control Arm & Ball Joint',
        instruction: 'Use Inspect / Hand on the Lower Control Arm to check bushings and ball-joint boot.',
        hint: 'Click the lower A-shaped Control Arm beneath the wheel hub.',
        safetyNote: 'Torn ball-joint dust boots allow grit inside and require arm replacement.',
        targetComponentId: 'control_arm',
        requiredToolId: 'inspect',
        actionType: 'inspect',
        expectedFeedback: 'Control arm bushings solid and ball-joint boot intact with zero play.',
        cameraPreset: 'undercarriage',
      },
      {
        id: 'sus-5',
        title: 'Reinstall & Torque Wheel (110 Nm)',
        instruction: 'Use the Torque Wrench on the Front Left Wheel to remount and torque lug nuts to 110 Nm.',
        hint: 'Select Torque Wrench and click the Front Left Wheel hub.',
        safetyNote: 'Confirm tire pressure and torque all lugs in a star pattern.',
        targetComponentId: 'wheel_fl',
        requiredToolId: 'torque_wrench',
        actionType: 'torque',
        expectedFeedback: 'Wheel torqued to 110 Nm. Suspension inspection certified!',
        cameraPreset: 'wheel_brake',
      },
    ],
    quiz: [
      {
        id: 'q-sus-1',
        question: 'What visual sign on a MacPherson strut indicates a worn internal damper seal?',
        options: [
          'Clean dry metal housing',
          'Wet oil streaking down the strut body',
          'Dust on the tire tread',
          'Amber glow on the battery',
        ],
        correctIndex: 1,
        explanation: 'Oil leaking down the strut tube shows the hydraulic seal has failed and damping is lost.',
      },
    ],
  },
  {
    id: 'air-filter',
    title: 'Replace Air Filter',
    category: 'maintenance',
    difficulty: 'Beginner',
    estimatedMinutes: 8,
    summary:
      'Open the engine hood, unclip the intake air filter housing using a workshop screwdriver, replace the dusty pleated air filter element, and seal the airbox.',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'af-1',
        title: 'Open the Engine Hood',
        instruction: 'Use Inspect / Hand to open the Engine Hood.',
        hint: 'Click the Engine Hood.',
        safetyNote: 'Ensure engine is turned off so intake suction cannot draw debris inward.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'af-2',
        title: 'Unfasten Air Filter Housing',
        instruction: 'Select the Workshop Screwdriver and click the Air Filter Housing to release its clips/screws.',
        hint: 'Select Screwdriver in the bottom dock and click the black Air Filter Box.',
        safetyNote: 'Keep screws in a magnetic tray so none drop into the engine bay.',
        targetComponentId: 'air_filter_box',
        requiredToolId: 'screwdriver',
        actionType: 'remove',
        expectedFeedback: 'Airbox cover unclipped and lifted!',
        wrongToolFeedback: 'Use the Workshop Screwdriver to unfasten the airbox cover.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'af-3',
        title: 'Replace Clogged Air Filter Element',
        instruction: 'Use Inspect / Hand on the Air Filter Element to remove the dirty filter and drop in a clean pleated filter.',
        hint: 'Click the pleated yellow/white Air Filter inside the open airbox.',
        safetyNote: 'Wipe dust out of the lower airbox floor before inserting the clean element.',
        targetComponentId: 'air_filter',
        requiredToolId: 'inspect',
        actionType: 'remove',
        expectedFeedback: 'Fresh pleated air filter seated flush against the airbox rim!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'af-4',
        title: 'Re-secure Air Filter Housing',
        instruction: 'Select the Workshop Screwdriver and click the Air Filter Housing to fasten the cover tightly.',
        hint: 'Click the Air Filter Housing slot with the Screwdriver.',
        safetyNote: 'Ensure no gap remains along the perimeter seal after fastening.',
        targetComponentId: 'air_filter_box',
        requiredToolId: 'screwdriver',
        actionType: 'install',
        expectedFeedback: 'Air filter housing sealed tight. Airflow restored!',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-af-1',
        question: 'How does a severely clogged engine air filter affect engine operation?',
        options: [
          'Restricts intake airflow, reducing power and fuel economy',
          'Raises brake fluid pressure',
          'Increases battery resting voltage',
          'Cools the radiator faster',
        ],
        correctIndex: 0,
        explanation: 'Restricted intake air starves combustion and forces poor fuel efficiency and sluggish throttle response.',
      },
    ],
  },
  {
    id: 'electrical-faults',
    title: 'Diagnose Basic Electrical Faults',
    category: 'electrical',
    difficulty: 'Intermediate',
    estimatedMinutes: 12,
    summary:
      'Diagnose a low-voltage charging fault (P0562) using the Digital Multimeter on the battery and alternator, read OBD-II fault codes, and verify charging voltage recovery.',
    linkedFaultScenario: 'weak_battery_p0562',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'el-1',
        title: 'Open Hood to Access Electrical System',
        instruction: 'Use Inspect / Hand to open the Engine Hood.',
        hint: 'Click the front hood.',
        safetyNote: 'Keep multimeter probes clear of moving serpentine belt pulleys.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened. Battery and alternator are visible.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'el-2',
        title: 'Measure Battery Resting Voltage',
        instruction: 'Select the Digital Multimeter and click the 12V Battery to check resting voltage.',
        hint: 'Select Multimeter in the bottom dock and click the 12V Battery.',
        safetyNote: 'Set multimeter to 20V DC before probing an automotive battery.',
        targetComponentId: 'battery',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'Multimeter reads 11.6V DC — below the 12.6V healthy threshold (discharged/weak battery)!',
        wrongToolFeedback: 'Select the Digital Multimeter tool to measure battery voltage.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'el-3',
        title: 'Probe Alternator Charging Output',
        instruction: 'Use the Digital Multimeter on the Alternator to test charging output.',
        hint: 'Click the Alternator on the front-left side of the engine with the Multimeter.',
        safetyNote: 'A healthy alternator supplies 13.8V–14.5V when running.',
        targetComponentId: 'alternator',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'Alternator test complete! Identified voltage drop across weak battery & corroded negative clamp.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'el-4',
        title: 'Scan ECU with OBD-II Diagnostic Scanner',
        instruction: 'Select the OBD-II Scanner and click the OBD-II Port inside the cabin to confirm stored DTCs.',
        hint: 'Switch to Interior view or X-Ray mode, select OBD-II Scanner, and click the OBD-II Port.',
        safetyNote: 'Always log freeze-frame DTCs before clearing codes.',
        targetComponentId: 'obd_port',
        requiredToolId: 'obd_scanner',
        actionType: 'scan',
        expectedFeedback: 'OBD-II read DTC P0562 (System Voltage Low).',
        cameraPreset: 'interior',
      },
      {
        id: 'el-5',
        title: 'Tighten Ground & Replace Weak Battery',
        instruction: 'Use the Socket Wrench on the Negative (-) Battery Terminal to clean and torque the ground connection, restoring 12.6V / 14.2V.',
        hint: 'Select Socket Wrench and click the Negative (-) Battery Terminal.',
        safetyNote: 'Re-verify 14.2V charging voltage after repair.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Electrical fault resolved! Battery 12.6V, Alternator 14.2V, DTC P0562 cleared.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-el-1',
        question: 'What DC voltage range should a healthy charging system read across the battery while the engine is idling?',
        options: ['9.5V – 10.5V', '11.4V – 11.8V', '13.8V – 14.5V', '24.0V – 28.0V'],
        correctIndex: 2,
        explanation:
          'The alternator must supply 13.8V–14.5V (above resting 12.6V) to overcome internal resistance and recharge the battery.',
      },
    ],
  },
  {
    id: 'starting-circuit-diag',
    title: 'Starting & Fuse Circuit Voltage-Drop Lab',
    category: 'electrical',
    difficulty: 'Intermediate',
    estimatedMinutes: 14,
    featured: true,
    summary:
      'Diagnose a no-crank blown 40A Main Ignition Fuse / open circuit fault safely: verify 0V downstream, isolate Battery Negative (-), test fuse continuity (OL), replace the blown fuse, and confirm cranking voltage.',
    linkedFaultScenario: 'open_fuse',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'st-1',
        title: 'Open Hood to Access Fuse Box & Battery',
        instruction: 'Select Inspect / Hand and click the Engine Hood to open the engine compartment.',
        hint: 'Click the hood in the 3D scene.',
        safetyNote: 'Set parking brake and keep key OFF before inspecting primary power circuits.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened! Locate the 40A Main Fuse, Starter Relay, and Ground Strap.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'st-2',
        title: 'Check Downstream Voltage at Main Fuse',
        instruction: 'Use the Digital Multimeter (DC Volts) on the 40A Main Fuse to confirm 0.00V downstream output.',
        hint: 'Select Multimeter at bottom dock and click the Main Fuse Box.',
        safetyNote: 'Always test DC voltage before switching to Resistance/Continuity mode.',
        targetComponentId: 'main_fuse',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'Verified 0.00V at MAIN_FUSE_OUT while BAT_POS reads 12.6V — open main fuse suspected!',
        wrongToolFeedback: 'Use the Digital Multimeter to measure fuse output voltage.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'st-3',
        title: 'Isolate Battery Negative (-) Before Ohms Test',
        instruction: 'Use the Socket Wrench on the Negative (-) Battery Terminal to safely de-energize the harness before continuity testing.',
        hint: 'Select Socket Wrench and click Battery Negative (-).',
        safetyNote: 'Never measure resistance (Ω) or continuity (🔊) on a live energized circuit.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Battery Negative (-) safely disconnected. Circuit is isolated (0V) for resistance/continuity testing.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'st-4',
        title: 'Replace Blown 40A Main Fuse',
        instruction: 'Use the Socket Wrench / Puller on the 40A Main Fuse to remove and fit a fresh 40A fuse.',
        hint: 'Click the Main Fuse assembly on the left side of the engine bay.',
        safetyNote: 'Always match OEM amperage (40A)—never install an oversized fuse.',
        targetComponentId: 'main_fuse',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Fresh 40A Main Fuse seated! Continuity restored (<0.05 Ω).',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'st-5',
        title: 'Reconnect Negative (-) & Verify Crank Power',
        instruction: 'Use the Socket Wrench on Battery Negative (-) to restore vehicle ground and verify power.',
        hint: 'Click Battery Negative (-) terminal with Socket Wrench.',
        safetyNote: 'Reconnect Negative (-) last and turn key to CRANK to confirm engine start.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Ground restored! Main bus at 12.6V and starter cranks cleanly.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-st-1',
        question: 'Why must you de-energize the circuit (disconnect Battery -) before using Continuity (🔊) or Resistance (Ω)?',
        options: [
          'Live battery voltage distorts resistance readings and can damage the multimeter fuse/meter',
          'Continuity only works above 14 volts',
          'It clears OBD-II trouble codes automatically',
          'It increases alternator output',
        ],
        correctIndex: 0,
        explanation:
          'Multimeters apply a small internal test voltage in Ohms/Continuity mode; external battery voltage causes inaccurate readings or blows the meter fuse.',
      },
    ],
  },
  {
    id: 'charging-system-diag',
    title: 'Charging System & B+ Voltage-Drop Lab',
    category: 'electrical',
    difficulty: 'Intermediate',
    estimatedMinutes: 14,
    featured: true,
    summary:
      'Isolate a charging-circuit B+ voltage-drop fault: measure Alternator B+ stud voltage vs Battery Positive post under load, clean & replace the corroded B+ feed cable/fusible link, and verify 14.2V charging.',
    linkedFaultScenario: 'charging_circuit_voltage_drop',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'chg-1',
        title: 'Open Engine Hood',
        instruction: 'Use Inspect / Hand to open the Engine Hood.',
        hint: 'Click the front hood.',
        safetyNote: 'Keep hands and multimeter test leads clear of spinning drive belts and cooling fans.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened. Alternator B+ stud and battery posts are accessible.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'chg-2',
        title: 'Measure Alternator B+ Output Stud',
        instruction: 'Use the Digital Multimeter on the Alternator to verify internal charging generation (~14.4V).',
        hint: 'Select Multimeter and click the Alternator.',
        safetyNote: 'Check that the engine is running when testing alternator charging voltage.',
        targetComponentId: 'alternator',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'Alternator B+ stud generates ~14.3V+, meaning the alternator itself is working!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'chg-3',
        title: 'Measure Battery (+) Post Voltage',
        instruction: 'Use the Digital Multimeter on the Battery to compare battery terminal voltage against the alternator stud.',
        hint: 'Click the 12V Battery with the Multimeter.',
        safetyNote: 'A difference >0.40V between ALT B+ and BAT+ indicates high cable resistance.',
        targetComponentId: 'battery',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'Battery only receives ~12.7V while Alternator outputs >14.3V — >1.5V drop across charging cable!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'chg-4',
        title: 'Replace Corroded Fusible Link & B+ Cable',
        instruction: 'Use the Socket Wrench on the 80A Fusible Link to replace the corroded charging feed cable.',
        hint: 'Select Socket Wrench and click the Fusible Link near the battery positive terminal.',
        safetyNote: 'Inspect crimp lugs for heat discoloration or green copper corrosion.',
        targetComponentId: 'fusible_link',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Charging B+ cable & fusible link replaced! Alternator and Battery now read ~14.2V together (drop <0.10V).',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-chg-1',
        question: 'If the Alternator B+ stud measures 14.4V while the Battery (+) post measures 12.7V under load, where is the fault?',
        options: [
          'The alternator voltage regulator has failed',
          'Excessive resistance (voltage drop) in the B+ charging wire/fusible link between alternator and battery',
          'The spark plugs are misfiring',
          'The brake pads are worn',
        ],
        correctIndex: 1,
        explanation:
          'Voltage difference (14.4V - 12.7V = 1.7V) across a wire under charging current proves high resistance in that B+ cable or terminal lug.',
      },
    ],
  },
  {
    id: 'ems-no-start-fuel',
    title: 'Electude L1: Fuel Pump No-Start & Rail Pressure',
    category: 'diagnostics',
    difficulty: 'Intermediate',
    estimatedMinutes: 12,
    featured: true,
    summary:
      'Diagnose a crank-no-start complaint using Electude Level 1 workflow: scan OBD-II for P0230, test 0.00 bar rail pressure with the Fuel Pressure Gauge, verify ECM 5V/relay power, replace the failed Electric Fuel Pump, and confirm 3.80 bar & engine start.',
    linkedFaultScenario: 'fuel_pump_no_start',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'fp-1',
        title: 'Scan ECU via OBD-II Diagnostic Port',
        instruction: 'Select OBD-II Scanner and click the OBD-II Port inside the cabin to read stored DTCs.',
        hint: 'Switch to Interior view or use Quick Test Points after selecting OBD-II Scanner.',
        safetyNote: 'Always scan fault memory before disconnecting harnesses so codes are not lost.',
        targetComponentId: 'obd_port',
        requiredToolId: 'obd_scanner',
        actionType: 'scan',
        expectedFeedback: 'DTC P0230 (Fuel Pump Primary Circuit) identified!',
        cameraPreset: 'interior',
      },
      {
        id: 'fp-2',
        title: 'Measure Fuel Rail Pressure (Fuel Pressure Gauge)',
        instruction: 'Select Fuel Pressure Gauge and click the Fuel Rail / Injectors to check supply pressure.',
        hint: 'Choose Fuel Pressure from the bottom tool dock and click Fuel Rail & Solenoid Injectors.',
        safetyNote: 'Wear safety glasses when connecting a mechanical gauge to EFI test ports.',
        targetComponentId: 'fuel_injectors',
        requiredToolId: 'fuel_pressure_gauge',
        actionType: 'measure',
        expectedFeedback: 'Fuel Rail reads 0.00 bar (spec 3.50–4.20 bar) — fuel delivery failure confirmed!',
        wrongToolFeedback: 'Select the Fuel Pressure Gauge to measure fuel rail bar pressure.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'fp-3',
        title: 'Verify ECM Power & 5.00V Reference',
        instruction: 'Use the Digital Multimeter (DC Volts) on the ECM / Breakout Box to confirm ECM B+ & 5.00V reference are healthy.',
        hint: 'Select Multimeter (V⎓) and click the Engine Control Module (ECM).',
        safetyNote: 'Keep Key ON (RUN) when testing ECM power supply pins.',
        targetComponentId: 'ecm_ecu',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'ECM 5.00V Reference and B+ relay feed are healthy — isolating the fault to the Fuel Pump!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'fp-4',
        title: 'Replace Failed Electric Fuel Pump',
        instruction: 'Use the Socket Wrench on the Electric Fuel Pump under the rear chassis to replace the open pump assembly.',
        hint: 'Switch to Undercarriage view or pick Electric Fuel Pump in Systems Explorer, then click with Socket Wrench.',
        safetyNote: 'Isolate ignition OFF and relieve line pressure before opening the pump module.',
        targetComponentId: 'fuel_pump',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'New Electric Fuel Pump installed! Rail pressure primed to 3.80 bar (55.1 PSI).',
        cameraPreset: 'undercarriage',
      },
      {
        id: 'fp-5',
        title: 'Re-Verify 3.80 bar Fuel Rail Pressure',
        instruction: 'Use the Fuel Pressure Gauge on the Fuel Rail & Injectors to confirm normal 3.80 bar pressure.',
        hint: 'Select Fuel Pressure Gauge and click Fuel Rail & Solenoid Injectors.',
        safetyNote: 'Verify zero fuel leaks around rail connections after repair.',
        targetComponentId: 'fuel_injectors',
        requiredToolId: 'fuel_pressure_gauge',
        actionType: 'measure',
        expectedFeedback: 'Fuel Rail reads 3.80 bar! Crank the engine to verify clean startup and clear P0230.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-fp-1',
        question: 'If the engine cranks normally and has spark, yet Fuel Rail Pressure reads 0.00 bar with DTC P0230, what should you inspect first?',
        options: [
          'Electric Fuel Pump circuit, relay feed, and pump armature resistance',
          'Brake pad friction thickness',
          'Tire tread depth',
          'Alternator belt pulley diameter',
        ],
        correctIndex: 0,
        explanation: 'Zero bar on the fuel rail with P0230 proves the electric fuel pump is not building pressure or receiving power/ground.',
      },
    ],
  },
  {
    id: 'ems-ckp-scope',
    title: 'Electude L1: CKP 60-2 & Dual-Ch Oscilloscope',
    category: 'diagnostics',
    difficulty: 'Advanced',
    estimatedMinutes: 14,
    featured: true,
    summary:
      'Use the Dual-Channel Oscilloscope and Fuel Pressure Gauge to pinpoint why a cranking engine with 3.80 bar fuel pressure has zero injector pulse (DTC P0335 CKP 60-2 Sensor fault).',
    linkedFaultScenario: 'ckp_sensor_no_start',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'ckp-1',
        title: 'Confirm Fuel Rail Pressure is Healthy (3.80 bar)',
        instruction: 'Use the Fuel Pressure Gauge on Fuel Rail & Injectors to rule out a fuel delivery fault.',
        hint: 'Select Fuel Pressure Gauge and click Fuel Rail & Solenoid Injectors.',
        safetyNote: 'Eliminate basic fuel pressure before diagnosing crank/cam sync signals.',
        targetComponentId: 'fuel_injectors',
        requiredToolId: 'fuel_pressure_gauge',
        actionType: 'measure',
        expectedFeedback: 'Fuel Rail reads 3.80 bar — fuel pump is healthy! Problem is missing RPM sync / trigger.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'ckp-2',
        title: 'Probe CKP Crankshaft Sensor on Lab Oscilloscope',
        instruction: 'Select Lab Oscilloscope and click the CKP Crankshaft Sensor to capture its 60-2 waveform.',
        hint: 'Select Oscilloscope from the bottom tool dock and click CKP Crankshaft Sensor.',
        safetyNote: 'Back-probe harness connectors carefully; never pierce wire insulation.',
        targetComponentId: 'ckp_sensor',
        requiredToolId: 'oscilloscope',
        actionType: 'measure',
        expectedFeedback: 'Oscilloscope confirms 0.00 Vpp flatline on CKP channel (no 60-2 sync tooth waveform)!',
        wrongToolFeedback: 'Select the Dual-Channel Lab Oscilloscope to inspect the CKP waveform.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'ckp-3',
        title: 'Replace Faulty CKP Sensor',
        instruction: 'Use the Socket Wrench on the CKP Crankshaft Position Sensor to install a new inductive pickup.',
        hint: 'Select Socket Wrench and click CKP Crankshaft Sensor on the lower block.',
        safetyNote: 'Verify reluctor air gap and torque retaining bolt to 9 Nm.',
        targetComponentId: 'ckp_sensor',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'New CKP 60-2 Sensor installed! RPM synchronization restored.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'ckp-4',
        title: 'Verify Restored 60-2 Sync Waveform',
        instruction: 'Re-probe the CKP Sensor with the Oscilloscope to confirm crisp AC 60-2 missing-tooth pulses.',
        hint: 'Select Oscilloscope and click CKP Crankshaft Sensor.',
        safetyNote: 'Check both missing-tooth sync gap and CMP phase alignment.',
        targetComponentId: 'ckp_sensor',
        requiredToolId: 'oscilloscope',
        actionType: 'measure',
        expectedFeedback: '60-2 missing-tooth AC waveform restored! Engine starts and idles smoothly.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-ckp-1',
        question: 'Why does a failed CKP Crankshaft Position Sensor cause both zero spark AND zero injector pulse?',
        options: [
          'Without CKP 60-2 pulses the ECM sees 0 RPM and cannot time fuel or ignition',
          'The CKP sensor pumps fuel directly to the rail',
          'The CKP sensor disconnects the 40A main fuse',
          'The CKP sensor locks the brake caliper',
        ],
        correctIndex: 0,
        explanation: 'The ECM relies on the CKP 60-2 missing-tooth signal to detect crank rotation and synchronize sequential injection and spark.',
      },
    ],
  },
  {
    id: 'ems-injector-diag',
    title: 'Electude L1: Injector Pulse & Winding Lab',
    category: 'diagnostics',
    difficulty: 'Intermediate',
    estimatedMinutes: 12,
    summary:
      'Diagnose DTC P0202 using the Lab Oscilloscope (missing 48V inductive flyback spike), isolate Battery Negative (-), test injector coil resistance (OL vs 12.4 Ω), and replace the open injector.',
    linkedFaultScenario: 'injector_open_misfire',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'inj-1',
        title: 'Observe Injector Driver Waveform on Oscilloscope',
        instruction: 'Select Lab Oscilloscope and click Fuel Rail & Solenoid Injectors to inspect the driver pulse & flyback spike.',
        hint: 'Click Fuel Rail & Injectors with the Oscilloscope tool.',
        safetyNote: 'Note the 48V inductive flyback spike when a healthy solenoid releases.',
        targetComponentId: 'fuel_injectors',
        requiredToolId: 'oscilloscope',
        actionType: 'measure',
        expectedFeedback: 'Scope trace flatlined (0.0 ms pulse / no inductive spike) — open injector winding suspected!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'inj-2',
        title: 'Isolate Battery Negative (-) Before Ohms Check',
        instruction: 'Use the Socket Wrench on Battery Negative (-) to safely de-energize the harness before testing coil resistance.',
        hint: 'Click Negative (-) Battery Terminal with Socket Wrench.',
        safetyNote: 'Never measure resistance (Ω) on a live energized injector rail.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'Circuit safely de-energized (0.00V) for multimeter resistance test.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'inj-3',
        title: 'Measure Injector Solenoid Resistance (Ω)',
        instruction: 'Switch Multimeter to Resistance (Ω) and measure Fuel Rail & Solenoid Injectors.',
        hint: 'Select Multimeter, click Ω mode, and click Fuel Rail & Injectors.',
        safetyNote: 'Healthy high-impedance EFI injectors measure 11.0–15.0 Ω (~12.4 Ω).',
        targetComponentId: 'fuel_injectors',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'Multimeter reads OL (Open Loop) — internal injector winding is broken!',
        expectedModes: ['resistance'],
        cameraPreset: 'engine_bay',
      },
      {
        id: 'inj-4',
        title: 'Replace Open Fuel Injector',
        instruction: 'Use the Socket Wrench on Fuel Rail & Solenoid Injectors to fit a new 12.4 Ω injector.',
        hint: 'Click Fuel Rail & Injectors with Socket Wrench.',
        safetyNote: 'Lubricate new Viton O-rings lightly before seating rail.',
        targetComponentId: 'fuel_injectors',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'New 12.4 Ω Fuel Injector installed!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'inj-5',
        title: 'Reconnect Battery Negative (-) & Verify',
        instruction: 'Use Socket Wrench on Battery Negative (-) to restore vehicle ground.',
        hint: 'Click Negative (-) Battery Terminal with Socket Wrench.',
        safetyNote: 'Confirm smooth idle and clear P0202.',
        targetComponentId: 'battery_neg',
        requiredToolId: 'wrench',
        actionType: 'install',
        expectedFeedback: 'Battery ground restored! 2.8 ms injector pulse & 48V flyback spike verified.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-inj-1',
        question: 'What creates the ~48–55V spike on an injector oscilloscope trace right after the ECM turns the ground driver OFF?',
        options: [
          'Collapsing magnetic field inside the injector solenoid coil (inductive flyback)',
          'Alternator belt slipping',
          'Battery overcharging',
          'Brake caliper piston returning',
        ],
        correctIndex: 0,
        explanation: 'An intact solenoid coil stores magnetic energy while energized and releases an inductive voltage spike when current is switched off.',
      },
    ],
  },
  {
    id: 'ems-sensor-bench',
    title: 'Electude L1: 5V Sensor Bench (ECT & TPS)',
    category: 'diagnostics',
    difficulty: 'Intermediate',
    estimatedMinutes: 10,
    summary:
      'Trace a 5V pull-up open circuit on the ECT Coolant Temp Sensor (4.98V / -40°C / P0118), confirm the ECM 5.00V Reference is good, and replace the faulty NTC thermistor.',
    linkedFaultScenario: 'ect_sensor_open',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'sen-1',
        title: 'Verify Regulated ECM 5.00V Reference',
        instruction: 'Use Digital Multimeter (DC Volts) on the ECM / Breakout Box to confirm the 5.00V sensor reference.',
        hint: 'Select Multimeter (V⎓) and click Engine Control Module (ECM).',
        safetyNote: 'Check 5V reference before condemning any 3-wire or thermistor sensor.',
        targetComponentId: 'ecm_ecu',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'ECM Pin 3 outputs steady 5.00V regulated reference.',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sen-2',
        title: 'Measure ECT Signal Voltage (Pin 7)',
        instruction: 'Probe the ECT Coolant Temp Sensor with the Digital Multimeter (DC Volts).',
        hint: 'Click ECT Coolant Temperature Sensor with the Multimeter.',
        safetyNote: 'An open NTC sensor floats all the way to the ~5V pull-up rail (4.98V = -40°C).',
        targetComponentId: 'ect_sensor',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'ECT reads 4.98V (-40°C default) — open thermistor element confirmed!',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sen-3',
        title: 'Replace Open ECT Coolant Sensor',
        instruction: 'Use the Socket Wrench on the ECT Coolant Temp Sensor to install a working NTC thermistor.',
        hint: 'Select Socket Wrench and click ECT Coolant Temp Sensor.',
        safetyNote: 'Allow coolant to cool before removing threaded coolant sensors.',
        targetComponentId: 'ect_sensor',
        requiredToolId: 'wrench',
        actionType: 'remove',
        expectedFeedback: 'New ECT NTC Sensor installed! Signal drops to healthy warm voltage (~1.59V).',
        cameraPreset: 'engine_bay',
      },
      {
        id: 'sen-4',
        title: 'Confirm Repaired ECT Voltage Reading',
        instruction: 'Re-probe the ECT Coolant Temp Sensor with the Multimeter to confirm normal 0.5–3.8V NTC output.',
        hint: 'Click ECT Coolant Temp Sensor with Multimeter.',
        safetyNote: 'Clear P0118 in OBD-II Diagnostics after confirming live data.',
        targetComponentId: 'ect_sensor',
        requiredToolId: 'multimeter',
        actionType: 'measure',
        expectedFeedback: 'ECT signal normalized (~1.59V)! Level 1 sensor bench verified.',
        cameraPreset: 'engine_bay',
      },
    ],
    quiz: [
      {
        id: 'q-sen-1',
        question: 'Why does an unplugged or open-circuit NTC Coolant Temperature Sensor read 4.98V and -40°C?',
        options: [
          'The ECM internal 5V pull-up resistor pulls the open signal line up to ~5V, which corresponds to -40°C on an NTC curve',
          'Because the battery is at 12.6V',
          'Because the fuel pump is running backwards',
          'Because the spark plugs are shorted',
        ],
        correctIndex: 0,
        explanation: 'An NTC thermistor drops voltage as it warms; when broken open, no current flows to ground through the thermistor, so the ECM pull-up holds the pin near 5.0V (-40°C).',
      },
    ],
  },
];

export const LAB_MODULES_REGISTRY: LabModuleDescriptor[] = [
  {
    id: 'battery-starting-charging',
    name: 'Battery, Starting & Charging Systems',
    status: 'active',
    summary: 'Full physics-based circuit simulation, 11 fault scenarios, interactive 3D probes, schematic diagram & OBD-II.',
  },
  {
    id: 'engine-management',
    name: 'Engine Management (Electude L1)',
    status: 'active',
    summary: 'ECM + 12-Pin Breakout Box, Fuel Rail Pressure (3.80 bar), 5 Level 1 no-start & sensor faults, and Work Order sign-off.',
  },
  {
    id: 'ignition-systems',
    name: 'Ignition & Oscilloscope Waveforms',
    status: 'active',
    summary: 'Dual-Channel Digital Storage Oscilloscope, Coil-on-Plug triggers, spark plugs & compression testing.',
  },
  {
    id: 'sensors-actuators',
    name: 'Sensors and Actuators',
    status: 'active',
    summary: '5V reference, inductive CKP 60-2, Hall CMP, MAF, TPS sweep, NTC ECT, O2 Lambda & fuel injectors.',
  },
  {
    id: 'wiring-relays',
    name: 'Wiring, Connectors & Breakout Box',
    status: 'active',
    summary: 'Interactive ECM Engine Management & 12V wiring schematics plus harness connector unplug/replug fault isolation.',
  },
  {
    id: 'lighting',
    name: 'Automotive Lighting',
    status: 'planned',
    summary: 'Planned: Headlight dimmer relay, turn signal flasher, and trailer wiring diagnostics.',
  },
  {
    id: 'cooling',
    name: 'Cooling System',
    status: 'active',
    summary: 'Interactive thermostat, reservoir, cooling fan & pressure tester inside the 3D bay.',
  },
  {
    id: 'lubrication',
    name: 'Lubrication System',
    status: 'active',
    summary: 'Interactive oil drain, spin-on filter, dipstick, torque specs & gallery PSI solver.',
  },
  {
    id: 'braking-abs',
    name: 'Braking and ABS',
    status: 'active',
    summary: 'Hydraulic caliper, disc rotor, pad caliper measurement & 110 Nm wheel service.',
  },
  {
    id: 'can-bus-network',
    name: 'CAN-Bus & LIN Multiplexing',
    status: 'planned',
    summary: 'Planned: Dual-wire CAN-H / CAN-L bus termination (60 Ω), bus-off faults & gateway diagnostics.',
  },
  {
    id: 'hvac-climate',
    name: 'Automotive HVAC & A/C',
    status: 'planned',
    summary: 'Planned: Manifold gauge pressures, compressor clutch relay, blower resistor & blend door actuators.',
  },
  {
    id: 'ev-hybrid-hv',
    name: 'EV / Hybrid High-Voltage Safety',
    status: 'planned',
    summary: 'Planned: CAT III insulation testing, service plug isolation, inverter pre-charge & resolver waveforms.',
  },
  {
    id: 'transmission-drivetrain',
    name: 'Automatic Transmission & Drivetrain',
    status: 'planned',
    summary: 'Planned: Shift solenoid waveforms, line pressure & input/output turbine speed sensors.',
  },
];

export const SYSTEM_LIST: { id: string; name: string }[] = VEHICLE_SYSTEMS.map((s) => ({
  id: s.id,
  name: s.name,
}));

export function computeMeasurementReading(params: {
  toolId: ToolId;
  multimeterMode: MultimeterMode;
  componentId: ComponentId;
  telemetry: LiveTelemetry;
  faultScenario: FaultScenarioId;
  removedComponents: Set<ComponentId>;
  repairedComponents?: Set<ComponentId>;
  mechanical?: MechanicalState;
  circuit?: CircuitState;
  ems?: EngineManagementState;
  redNodeId?: CircuitNodeId;
  blackNodeId?: CircuitNodeId;
}): MeasurementReading {
  const {
    toolId,
    multimeterMode,
    componentId,
    telemetry,
    faultScenario,
    removedComponents,
    repairedComponents,
    mechanical,
    circuit,
    ems,
    redNodeId,
    blackNodeId,
  } = params;
  const meta = WORKSHOP_COMPONENTS[componentId];
  const componentName = meta?.name || componentId;
  const batDisconnected = removedComponents.has('battery_neg');
  const now = Date.now();

  if (toolId === 'fuel_pressure_gauge') {
    const bar =
      ems?.fuelRailPressureBar ??
      (faultScenario === 'fuel_pump_no_start' && !repairedComponents?.has('fuel_pump')
        ? 0.0
        : batDisconnected
          ? 0.0
          : 3.8);
    const psi = bar * 14.5038;
    const isOk = bar >= 3.4 && bar <= 4.3;
    return {
      toolId,
      componentId,
      componentName,
      modeLabel: 'EFI Fuel Rail Pressure',
      value: bar.toFixed(2),
      unit: `bar (${psi.toFixed(1)} PSI)`,
      specRange: '3.50–4.20 bar (50–61 PSI) Key RUN / Cranking',
      status: isOk ? 'pass' : 'fault',
      summaryEn: isOk
        ? `Healthy EFI rail pressure (${bar.toFixed(2)} bar / ${psi.toFixed(1)} PSI). Fuel pump & regulator nominal.`
        : `No Fuel Pressure (${bar.toFixed(2)} bar): Fuel pump circuit open, relay off, or ECM unpowered.`,
      summaryAm: isOk
        ? `የነዳጅ ሬል ግፊት (${bar.toFixed(2)} bar / ${psi.toFixed(1)} PSI) በትክክል ይሰራል።`
        : `የነዳጅ ግፊት የለም (${bar.toFixed(2)} bar)፦ የነዳጅ ፓምፕ ዑደት፣ ሪሌይ ወይም ኮኔክተር ተቋርጧል።`,
      timestamp: now,
    };
  }

  if (toolId === 'oscilloscope') {
    if (componentId === 'ckp_sensor') {
      const vpp = ems?.ckpSignalVpp ?? (faultScenario === 'ckp_sensor_no_start' ? 0 : 4.2);
      const hz = ems?.ckpHz ?? (telemetry.rpm > 0 ? Math.round(telemetry.rpm) : 0);
      const ok = !(ems?.ckpFaulty ?? faultScenario === 'ckp_sensor_no_start') && vpp >= 2.0;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Scope CH: CKP (60-2)',
        value: vpp.toFixed(2),
        unit: `Vpp (${hz} Hz)`,
        specRange: '2.5–12.0 Vpp AC + 60-2 sync gap',
        status: ok ? 'pass' : telemetry.rpm === 0 && !ems?.ckpFaulty ? 'warning' : 'fault',
        summaryEn: ok
          ? `Clean 60-2 inductive CKP waveform (${vpp.toFixed(2)} Vpp @ ${hz} Hz) with clear missing-tooth TDC gap.`
          : ems?.ckpFaulty
            ? 'Flatline 0.00 Vpp on CKP channel! No crankshaft sync -> ECM blocks spark & injector pulses.'
            : 'Crank or start engine to capture live 60-2 CKP AC waveform.',
        summaryAm: ok
          ? `ጤናማ 60-2 CKP ሞገድ (${vpp.toFixed(2)} Vpp @ ${hz} Hz) በOscilloscope ታይቷል።`
          : 'በCKP መስመር ላይ ምንም ሲግናል (0.00 Vpp) የለም! ሞተሩ እንዳይነሳ Fuel/Spark ተዘግቷል።',
        timestamp: now,
      };
    }

    if (componentId === 'cmp_sensor') {
      const ok = ems ? !ems.cmpFaulty && ems.ecmPowered : true;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Scope CH: CMP Hall (5V)',
        value: ok ? '5.00' : '0.00',
        unit: 'Vpp Square',
        specRange: '0.0V / 5.0V digital square wave',
        status: ok ? 'pass' : 'fault',
        summaryEn: ok
          ? 'Crisp 0–5V Hall-effect camshaft square pulse synchronized with crank rotation.'
          : 'No Hall pulse (0.00V): Check CMP connector or 5.00V ECM reference.',
        summaryAm: ok
          ? 'ንጹህ 0–5V CMP Hall ካሬ ሞገድ እየመጣ ነው።'
          : 'CMP ሲግናል ጠፍቷል (0.00V) — ኮኔክተሩንና 5V መስመር ይፈትሹ።',
        timestamp: now,
      };
    }

    if (componentId === 'fuel_injectors') {
      const pw = ems?.injectorPulseMs ?? (faultScenario === 'injector_open_misfire' ? 0 : 2.8);
      const ok = !(ems?.injectorFaulty ?? faultScenario === 'injector_open_misfire') && pw > 0;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Scope CH: Injector #1',
        value: pw.toFixed(2),
        unit: 'ms (+48V spike)',
        specRange: '2.4–9.5 ms pull-down + 45–55V flyback',
        status: ok ? 'pass' : 'fault',
        summaryEn: ok
          ? `Healthy ${pw.toFixed(2)} ms ECM ground pulse with 48V inductive flyback spike.`
          : 'No injector pulse / missing 48V flyback spike — open injector coil or missing CKP RPM sync.',
        summaryAm: ok
          ? `ትክክለኛ ${pw.toFixed(2)} ms የInjector ፓልስ እና 48V spike በOscilloscope ታይቷል።`
          : 'የInjector ፓልስ ወይም 48V flyback spike የለም — የInjector ጠመዝማዛ ወይም CKP ይፈትሹ።',
        timestamp: now,
      };
    }

    if (componentId === 'tps_throttle') {
      const v = ems?.tpsVoltageV ?? 0.72;
      const ok = !(ems?.tpsFaulty ?? faultScenario === 'tps_signal_fault') && v >= 0.45;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Scope CH: TPS Sweep',
        value: v.toFixed(2),
        unit: `V (${ems?.tpsPct ?? 8}%)`,
        specRange: '0.55V idle -> 4.45V WOT',
        status: ok ? 'pass' : 'fault',
        summaryEn: ok
          ? `Smooth noise-free TPS trace (${v.toFixed(2)}V at ${ems?.tpsPct ?? 8}% throttle).`
          : `TPS trace stuck low (${v.toFixed(2)}V < 0.45V) — P0122 sensor/harness fault.`,
        summaryAm: ok
          ? `ንጹህ የTPS ሲግናል (${v.toFixed(2)}V)።`
          : `TPS ቮልቴጅ በጣም ዝቅተኛ ነው (${v.toFixed(2)}V) — P0122 ስህተት።`,
        timestamp: now,
      };
    }

    const vSig =
      componentId === 'o2_sensor'
        ? (ems?.o2VoltageV ?? 0.52)
        : componentId === 'ect_sensor'
          ? (ems?.ectVoltageV ?? 1.65)
          : (ems?.mafVoltageV ?? 1.25);
    return {
      toolId,
      componentId,
      componentName,
      modeLabel: 'Lab Oscilloscope Capture',
      value: vSig.toFixed(2),
      unit: 'V',
      specRange: 'Active live waveform trace (open 2-Ch Scope)',
      status: vSig > 0.2 && !(componentId === 'ect_sensor' && ems?.ectFaulty) ? 'pass' : 'fault',
      summaryEn: `Live Oscilloscope trace captured for ${componentName} (${vSig.toFixed(2)}V). Open the 2-Ch Scope window to inspect full waveform.`,
      summaryAm: `ለ${componentName} የOscilloscope ሞገድ (${vSig.toFixed(2)}V) ተይዟል።`,
      timestamp: now,
    };
  }

  if (toolId === 'multimeter') {
    if (circuit) {
      const defaults = COMPONENT_TO_DEFAULT_NODES[componentId] || {
        red: 'MAIN_FUSE_OUT' as CircuitNodeId,
        black: 'CHASSIS_GND' as CircuitNodeId,
      };
      return measureCircuitWithMultimeter({
        circuit,
        mode: multimeterMode,
        redNodeId: redNodeId || defaults.red,
        blackNodeId: blackNodeId || defaults.black,
        componentId,
        componentName,
        faultScenario,
        removedComponents,
        repairedComponents,
      });
    }
    if (multimeterMode === 'dc_volts') {
      if (componentId === 'battery' || componentId === 'battery_pos' || componentId === 'obd_port') {
        const v = batDisconnected ? 0 : telemetry.batteryVoltage;
        const ok = v >= 12.4;
        return {
          toolId,
          componentId,
          componentName,
          modeLabel: 'DC Volts (20V⎓)',
          value: v.toFixed(2),
          unit: 'V DC',
          specRange: '12.40–12.70V resting / 13.80–14.40V running',
          status: batDisconnected ? 'warning' : ok ? 'pass' : 'fault',
          summaryEn: batDisconnected
            ? 'Circuit isolated (0.00V): Negative battery terminal is disconnected.'
            : ok
              ? `Healthy voltage (${v.toFixed(2)}V). Battery & supply circuit within OEM spec.`
              : `Low voltage (${v.toFixed(2)}V): Weak battery or insufficient alternator charging.`,
          summaryAm: batDisconnected
            ? 'ዑደቱ ተቋርጧል (0.00V)፦ የባትሪው Negative (-) ገመድ ተነቅሏል።'
            : ok
              ? `ጤናማ ቮልቴጅ (${v.toFixed(2)}V)። ባትሪውና የቻርጅ ዑደቱ በትክክል ይሰራሉ።`
              : `ዝቅተኛ ቮልቴጅ (${v.toFixed(2)}V)፦ ባትሪው ደክሟል ወይም አልተርኔተሩ በቂ ቻርጅ እየሰጠ አይደለም።`,
          timestamp: now,
        };
      }

      if (componentId === 'alternator') {
        const v = batDisconnected || telemetry.rpm === 0 ? 0 : telemetry.batteryVoltage;
        const ok = telemetry.rpm > 0 && v >= 13.7;
        return {
          toolId,
          componentId,
          componentName,
          modeLabel: 'DC Volts (Charging)',
          value: v.toFixed(2),
          unit: 'V DC',
          specRange: '13.80–14.50V with engine running',
          status: telemetry.rpm === 0 ? 'warning' : ok ? 'pass' : 'fault',
          summaryEn:
            telemetry.rpm === 0
              ? 'Engine is OFF (0V output). Start the engine to test alternator charging.'
              : ok
                ? `Alternator charging normally at ${v.toFixed(2)}V DC.`
                : `Low alternator output (${v.toFixed(2)}V) — check regulator, belt tension, or ground.`,
          summaryAm:
            telemetry.rpm === 0
              ? 'ሞተሩ ጠፍቷል። የአልተርኔተር ቻርጅ ቮልቴጅ ለመለካት ሞተሩን ያስነሱ።'
              : ok
                ? `አልተርኔተሩ በትክክል ${v.toFixed(2)}V DC እየሞላ ነው።`
                : `ዝቅተኛ የአልተርኔተር ውጤት (${v.toFixed(2)}V) — ቀበቶ፣ ሬጉሌተር እና ግራውንድ ያረጋግጡ።`,
          timestamp: now,
        };
      }

      if (componentId === 'battery_neg') {
        const drop = batDisconnected ? 12.6 : faultScenario === 'weak_battery_p0562' ? 0.85 : 0.04;
        const ok = drop < 0.2 && !batDisconnected;
        return {
          toolId,
          componentId,
          componentName,
          modeLabel: 'DC Voltage Drop',
          value: drop.toFixed(2),
          unit: 'V drop',
          specRange: '< 0.20V across negative ground clamp',
          status: ok ? 'pass' : 'fault',
          summaryEn: ok
            ? `Clean chassis ground (${drop.toFixed(2)}V drop).`
            : `Excessive ground voltage drop (${drop.toFixed(2)}V) — clean/tighten negative clamp.`,
          summaryAm: ok
            ? `ንጹህ የGround ግንኙነት (${drop.toFixed(2)}V drop)።`
            : `ከፍተኛ የGround ቮልቴጅ መቀነስ (${drop.toFixed(2)}V) — የተርሚናሉን ክላምፕ ያጽዱና ያጥብቁ።`,
          timestamp: now,
        };
      }

      if (componentId === 'thermostat_housing' || componentId === 'radiator') {
        const sensorV = telemetry.coolantTemp >= 105 ? 0.48 : 2.15;
        return {
          toolId,
          componentId,
          componentName,
          modeLabel: 'ECT Sensor Signal (5V Ref)',
          value: sensorV.toFixed(2),
          unit: 'V DC',
          specRange: '1.80–2.40V at 90°C (drops as temp rises)',
          status: telemetry.coolantTemp >= 105 ? 'fault' : 'pass',
          summaryEn:
            telemetry.coolantTemp >= 105
              ? `Low NTC sensor voltage (${sensorV}V) confirms hot coolant (${telemetry.coolantTemp}°C).`
              : `Normal coolant temperature sensor signal (${sensorV}V at ${telemetry.coolantTemp}°C).`,
          summaryAm:
            telemetry.coolantTemp >= 105
              ? `ዝቅተኛ የECT ሴንሰር ቮልቴጅ (${sensorV}V) ከፍተኛ ሙቀት (${telemetry.coolantTemp}°C) መኖሩን ያረጋግጣል።`
              : `የሙቀት ሴንሰር ሲግናል በትክክል (${sensorV}V / ${telemetry.coolantTemp}°C) ላይ ነው።`,
          timestamp: now,
        };
      }

      const refV = batDisconnected ? 0 : 12.42;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'DC Volts (20V⎓)',
        value: refV.toFixed(2),
        unit: 'V DC',
        specRange: '12.0–12.6V ignition feed',
        status: batDisconnected ? 'warning' : 'pass',
        summaryEn: batDisconnected
          ? '0.00V DC — Negative battery terminal is disconnected.'
          : `12V circuit reference present (${refV.toFixed(2)}V DC) at ${componentName}.`,
        summaryAm: batDisconnected
          ? '0.00V DC — የባትሪው Negative (-) ተርሚናል ተነቅሏል።'
          : `በ${componentName} ላይ ${refV.toFixed(2)}V DC የ12V ኃይል አለ።`,
        timestamp: now,
      };
    }

    if (multimeterMode === 'resistance') {
      if (componentId === 'ignition_coils') {
        const ohms = faultScenario === 'misfire_p0301' ? 3.9 : 0.85;
        return {
          toolId,
          componentId,
          componentName,
          modeLabel: 'Resistance (Ω)',
          value: ohms.toFixed(2),
          unit: 'Ω',
          specRange: '0.60–1.20 Ω primary winding',
          status: ohms <= 1.2 ? 'pass' : 'fault',
          summaryEn:
            ohms <= 1.2
              ? `Ignition coil primary resistance ${ohms} Ω is within spec.`
              : `High primary resistance (${ohms} Ω) in Coil 1 — replace faulty ignition coil.`,
          summaryAm:
            ohms <= 1.2
              ? `የIgnition Coil የመጀመሪያ ጠመዝማዛ Resistance (${ohms} Ω) ትክክል ነው።`
              : `በሲሊንደር 1 Ignition Coil ላይ ከፍተኛ Resistance (${ohms} Ω) ተገኝቷል — Coil ይቀይሩ።`,
          timestamp: now,
        };
      }
      if (componentId === 'spark_plugs') {
        const kohms = faultScenario === 'misfire_p0301' ? 42.5 : 4.8;
        return {
          toolId,
          componentId,
          componentName,
          modeLabel: 'Resistance (kΩ)',
          value: kohms.toFixed(1),
          unit: 'kΩ',
          specRange: '3.0–7.5 kΩ resistor plug',
          status: kohms <= 7.5 ? 'pass' : 'fault',
          summaryEn:
            kohms <= 7.5
              ? `Spark plug internal resistor (${kohms} kΩ) is healthy.`
              : `Carbon-fouled/open resistor (${kohms} kΩ) — replace spark plugs.`,
          summaryAm:
            kohms <= 7.5
              ? `የSpark Plug ውስጣዊ Resistance (${kohms} kΩ) ጤናማ ነው።`
              : `Spark Plug በካርቦን ተበላሽቷል (${kohms} kΩ) — አዲስ Spark Plug ያስገቡ።`,
          timestamp: now,
        };
      }
      const res = batDisconnected && componentId === 'battery_neg' ? 9999 : 0.12;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Resistance (Ω)',
        value: res > 999 ? 'OL' : res.toFixed(2),
        unit: res > 999 ? '' : 'Ω',
        specRange: '< 0.50 Ω ground / chassis bond',
        status: res > 999 ? 'fault' : 'pass',
        summaryEn:
          res > 999
            ? 'Open Loop (OL): Circuit disconnected.'
            : `Low resistance (${res.toFixed(2)} Ω) across ${componentName}.`,
        summaryAm:
          res > 999
            ? 'Open Loop (OL)፦ ዑደቱ ተቋርጧል።'
            : `በ${componentName} ላይ ዝቅተኛ Resistance (${res.toFixed(2)} Ω) አለ።`,
        timestamp: now,
      };
    }

    if (multimeterMode === 'continuity') {
      const hasContinuity = !(batDisconnected && (componentId === 'battery_neg' || componentId === 'battery'));
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Continuity (🔊)',
        value: hasContinuity ? '0.04 Ω' : 'OL',
        unit: hasContinuity ? 'BEEP ✓' : 'OPEN',
        specRange: '< 1.0 Ω audible continuity beep',
        status: hasContinuity ? 'pass' : 'fault',
        summaryEn: hasContinuity
          ? `Audible beep confirmed: Solid continuity through ${componentName}.`
          : 'No continuity (OL): Open circuit or disconnected terminal.',
        summaryAm: hasContinuity
          ? `ድምፅ (Beep) ተሰምቷል፦ በ${componentName} በኩል ሙሉ የኤሌክትሪክ መስመር (Continuity) አለ።`
          : 'መስመር የለም (OL)፦ ገመድ ተቋርጧል ወይም ተርሚናሉ ተነቅሏል።',
        timestamp: now,
      };
    }

    // charging_ripple
    const rippleMv = telemetry.rpm > 0 ? (faultScenario === 'weak_battery_p0562' ? 380 : 65) : 0;
    return {
      toolId,
      componentId,
      componentName,
      modeLabel: 'AC Ripple (mV)',
      value: String(rippleMv),
      unit: 'mV AC',
      specRange: '< 150 mV AC (diode bridge health)',
      status: rippleMv > 150 ? 'fault' : telemetry.rpm === 0 ? 'warning' : 'pass',
      summaryEn:
        telemetry.rpm === 0
          ? 'Start engine to test alternator diode AC ripple.'
          : rippleMv > 150
            ? `High AC ripple (${rippleMv} mV) indicates failing rectifier diode.`
            : `Clean DC charging (${rippleMv} mV ripple). Alternator diodes healthy.`,
      summaryAm:
        telemetry.rpm === 0
          ? 'የአልተርኔተር AC Ripple ለመለካት ሞተሩን ያስነሱ።'
          : rippleMv > 150
            ? `ከፍተኛ AC Ripple (${rippleMv} mV) — የአልተርኔተር ዳዮድ ችግር ያሳያል።`
            : `ንጹህ ቻርጅ (${rippleMv} mV ripple) — የአልተርኔተር ዳዮዶች ጤናማ ናቸው።`,
      timestamp: now,
    };
  }

  if (toolId === 'thickness_gauge') {
    if (componentId === 'brake_pads') {
      const mm =
        mechanical?.brakePadThicknessMm ??
        (faultScenario === 'worn_brakes' && !repairedComponents?.has('brake_pads') ? 2.1 : 11.0);
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Pad Vernier Caliper',
        value: mm.toFixed(1),
        unit: 'mm',
        specRange: 'Min limit: 3.0 mm (New: 11.0 mm)',
        status: mm < 3.0 ? 'fault' : 'pass',
        summaryEn:
          mm < 3.0
            ? `Critically worn friction pad (${mm.toFixed(1)} mm < 3.0 mm min) — replace brake pads immediately.`
            : `Brake pad lining thickness (${mm.toFixed(1)} mm) is healthy.`,
        summaryAm:
          mm < 3.0
            ? `የብሬክ ፓድ ውፍረት በጣም አልቋል (${mm.toFixed(1)} mm < 3.0 mm) — አዲስ ፓድ መቀየር አለበት።`
            : `የብሬክ ፓድ ውፍረት (${mm.toFixed(1)} mm) በጥሩ ሁኔታ ላይ ነው።`,
        timestamp: now,
      };
    }
    if (componentId === 'brake_rotor') {
      const rotorMm = mechanical?.brakeRotorThicknessMm ?? 24.6;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Rotor Micrometer',
        value: rotorMm.toFixed(1),
        unit: 'mm',
        specRange: 'Discard limit: 22.0 mm (New: 26.0 mm)',
        status: rotorMm < 22.0 ? 'fault' : 'pass',
        summaryEn: `Ventilated disc rotor thickness (${rotorMm.toFixed(1)} mm) is above the 22.0 mm discard limit.`,
        summaryAm: `የብሬክ ሮተር ውፍረት (${rotorMm.toFixed(1)} mm) ከዝቅተኛው 22.0 mm ገደብ በላይ ስለሆነ ደህና ነው።`,
        timestamp: now,
      };
    }
    if (componentId === 'spark_plugs') {
      const gap =
        mechanical?.sparkPlugGapMm ??
        (faultScenario === 'misfire_p0301' && !repairedComponents?.has('spark_plugs') ? 1.32 : 0.8);
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Spark Plug Feeler Gauge',
        value: gap.toFixed(2),
        unit: 'mm',
        specRange: '0.75 – 0.85 mm nominal gap',
        status: gap > 0.9 ? 'fault' : 'pass',
        summaryEn:
          gap > 0.9
            ? `Excessive electrode gap (${gap.toFixed(2)} mm) causes Cylinder 1 misfire.`
            : `Spark plug electrode gap (${gap.toFixed(2)} mm) is set to OEM spec.`,
        summaryAm:
          gap > 0.9
            ? `የSpark Plug ክፍተት (Gap) ሰፍቷል (${gap.toFixed(2)} mm) — Misfire ያስከትላል።`
            : `የSpark Plug ክፍተት (${gap.toFixed(2)} mm) በትክክለኛው መጠን ላይ ነው።`,
        timestamp: now,
      };
    }
    if (componentId === 'oil_dipstick') {
      const liters = mechanical?.oilLevelLiters ?? (faultScenario === 'low_oil' ? 2.8 : 4.2);
      const isDrained = mechanical?.oilDrained && !mechanical?.oilClean;
      const isLow = liters < 3.6;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Dipstick Level Check',
        value: isDrained ? 'EMPTY' : isLow ? 'LOW' : 'FULL',
        unit: `(${liters.toFixed(1)}L)`,
        specRange: '3.8 – 4.3L (MIN–MAX crosshatch)',
        status: isDrained || isLow ? 'fault' : 'pass',
        summaryEn: isDrained
          ? `Oil sump is drained (${liters.toFixed(1)}L) — torque drain plug to 35 Nm and refill 5W-30!`
          : isLow
            ? `Oil level low (${liters.toFixed(1)}L) and degraded — perform full oil & filter service.`
            : `Clean amber 5W-30 oil (${liters.toFixed(1)}L) sits right at the MAX mark.`,
        summaryAm: isDrained
          ? `የሞተር ዘይት ተፈስሷል (${liters.toFixed(1)}L) — Drain Plug በ35 Nm አጥብቀው አዲስ ዘይት ይሙሉ።`
          : isLow
            ? `የሞተር ዘይት መጠን ቀንሷል (${liters.toFixed(1)}L) — ዘይትና ፊልተር ይቀይሩ።`
            : `ንጹህ 5W-30 ዘይት (${liters.toFixed(1)}L) በMAX ምልክት ላይ ይገኛል።`,
        timestamp: now,
      };
    }
    if (componentId === 'air_filter' || componentId === 'air_filter_box') {
      const flowPct = mechanical?.airFilterFlowPct ?? 100;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Intake Airflow & Pleat Check',
        value: String(flowPct),
        unit: '% flow',
        specRange: '≥ 85% clean pleated intake airflow',
        status: flowPct < 80 ? 'fault' : 'pass',
        summaryEn:
          flowPct < 80
            ? `Clogged intake air filter (${flowPct}% airflow) restricts cylinder breathing.`
            : `Clean air filter element passing ${flowPct}% nominal airflow.`,
        summaryAm:
          flowPct < 80
            ? `የአየር ፊልተሩ በአቧራ ተዘግቷል (${flowPct}% ፍሰት) — አዲስ ፊልተር ያስገቡ።`
            : `ንጹህ የአየር ፊልተር (${flowPct}% ፍሰት) በትክክል እየሰራ ነው።`,
        timestamp: now,
      };
    }
    return {
      toolId,
      componentId,
      componentName,
      modeLabel: 'Caliper / Clearance Check',
      value: '0.25',
      unit: 'mm',
      specRange: '0.15–0.30 mm nominal clearance',
      status: 'pass',
      summaryEn: `Measured mechanical clearance on ${componentName} within tolerance.`,
      summaryAm: `በ${componentName} ላይ የተለካው ክፍተት (0.25 mm) በትክክለኛ ገደብ ውስጥ ነው።`,
      timestamp: now,
    };
  }

  if (toolId === 'compression_gauge') {
    if (componentId === 'oil_filter' || componentId === 'oil_drain_plug') {
      const psi = mechanical?.oilPressurePsi ?? telemetry.oilPressurePsi;
      const running = telemetry.rpm > 0;
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Oil Gallery Pressure',
        value: psi.toFixed(0),
        unit: 'PSI',
        specRange: '25–65 PSI running',
        status: !running ? 'warning' : psi < 22 ? 'fault' : 'pass',
        summaryEn: !running
          ? 'Engine OFF (0 PSI). Start engine to test oil pump & gallery pressure.'
          : psi < 22
            ? `Critically low oil pressure (${psi.toFixed(0)} PSI) — sump drained, low oil level, or clogged filter.`
            : `Healthy lubrication pressure (${psi.toFixed(0)} PSI).`,
        summaryAm: !running
          ? 'ሞተሩ ጠፍቷል (0 PSI) — የዘይት ግፊት ለመለካት ሞተሩን ያስነሱ።'
          : psi < 22
            ? `ዝቅተኛ የዘይት ግፊት (${psi.toFixed(0)} PSI) — የዘይት ፊልተር ተዘግቷል ወይም ዘይት አንሷል።`
            : `ጤናማ የዘይት ግፊት (${psi.toFixed(0)} PSI)።`,
        timestamp: now,
      };
    }
    if (componentId === 'radiator' || componentId === 'coolant_reservoir' || componentId === 'thermostat_housing') {
      const tempC = mechanical?.coolantTempC ?? telemetry.coolantTemp;
      const bar = mechanical?.coolingPressureBar ?? (tempC >= 105 ? 1.58 : 1.05);
      return {
        toolId,
        componentId,
        componentName,
        modeLabel: 'Cooling System Pressure',
        value: bar.toFixed(2),
        unit: 'bar',
        specRange: '0.90–1.20 bar cap relief rating',
        status: bar > 1.3 || tempC >= 105 ? 'fault' : 'pass',
        summaryEn:
          bar > 1.3 || tempC >= 105
            ? `High cooling pressure (${bar.toFixed(2)} bar at ${tempC}°C) — stuck thermostat or restricted coolant flow.`
            : `Normal cooling pressure (${bar.toFixed(2)} bar at ${tempC}°C), zero pressure drop.`,
        summaryAm:
          bar > 1.3 || tempC >= 105
            ? `ከፍተኛ የኮሊንግ ግፊት (${bar.toFixed(2)} bar / ${tempC}°C) — ቴርሞስታት እና የውሃ ዝውውር ያረጋግጡ።`
            : `መደበኛ የኮሊንግ ግፊት (${bar.toFixed(2)} bar / ${tempC}°C)።`,
        timestamp: now,
      };
    }
    const compArr =
      mechanical?.cylinderCompressionPsi ??
      [faultScenario === 'misfire_p0301' && !repairedComponents?.has('spark_plugs') ? 142 : 176, 178, 175, 177];
    const cyl1 = compArr[0];
    return {
      toolId,
      componentId,
      componentName,
      modeLabel: 'Cylinder Compression (1-4)',
      value: `${compArr[0]}/${compArr[1]}/${compArr[2]}/${compArr[3]}`,
      unit: 'PSI',
      specRange: '160–190 PSI (<10% variance across cylinders)',
      status: cyl1 < 155 ? 'warning' : 'pass',
      summaryEn:
        cyl1 < 155
          ? `Cylinder 1 slightly lower (${cyl1} PSI) due to carbon deposits / misfire.`
          : `All 4 cylinders balanced (${compArr.join('/')} PSI). Piston rings & valves sealing well.`,
      summaryAm:
        cyl1 < 155
          ? `ሲሊንደር 1 ትንሽ ዝቅ ብሏል (${cyl1} PSI) — በካርቦን/Misfire ምክንያት።`
          : `አራቱም ሲሊንደሮች እኩል ግፊት (${compArr.join('/')} PSI) አላቸው።`,
      timestamp: now,
    };
  }

  if (toolId === 'torque_wrench') {
    const torqueByPart: Partial<Record<ComponentId, string>> = {
      spark_plugs: '22.0',
      oil_drain_plug: '35.0',
      oil_filter: '18.0',
      wheel_fl: '110.0',
      brake_caliper: '34.0',
      valve_cover: '10.0',
      ignition_coils: '9.0',
    };
    const nm = torqueByPart[componentId] || '25.0';
    return {
      toolId,
      componentId,
      componentName,
      modeLabel: 'Calibrated Torque Readout',
      value: nm,
      unit: 'Nm',
      specRange: meta?.torqueSpec || `${nm} Nm OEM spec`,
      status: 'pass',
      summaryEn: `Torque wrench clicked cleanly at ${nm} Nm on ${componentName}.`,
      summaryAm: `Torque Wrench በ${componentName} ላይ በትክክል ${nm} Nm ጠቅ ብሎ አጥብቋል።`,
      timestamp: now,
    };
  }

  // OBD-II Scanner fallback summary
  const hasCodes = telemetry.dtcCodes.length > 0;
  return {
    toolId,
    componentId,
    componentName,
    modeLabel: 'OBD-II ECU Scan',
    value: hasCodes ? telemetry.dtcCodes.map((c) => c.code).join(', ') : 'NO DTC',
    unit: hasCodes ? 'FAULT' : 'READY',
    specRange: '0 Stored DTCs / All monitors OK',
    status: hasCodes ? 'fault' : 'pass',
    summaryEn: hasCodes
      ? `Active DTCs: ${telemetry.dtcCodes.map((c) => `${c.code} (${c.description})`).join(' | ')}`
      : 'ECU scan clean: 0 stored trouble codes.',
    summaryAm: hasCodes
      ? `የOBD-II ስህተት ኮዶች ተገኝተዋል፦ ${telemetry.dtcCodes.map((c) => c.code).join(', ')}`
      : 'የOBD-II ስካን ንጹህ ነው፦ ምንም የስህተት ኮድ የለም።',
    timestamp: now,
  };
}

