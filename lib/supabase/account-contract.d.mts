export type VaultAuthCallback = { recovery: boolean; kind: 'invalid' } | { recovery: boolean; kind: 'code'; code: string; flowId?: string };
export function parseVaultAuthCallback(raw: string, webOrigin?: string): VaultAuthCallback | null;
export function passwordAssessment(password: string, confirmation: string): { strength: number; valid: boolean; mismatch: boolean };
export const RECOVERY_INVALID: string;
export const RECOVERY_SENT: string;

export const RECOVERY_CONTEXT: string;
export const PASSWORD_MISMATCH: string;
export const PASSWORD_UPDATED: string;
export const AUTH_OFFLINE: string;
export const AUTH_TECHNICAL: string;
export const LOGIN_CREDENTIALS: string;

export function validAccountEmail(value: string): boolean;
