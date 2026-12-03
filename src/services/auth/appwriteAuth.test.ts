import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreateEmailPasswordSession = vi.fn();
const mockActivateLocalFallback = vi.fn();
let mockFallbackActive = false;

vi.mock('../../lib/appwrite', () => ({
  isAppwriteConfigured: true,
  isLocalFallbackActive: () => mockFallbackActive,
  activateLocalFallback: () => {
    mockFallbackActive = true;
    mockActivateLocalFallback();
  },
  ID: { unique: () => 'unique-test-id' },
  account: {
    createEmailPasswordSession: (...args: unknown[]) => mockCreateEmailPasswordSession(...args),
    create: vi.fn(),
    deleteSession: vi.fn(),
    get: vi.fn(),
    getSession: vi.fn(),
    createRecovery: vi.fn(),
  },
}));

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

describe('appwriteAuth network fallback', () => {
  beforeEach(() => {
    mockFallbackActive = false;
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('falls back cleanly to localAccount for demo accounts when Appwrite throws Failed to fetch', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockCreateEmailPasswordSession.mockRejectedValue(new TypeError('Failed to fetch'));

    const { appwriteAuth } = await import('./appwriteAuth');
    const session = await appwriteAuth.login('student@autofix.ai', 'Password123!');

    expect(session.providerUid).toBe('student@autofix.ai');
    expect(mockActivateLocalFallback).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it('does not fall back when Appwrite rejects with 401 Invalid credentials', async () => {
    const authErr = Object.assign(new Error('Invalid credentials. Please check the email and password.'), {
      code: 401,
    });
    mockCreateEmailPasswordSession.mockRejectedValue(authErr);

    const { appwriteAuth } = await import('./appwriteAuth');
    await expect(appwriteAuth.login('student@autofix.ai', 'wrong-pass')).rejects.toThrow(
      'Invalid credentials'
    );
    expect(mockActivateLocalFallback).not.toHaveBeenCalled();
  });

  it('throws a network TypeError when Appwrite throws Failed to fetch and user is not in local store', async () => {
    mockCreateEmailPasswordSession.mockRejectedValue(new TypeError('Failed to fetch'));

    const { appwriteAuth } = await import('./appwriteAuth');
    const { isNetworkError } = await import('../../lib/isNetworkError');

    let caught: unknown;
    try {
      await appwriteAuth.login('unknown.remote@example.com', 'Secret123!');
    } catch (err) {
      caught = err;
    }

    expect(isNetworkError(caught)).toBe(true);
    expect(mockActivateLocalFallback).not.toHaveBeenCalled();
  });
});
