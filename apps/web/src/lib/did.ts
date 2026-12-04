export function did(): string {
  let v = '';
  try { v = localStorage.getItem('cadence.did') ?? ''; } catch { /* ignore */ }
  if (!v) {
    v = (crypto.randomUUID ? crypto.randomUUID() : 'did-' + Math.random().toString(36).slice(2) + Date.now().toString(36));
    try { localStorage.setItem('cadence.did', v); } catch { /* ignore */ }
  }
  return v;
}

export const didHeaders = () => ({ 'x-did': did() });
