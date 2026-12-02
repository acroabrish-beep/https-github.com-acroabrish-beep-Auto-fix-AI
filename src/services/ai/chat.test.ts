import { afterEach, describe, expect, it, vi } from 'vitest';

const mockCreateExecution = vi.fn();
const mockCreateJWT = vi.fn();

vi.stubEnv('VITE_APPWRITE_CHAT_FUNCTION_ID', 'chat-ai');

vi.mock('../../lib/appwrite', () => ({
  isAppwriteConfigured: true,
  client: {},
  account: {
    createJWT: (...args: unknown[]) => mockCreateJWT(...args),
  },
}));

vi.mock('appwrite', () => ({
  Functions: vi.fn().mockImplementation(() => ({
    createExecution: (...args: unknown[]) => mockCreateExecution(...args),
  })),
}));

describe('generateChatReply fallback resilience', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('falls back cleanly without console.error when Appwrite chat-ai throws Failed to fetch', async () => {
    vi.stubEnv('VITE_APPWRITE_CHAT_FUNCTION_ID', 'chat-ai');
    const { generateChatReply } = await import('./chat');

    mockCreateJWT.mockResolvedValue({ jwt: 'mock-jwt' });
    mockCreateExecution.mockRejectedValue(new TypeError('Failed to fetch'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const reply = await generateChatReply('Check battery resting voltage 12.6V', 'Teaching Language: English');

    expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    expect(typeof reply).toBe('string');
    expect(reply.length).toBeGreaterThan(15);
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).toHaveBeenCalled();

    errorSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
