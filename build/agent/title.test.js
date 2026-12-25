"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const title_1 = require("./title");
describe('ensureImprovedTitlePrefix', () => {
    it('adds Improved once to a title that has not been improved', () => {
        expect((0, title_1.ensureImprovedTitlePrefix)('Safer cycling')).toBe('Improved: Safer cycling');
    });
    it('preserves a title which already starts with Improved', () => {
        expect((0, title_1.ensureImprovedTitlePrefix)('Improved: Safer cycling'))
            .toBe('Improved: Safer cycling');
        expect((0, title_1.ensureImprovedTitlePrefix)('Improved: Improved: Safer cycling'))
            .toBe('Improved: Improved: Safer cycling');
    });
    it('trims and limits titles while reserving space for the prefix', () => {
        const prefixed = (0, title_1.ensureImprovedTitlePrefix)(`  ${'x'.repeat(130)}  `);
        expect(prefixed).toHaveLength(120);
        expect(prefixed).toMatch(/^Improved: /);
    });
    it('uses a safe fallback for a blank title', () => {
        expect((0, title_1.ensureImprovedTitlePrefix)('  ')).toBe('Improved: Untitled Post');
    });
});
