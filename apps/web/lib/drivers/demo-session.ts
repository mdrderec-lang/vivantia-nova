/**
 * DEMO session + audit store — Phase 2, clearly labelled demo auth.
 *
 * There are NO Supabase credentials yet, so this is NOT real authentication:
 * selecting a role on /drivers/login stores a demo session in
 * sessionStorage. The shape deliberately mirrors what production will use —
 * Supabase Auth session + role claim (app_metadata.role / tenant_members
 * role enum from the Phase 1 migration) — so swapping `getDemoSession()`
 * for a Supabase `getSession()` + role lookup is the only change needed.
 * RBAC enforcement here is UI-only; production must re-check every
 * permission server-side (RLS + API), per Part 10/14.
 */
import type { SessionRole } from './driver-self';

export interface DemoSession {
  demo: true;
  /** Part 10 management role, or 'driver' (Phase 10 self-service). */
  role: SessionRole;
  /** Set only for driver self-service sessions: the one driver visible. */
  driverId?: string;
  email: string;
  signedInAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actorRole: SessionRole;
  actorEmail: string;
  module: string;
  entityId: string;
  action: string;
  detailAr: string;
  detailEn: string;
}

const SESSION_KEY = 'vn-drivers-demo-session';
const AUDIT_KEY = 'vn-drivers-demo-audit';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function getDemoSession(): DemoSession | null {
  const raw = storage()?.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DemoSession;
    return parsed.demo === true && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

export function setDemoSession(session: DemoSession): void {
  storage()?.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearDemoSession(): void {
  storage()?.removeItem(SESSION_KEY);
}

export function getAuditLog(): AuditEntry[] {
  const raw = storage()?.getItem(AUDIT_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as AuditEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendAudit(
  entry: Omit<AuditEntry, 'id' | 'timestamp'>,
): AuditEntry[] {
  const full: AuditEntry = {
    ...entry,
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  const next = [full, ...getAuditLog()].slice(0, 200);
  storage()?.setItem(AUDIT_KEY, JSON.stringify(next));
  return next;
}

/** Impure-clock helpers kept outside components (React purity lint). */
export function nowIso(): string {
  return new Date().toISOString();
}
export function todayIso(): string {
  return nowIso().slice(0, 10);
}
export function demoId(prefix: string): string {
  return `${prefix}-${Date.now()}`;
}
