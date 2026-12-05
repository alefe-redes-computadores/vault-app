/** Authentication 360: strict callback classification. Never log callback URLs. */
export function parseVaultAuthCallback(raw, webOrigin) {
  try {
    if (typeof raw !== 'string' || /[\u0000-\u0020\u007f]/.test(raw)) return null;
    // Android's bundled WebView URL implementation misclassifies authority/path
    // for non-HTTP custom schemes. Match the complete native authority and path
    // literally before parsing query/fragment; never normalize a hostile host.
    const native = /^vault:\/\/callback\/?(?:\?([^#]*))?(?:#([^#]*))?$/.exec(raw);
    let q, h;
    if (native) {
      q = new URLSearchParams(native[1] || '');
      h = new URLSearchParams(native[2] || '');
    } else {
      // Reject all non-exact native forms rather than passing them to a
      // platform-dependent URL parser. HTTP(S) continues using origin checks.
      if (/^vault:/i.test(raw)) return null;
      const url = new URL(raw);
      const web = !!webOrigin && url.origin === webOrigin &&
        (url.pathname === '/auth/callback' || url.pathname === '/auth/callback/');
      if (!web || url.username || url.password) return null;
      q = url.searchParams;
      h = new URLSearchParams(url.hash.slice(1));
    }
    const recovery = q.get('recovery') === '1';
    if (q.getAll('recovery').length > 1 || q.getAll('code').length > 1 ||
        q.getAll('sb_flow_id').length > 1 || q.has('access_token') ||
        q.has('refresh_token') || h.has('access_token') || h.has('refresh_token')) {
      return { recovery, kind: 'invalid' };
    }
    if (q.has('error') || q.has('error_code') || q.has('error_description') ||
        h.has('error') || h.has('error_code') || h.has('error_description')) {
      return { recovery, kind: 'invalid' };
    }
    const code = q.get('code');
    if (!code || code.length > 1024 || /\s/.test(code)) return { recovery, kind: 'invalid' };
    return { recovery, kind: 'code', code, flowId: q.get('sb_flow_id') || undefined };
  } catch { return null; }
}

export function passwordAssessment(password, confirmation) {
  const strength = !password ? 0 : password.length < 8 ? 1 :
    password.length >= 12 && /[a-z]/.test(password) && /[A-Z]/.test(password) &&
    /[0-9]/.test(password) && /[^a-zA-Z0-9]/.test(password) ? 3 : 2;
  return { strength, valid: password.length >= 8 && password === confirmation,
    mismatch: confirmation.length > 0 && password !== confirmation };
}

export const RECOVERY_INVALID = 'Este link não pôde ser validado. Pode ter expirado, já ter sido usado ou ter sido aberto em outro navegador. Solicite um novo link neste aparelho.';
export const RECOVERY_SENT = 'Se houver uma conta elegível para este endereço, você receberá um e-mail com instruções. Abra o link neste mesmo aparelho e navegador.';
