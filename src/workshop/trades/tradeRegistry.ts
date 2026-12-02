import type { TradeDefinition, TradeId } from './types';

export const TVET_TRADES: Record<TradeId, TradeDefinition> = {
  automotive: {
    id: 'automotive',
    name: 'Automotive Mechanics & Diagnostics',
    subtitle: '3D Vehicle Workshop, 4-Stroke Engine & OBD-II Emulator',
    status: 'active',
    description:
      'Interactive 3D vehicle disassembly, 4-stroke engine inspection, oil & filter service, brake & suspension maintenance, multimeter testing, and OBD-II fault diagnosis.',
    systemsCount: 9,
    practicalsCount: 8,
  },
  electrical: {
    id: 'electrical',
    name: 'Electrical Installation',
    subtitle: 'Domestic & Industrial Wiring Panels (Architecture Ready)',
    status: 'blueprint',
    description:
      'Modular slot for 3-phase distribution boards, circuit breakers, continuity testing, and earthing fault simulations.',
    systemsCount: 4,
    practicalsCount: 6,
  },
  plumbing: {
    id: 'plumbing',
    name: 'Plumbing & Pipefitting',
    subtitle: 'Hydronic Circuits, Valves & Pressure Testing (Architecture Ready)',
    status: 'blueprint',
    description:
      'Modular slot for manifold assemblies, copper/PPR joining, pressure gauges, and leak isolation.',
    systemsCount: 4,
    practicalsCount: 5,
  },
  welding: {
    id: 'welding',
    name: 'Welding & Fabrication',
    subtitle: 'SMAW/MIG Bead Simulation & Joint Inspection (Architecture Ready)',
    status: 'blueprint',
    description:
      'Modular slot for electrode angle, arc length, amperage calibration, and weld bead inspection.',
    systemsCount: 3,
    practicalsCount: 5,
  },
  machining: {
    id: 'machining',
    name: 'Machine Operation & CNC',
    subtitle: 'Lathe, Milling & Micrometer Metrology (Architecture Ready)',
    status: 'blueprint',
    description:
      'Modular slot for spindle speed selection, chuck safety checks, and precision tolerance measurement.',
    systemsCount: 4,
    practicalsCount: 6,
  },
};

export const TRADE_LIST: TradeDefinition[] = Object.values(TVET_TRADES);
