import { afterEach, describe, expect, it, vi } from 'vitest';

const mockCreateExecution = vi.fn();
const mockCreateJWT = vi.fn();

vi.stubEnv('VITE_APPWRITE_CHAT_FUNCTION_ID', 'chat-ai');

vi.mock('../../lib/appwrite', () => ({
  isAppwriteConfigured: true,
  isLocalFallbackActive: () => false,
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

  it('teaches strictly from uploaded instructor course material in English and Amharic', async () => {
    vi.stubEnv('VITE_APPWRITE_CHAT_FUNCTION_ID', 'chat-ai');
    const { generateChatReply } = await import('./chat');

    mockCreateJWT.mockResolvedValue({ jwt: 'mock-jwt' });
    mockCreateExecution.mockRejectedValue(new TypeError('Failed to fetch'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    const material = {
      title: 'Alternator Charging Diagnostics PDF',
      fileName: 'alternator_lesson.pdf',
      extractedText:
        'A healthy 12V automotive charging system measures 13.8V to 14.4V at idle. Voltage drop across the B+ alternator cable must remain under 0.2V.',
      workshopTaskId: 'charging-system-diag',
    };

    const amharicReply = await generateChatReply('Explain charging voltage at idle', undefined, {
      language: 'am',
      uploadedMaterial: material,
      strictDocumentOnly: true,
    });

    expect(amharicReply).toContain('Alternator Charging Diagnostics PDF');
    expect(amharicReply).toContain('13.8V');

    const offTopicReply = await generateChatReply('What is the recipe for chocolate cake?', undefined, {
      language: 'en',
      uploadedMaterial: material,
      strictDocumentOnly: true,
    });

    expect(offTopicReply.toLowerCase()).toContain('strict course file mode');
    expect(offTopicReply).toContain('Alternator Charging Diagnostics PDF');
  });
});
