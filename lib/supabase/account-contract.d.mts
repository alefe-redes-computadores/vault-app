export type VaultAuthCallback = { recovery: boolean; kind: 'invalid' } | { recovery: boolean; kind: 'code'; code: string; flowId?: string };
export function parseVaultAuthCallback(raw: string, webOrigin?: string): VaultAuthCallback | null;
export function passwordAssessment(password: string, confirmation: string): { strength: number; valid: boolean; mismatch: boolean };
export const RECOVERY_INVALID: string;
export const RECOVERY_SENT: string;
