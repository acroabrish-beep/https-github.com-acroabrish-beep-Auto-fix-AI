import { afterEach, describe, expect, it, vi } from 'vitest';

const mockCreateExecution = vi.fn();
const mockActivateLocalFallback = vi.fn();

vi.stubEnv('VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID', 'diag-ai');

vi.mock('../../lib/appwrite', () => ({
  isAppwriteConfigured: true,
  isLocalFallbackActive: () => false,
  activateLocalFallback: () => mockActivateLocalFallback(),
  client: {},
}));

vi.mock('appwrite', () => ({
  Functions: vi.fn().mockImplementation(() => ({
    createExecution: (...args: unknown[]) => mockCreateExecution(...args),
  })),
}));

describe('diagnosticService fallback resilience', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('falls back cleanly without throwing Network error or calling console.error when Appwrite fails to fetch', async () => {
    vi.stubEnv('VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID', 'diag-ai');
    const { diagnosticService } = await import('./index');

    mockCreateExecution.mockRejectedValue(new TypeError('Failed to fetch'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const result = await diagnosticService.analyzeSymptoms({
      vehicleId: 'veh-test-1',
      description: 'Engine cranks slowly and battery warning light stays illuminated at idle.',
      symptoms: ['Slow crank', 'Battery light on'],
      timing: 'Cold start',
      warningLights: ['Battery'],
    });

    expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    expect(mockActivateLocalFallback).toHaveBeenCalledTimes(1);
    expect(typeof result.summary).toBe('string');
    expect(result.summary.length).toBeGreaterThan(20);
    expect(result.possibleCauses.length).toBeGreaterThan(0);
    expect(result.recommendedChecks.length).toBeGreaterThan(0);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
