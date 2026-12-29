export const TRIAL_STORAGE_KEY = 'zena_pro_trial_start';
export const ROLE_STORAGE_KEY = 'zena_user_role';
export const TRIAL_DURATION_DAYS = 5;
export const TRIAL_DURATION_MS = TRIAL_DURATION_DAYS * 86_400_000;
/**
 * Temporary testing flag: while true, free-tier Ask AI turn caps and the
 * 5-day Markets trial gate are lifted so current testers can explore freely.
 * Flip to false before public launch to restore FREE_DAILY_AI_CAP (3/day) and
 * the 5-day Markets trial. Server-side /api/ask rate limits remain active.
 */
export const OPEN_BETA_FREE_TRIALS = true;

export type UserRole = 'all' | 'exporter' | 'bank' | 'investor';

export const USER_ROLES: ReadonlyArray<{
  id: UserRole;
  labelEn: string;
  labelAm: string;
}> = [
  { id: 'all', labelEn: 'All', labelAm: 'ሁሉም' },
  { id: 'exporter', labelEn: 'Exporter / Importer', labelAm: 'ላኪ / አስመጪ' },
  { id: 'bank', labelEn: 'Bank / Fintech', labelAm: 'ባንክ / ፊንቴክ' },
  { id: 'investor', labelEn: 'Investor', labelAm: 'ባለሀብት' },
];

export interface TrialAccessState {
  hasStartedTrial: boolean;
  isTrialActive: boolean;
  isTrialExpired: boolean;
  trialDaysLeft: number;
  hasProAccess: boolean;
  trialEndMs: number | null;
}

export function isValidUserRole(raw: unknown): raw is UserRole {
  return raw === 'all' || raw === 'exporter' || raw === 'bank' || raw === 'investor';
}

export function computeTrialAccess(
  isPro: boolean,
  trialStartIso: string | null | undefined,
  nowMs = Date.now(),
): TrialAccessState {
  const startMs =
    typeof trialStartIso === 'string' && trialStartIso.trim().length > 0
      ? Date.parse(trialStartIso.trim())
      : Number.NaN;

  const hasStartedTrial = Number.isFinite(startMs) && startMs > 0;
  if (!hasStartedTrial) {
    return {
      hasStartedTrial: false,
      isTrialActive: false,
      isTrialExpired: false,
      trialDaysLeft: 0,
      hasProAccess: isPro,
      trialEndMs: null,
    };
  }

  const trialEndMs = startMs + TRIAL_DURATION_MS;
  const trialDaysLeft = Math.max(0, Math.ceil((trialEndMs - nowMs) / 86_400_000));
  const isTrialActive = nowMs < trialEndMs && trialDaysLeft > 0;
  const isTrialExpired = !isTrialActive;

  return {
    hasStartedTrial: true,
    isTrialActive,
    isTrialExpired,
    trialDaysLeft,
    hasProAccess: isPro || isTrialActive,
    trialEndMs,
  };
}

export function readTrialStart(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(TRIAL_STORAGE_KEY);
    return val && val.trim().length > 0 ? val.trim() : null;
  } catch {
    return null;
  }
}

export function writeTrialStart(iso: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TRIAL_STORAGE_KEY, iso);
  } catch {
    // Ignore storage denial in restricted WebViews.
  }
}

export function readUserRole(): UserRole {
  if (typeof window === 'undefined') return 'all';
  try {
    const val = window.localStorage.getItem(ROLE_STORAGE_KEY);
    return isValidUserRole(val) ? val : 'all';
  } catch {
    return 'all';
  }
}

export function writeUserRole(role: UserRole): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ROLE_STORAGE_KEY, role);
  } catch {
    // Ignore storage denial in restricted WebViews.
  }
}
