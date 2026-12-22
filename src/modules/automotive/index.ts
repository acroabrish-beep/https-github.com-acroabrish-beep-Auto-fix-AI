import type { TradeModuleManifest } from '../../core/types';
import { AUTOMOTIVE_PARTS } from './parts';
import { AUTOMOTIVE_TOOLS } from './tools';
import { AUTOMOTIVE_TASKS } from './tasks';

export const AUTOMOTIVE_MODULE: TradeModuleManifest = {
  id: 'automotive',
  nameEn: 'Automotive Technology',
  nameAm: 'አውቶሞቲቭ ቴክኖሎጂ',
  parts: AUTOMOTIVE_PARTS,
  tools: AUTOMOTIVE_TOOLS,
  tasks: AUTOMOTIVE_TASKS,
};

/**
 * Registry of trade modules. To add a new trade later (e.g., HVAC, Electrical),
 * add a folder under /src/modules/<trade>/ and register its manifest here.
 */
export const TRADE_MODULES: Record<string, TradeModuleManifest> = {
  automotive: AUTOMOTIVE_MODULE,
};
