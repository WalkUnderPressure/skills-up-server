"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureImprovedTitlePrefix = ensureImprovedTitlePrefix;
const IMPROVED_PREFIX = 'Improved: ';
const MAX_TITLE_LENGTH = 120;
const HAS_IMPROVED_PREFIX = /^Improved\s*:/i;
function ensureImprovedTitlePrefix(title) {
    const trimmed = title.trim();
    if (HAS_IMPROVED_PREFIX.test(trimmed)) {
        return trimmed.slice(0, MAX_TITLE_LENGTH);
    }
    const replacement = trimmed || 'Untitled Post';
    return `${IMPROVED_PREFIX}${replacement.slice(0, MAX_TITLE_LENGTH - IMPROVED_PREFIX.length)}`;
}
