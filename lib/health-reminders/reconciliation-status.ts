// Report settlement, not delivery or clinical resolution. All three native
// schedulers keep their existing ownership and serialization.
export const HEALTH_REMINDER_ATTEMPT_EVENT="vault:health-reminders-attempted";
export const HEALTH_REMINDER_SUCCESS_EVENT="vault:health-reminders-reconciled";
export async function settleHealthReminderAttempt(tasks:readonly (()=>Promise<unknown>)[]):Promise<"settled"|"incomplete"> {
 const outcomes=await Promise.allSettled(tasks.map(task=>Promise.resolve().then(task)));
 return outcomes.every(result=>result.status==="fulfilled")?"settled":"incomplete";
}
