import { randomBytes } from 'node:crypto';

export type TicketKind = 'audio' | 'video' | 'cover';

export interface UnlockMeta {
  strategy: string;
  provider: string;
  claimedQuality?: string;
  actualBr?: number;
}

export interface MediaTicket {
  id: string;
  kind: TicketKind;
  url: string;
  backupUrls: string[];
  headers: Record<string, string>;
  expectDurationMs: number;
  unlock: UnlockMeta | null;
  createdAt: number;
  expiresAt: number;
  uses: number;
  maxUses: number;
}

const TTL_MS = Number(process.env.MEDIA_TICKET_TTL ?? 600) * 1000;
const MAX_USES = Number(process.env.MEDIA_TICKET_MAX_USES ?? 500);
const store = new Map<string, MediaTicket>();

export interface MintInput {
  url: string;
  kind?: TicketKind;
  headers?: Record<string, string>;
  backupUrls?: string[];
  expectDurationMs?: number;
  unlock?: UnlockMeta | null;
  ttlMs?: number;
}

export function mintTicket(input: MintInput): MediaTicket {
  const id = randomBytes(17).toString('base64url');
  const now = Date.now();
  const ticket: MediaTicket = {
    id,
    kind: input.kind ?? 'audio',
    url: input.url,
    backupUrls: input.backupUrls ?? [],
    headers: input.headers ?? {},
    expectDurationMs: input.expectDurationMs ?? 0,
    unlock: input.unlock ?? null,
    createdAt: now,
    expiresAt: now + (input.ttlMs ?? TTL_MS),
    uses: 0,
    maxUses: MAX_USES,
  };
  store.set(id, ticket);
  return ticket;
}

export type TicketLookup =
  | { ok: true; ticket: MediaTicket }
  | { ok: false; reason: 'TICKET_INVALID' | 'TICKET_EXPIRED' | 'TICKET_EXHAUSTED' };

export function getTicket(id: string): TicketLookup {
  const t = store.get(id);
  if (!t) return { ok: false, reason: 'TICKET_INVALID' };
  if (Date.now() > t.expiresAt) { store.delete(id); return { ok: false, reason: 'TICKET_EXPIRED' }; }
  if (t.uses >= t.maxUses) { store.delete(id); return { ok: false, reason: 'TICKET_EXHAUSTED' }; }
  t.uses += 1;
  return { ok: true, ticket: t };
}

export function revokeTicket(id: string): void { store.delete(id); }
export function ticketCount(): number { return store.size; }

const sweeper = setInterval(() => {
  const now = Date.now();
  for (const [id, t] of store) if (now > t.expiresAt || t.uses >= t.maxUses) store.delete(id);
}, 60_000);
sweeper.unref?.();
