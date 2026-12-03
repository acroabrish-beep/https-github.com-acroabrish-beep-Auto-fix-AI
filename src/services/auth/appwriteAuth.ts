import {
  account,
  ID,
  isAppwriteConfigured,
  isLocalFallbackActive,
  activateLocalFallback,
} from '../../lib/appwrite';
import { localAccount } from '../../lib/localStore';
import { isNetworkError } from '../../lib/isNetworkError';
import { Models } from 'appwrite';

export const appwriteAuth = {
  async register(email: string, pass: string, name: string) {
    try {
      return await account.create(ID.unique(), email, pass, name);
    } catch (error: any) {
      if (isAppwriteConfigured && !isLocalFallbackActive() && isNetworkError(error)) {
        console.warn('[auth] Appwrite unreachable during register; using local offline store.');
        activateLocalFallback();
        return await localAccount.create(ID.unique(), email, pass, name);
      }
      const wrapped = new Error(error?.message || 'Registration failed') as Error & { code?: number };
      if (typeof error?.code === 'number') wrapped.code = error.code;
      if (error?.name === 'TypeError') wrapped.name = 'TypeError';
      throw wrapped;
    }
  },

  async login(email: string, pass: string) {
    try {
      return await account.createEmailPasswordSession(email, pass);
    } catch (error: any) {
      if (isAppwriteConfigured && !isLocalFallbackActive() && isNetworkError(error)) {
        try {
          const localSession = await localAccount.createEmailPasswordSession(email, pass);
          activateLocalFallback();
          console.warn('[auth] Appwrite unreachable from this origin; signed in via local offline store.');
          return localSession;
        } catch {
          const netErr = new TypeError(
            error?.message || 'Failed to fetch authentication server'
          );
          throw netErr;
        }
      }
      const wrapped = new Error(error?.message || 'Login failed') as Error & { code?: number };
      if (typeof error?.code === 'number') wrapped.code = error.code;
      if (error?.name === 'TypeError') wrapped.name = 'TypeError';
      throw wrapped;
    }
  },

  async logout() {
    try {
      return await account.deleteSession('current');
    } catch (error: any) {
      if (isNetworkError(error)) {
        activateLocalFallback();
        return await localAccount.deleteSession('current');
      }
      throw new Error(error?.message || 'Logout failed');
    }
  },

  async getCurrentUser(): Promise<Models.User<Models.Preferences> | null> {
    try {
      return await account.get();
    } catch {
      return null;
    }
  },

  async getCurrentSession(): Promise<Models.Session | null> {
    try {
      return await account.getSession('current');
    } catch {
      return null;
    }
  },

  async resetPassword(email: string) {
    try {
      const redirectUrl = `${window.location.origin}/reset-password`;
      return await account.createRecovery(email, redirectUrl);
    } catch (error: any) {
      throw new Error(error?.message || 'Password reset request failed');
    }
  },
};
