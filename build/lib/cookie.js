"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseJwtExpiresInToMs = parseJwtExpiresInToMs;
exports.getCookieMaxAgeMs = getCookieMaxAgeMs;
exports.isCookieSecureEnabled = isCookieSecureEnabled;
exports.getSameSite = getSameSite;
const DEFAULT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const TIME_UNIT_MULTIPLIERS = {
    d: 24 * 60 * 60 * 1000,
    h: 60 * 60 * 1000,
    m: 60 * 1000,
};
function parseJwtExpiresInToMs(expiresIn) {
    var _a;
    const match = expiresIn.match(/^(\d+)([dhm]?)$/);
    if (!match)
        return DEFAULT_MAX_AGE_MS;
    const value = parseInt(match[1], 10);
    const unit = match[2] || 'd';
    const multiplier = (_a = TIME_UNIT_MULTIPLIERS[unit]) !== null && _a !== void 0 ? _a : TIME_UNIT_MULTIPLIERS.d;
    return value * multiplier;
}
function getCookieMaxAgeMs() {
    var _a;
    return parseJwtExpiresInToMs((_a = process.env.JWT_EXPIRES_IN) !== null && _a !== void 0 ? _a : '7d');
}
function isCookieSecureEnabled() {
    var _a;
    return ((_a = process.env.COOKIE_SECURE) === null || _a === void 0 ? void 0 : _a.toLowerCase()) === 'true';
}
function getSameSite() {
    var _a;
    return ((_a = process.env.COOKIE_SAME_SITE) !== null && _a !== void 0 ? _a : 'lax');
}
