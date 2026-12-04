import type { Session } from '@supabase/supabase-js';
import type { db } from '../db';
import type { SyncQueueItem } from '../types';

type Config = { enabled: boolean; endpoint?: string; scope?: { authOrigin?: string; expectedAuthOrigin?: string; userId?: string; personId?: string } };

export function edgeFixtureEnabled(config: Config): boolean;
export function edgeFixtureScopeMatches(config: Config,userId: string,personId: string): boolean;
export function processEdgeFixture(
  database: typeof db,
  item: SyncQueueItem,
  userId: string,
  config: Config,
  getSession: () => Promise<Session | null>,
  fetcher?: typeof fetch,
): Promise<boolean>;
