import { ensureImprovedTitlePrefix } from './title';

describe('ensureImprovedTitlePrefix', () => {
  it('adds Improved once to a title that has not been improved', () => {
    expect(ensureImprovedTitlePrefix('Safer cycling')).toBe('Improved: Safer cycling');
  });

  it('preserves a title which already starts with Improved', () => {
    expect(ensureImprovedTitlePrefix('Improved: Safer cycling'))
      .toBe('Improved: Safer cycling');
    expect(ensureImprovedTitlePrefix('Improved: Improved: Safer cycling'))
      .toBe('Improved: Improved: Safer cycling');
  });

  it('trims and limits titles while reserving space for the prefix', () => {
    const prefixed = ensureImprovedTitlePrefix(`  ${'x'.repeat(130)}  `);
    expect(prefixed).toHaveLength(120);
    expect(prefixed).toMatch(/^Improved: /);
  });

  it('uses a safe fallback for a blank title', () => {
    expect(ensureImprovedTitlePrefix('  ')).toBe('Improved: Untitled Post');
  });
});
