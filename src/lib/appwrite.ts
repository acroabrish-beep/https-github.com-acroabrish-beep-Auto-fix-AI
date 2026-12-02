import { Client, Account, Databases, Storage, TablesDB, Query, ID } from 'appwrite';
import {
  localAccount,
  localDatabases,
  localTablesDB,
  localStorageService,
} from './localStore';

const endpoint = (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined)?.trim();
const projectId = (import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined)?.trim();
const databaseId = (import.meta.env.VITE_APPWRITE_DATABASE_ID as string | undefined)?.trim();
const chatCollectionId = import.meta.env.VITE_APPWRITE_COLLECTION_ID as string | undefined;

export const isAppwriteConfigured = Boolean(endpoint && projectId);

export const client = new Client();

if (endpoint) {
  client.setEndpoint(endpoint);
}
if (projectId) {
  client.setProject(projectId);
}

export const account = (isAppwriteConfigured ? new Account(client) : localAccount) as Account;
export const databases = (isAppwriteConfigured ? new Databases(client) : localDatabases) as Databases;
export const tablesDB = (isAppwriteConfigured ? new TablesDB(client) : localTablesDB) as TablesDB;
export const storage = (isAppwriteConfigured ? new Storage(client) : localStorageService) as unknown as Storage;

/** Database ID from the environment, with a fallback for local development. */
export const DATABASE_ID = databaseId || 'autofix-ai-db';

/** Collection that stores AI chat exchanges. */
export const CHAT_COLLECTION_ID = chatCollectionId || 'chat_history';

export { ID, Query };

/** Appwrite TablesDB table for individual automotive lab attempts. */
export const LAB_ATTEMPTS_TABLE_ID = '6b08396d0033f89c9fc8';
