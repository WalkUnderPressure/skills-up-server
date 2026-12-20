import type { CookieSameSite } from '../types/cookie';

const DEFAULT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const TIME_UNIT_MULTIPLIERS: Record<string, number> = {
    d: 24 * 60 * 60 * 1000,
    h: 60 * 60 * 1000,
    m: 60 * 1000,
};

export function parseJwtExpiresInToMs(expiresIn: string): number {
    const match = expiresIn.match(/^(\d+)([dhm]?)$/);
    if (!match) return DEFAULT_MAX_AGE_MS;

    const value = parseInt(match[1], 10);
    const unit = match[2] || 'd';
    const multiplier = TIME_UNIT_MULTIPLIERS[unit] ?? TIME_UNIT_MULTIPLIERS.d;

    return value * multiplier;
}

export function getCookieMaxAgeMs(): number {
    return parseJwtExpiresInToMs(process.env.JWT_EXPIRES_IN ?? '7d');
}

export function isCookieSecureEnabled(): boolean {
    return process.env.COOKIE_SECURE?.toLowerCase() === 'true';
}

export function getSameSite(): CookieSameSite {
    return (process.env.COOKIE_SAME_SITE ?? 'lax') as CookieSameSite;
}