import {db} from '@/lib/db';
import {MACRO02_AUTHORITY_TABLES} from '@/lib/dose-premium/authority-session';

/** Same domain as countMacro02Pending and countMacro02ActivePending. Use
 * the existing table index and preserve every owner, missing scope and
 * malformed envelope within the protected domain. Never use this query
 * for metadataPendingProtection, backup/restore or general reconciliation.
 * A failed index read rejects the authority check, never returns empty. */
export function readMacro02AuthorityQueue(){
 return db.syncQueue.where('table').anyOf([...MACRO02_AUTHORITY_TABLES]).toArray();
}
