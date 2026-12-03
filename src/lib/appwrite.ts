import { Client, Account, Databases, Storage, TablesDB, Query, ID } from 'appwrite';
import {
  localAccount,
  localDatabases,
  localTablesDB,
  localStorageService,
} from './localStore';
import { isNetworkError } from './isNetworkError';

const endpoint = (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined)?.trim();
const projectId = (import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined)?.trim();
const databaseId = (import.meta.env.VITE_APPWRITE_DATABASE_ID as string | undefined)?.trim();
const chatCollectionId = import.meta.env.VITE_APPWRITE_COLLECTION_ID as string | undefined;

export const isAppwriteConfigured = Boolean(endpoint && projectId);

const LOCAL_FALLBACK_SESSION_KEY = 'autofix_ai_local_fallback_active_v1';
let localFallbackActive = false;

try {
  if (typeof sessionStorage !== 'undefined') {
    localFallbackActive = sessionStorage.getItem(LOCAL_FALLBACK_SESSION_KEY) === '1';
  }
} catch {
  // Ignore storage restrictions
}

export function isLocalFallbackActive(): boolean {
  return !isAppwriteConfigured || localFallbackActive;
}

export function activateLocalFallback(): void {
  if (localFallbackActive) return;
  localFallbackActive = true;
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(LOCAL_FALLBACK_SESSION_KEY, '1');
    }
  } catch {
    // Ignore storage restrictions
  }
  console.warn('[Appwrite] Remote endpoint unreachable; switched session to offline local store.');
}

export const client = new Client();

if (endpoint) {
  client.setEndpoint(endpoint);
}
if (projectId) {
  client.setProject(projectId);
}

function createResilientProxy<T extends object>(
  remote: T | null,
  local: object,
  options: { skipNetworkFallbackMethods?: Set<string> } = {}
): T {
  const skipMethods = options.skipNetworkFallbackMethods;

  return new Proxy({} as T, {
    get(_target, prop) {
      const activeSource = (!remote || isLocalFallbackActive()) ? local : remote;
      const value = Reflect.get(activeSource as object, prop);

      if (typeof value !== 'function') {
        return value;
      }

      return (...args: unknown[]) => {
        if (!remote || isLocalFallbackActive()) {
          const localMethod = Reflect.get(local, prop);
          return typeof localMethod === 'function'
            ? Reflect.apply(localMethod, local, args)
            : undefined;
        }

        const remoteMethod = Reflect.get(remote, prop);
        if (typeof remoteMethod !== 'function') {
          return undefined;
        }

        const result = Reflect.apply(remoteMethod, remote, args);
        if (result && typeof (result as Promise<unknown>).then === 'function') {
          return (result as Promise<unknown>).catch((err: unknown) => {
            const propName = String(prop);
            if (isNetworkError(err) && !skipMethods?.has(propName)) {
              const localMethod = Reflect.get(local, prop);
              if (typeof localMethod === 'function') {
                activateLocalFallback();
                return Reflect.apply(localMethod, local, args);
              }
            }
            throw err;
          });
        }
        return result;
      };
    },
  });
}

const remoteAccount = isAppwriteConfigured ? new Account(client) : null;
const remoteDatabases = isAppwriteConfigured ? new Databases(client) : null;
const remoteTablesDB = isAppwriteConfigured ? new TablesDB(client) : null;
const remoteStorage = isAppwriteConfigured ? new Storage(client) : null;

export const account = createResilientProxy<Account>(remoteAccount, localAccount, {
  // Login & register fallback explicitly inside appwriteAuth so auth semantics stay strict
  skipNetworkFallbackMethods: new Set(['createEmailPasswordSession', 'create']),
});
export const databases = createResilientProxy<Databases>(remoteDatabases, localDatabases);
export const tablesDB = createResilientProxy<TablesDB>(remoteTablesDB, localTablesDB);
export const storage = createResilientProxy<Storage>(remoteStorage as unknown as Storage, localStorageService);

/** Database ID from the environment, with a fallback for local development. */
export const DATABASE_ID = databaseId || 'autofix-ai-db';

/** Collection that stores AI chat exchanges. */
export const CHAT_COLLECTION_ID = chatCollectionId || 'chat_history';

export { ID, Query };

/** Appwrite TablesDB table for individual automotive lab attempts. */
export const LAB_ATTEMPTS_TABLE_ID = '6b08396d0033f89c9fc8';
