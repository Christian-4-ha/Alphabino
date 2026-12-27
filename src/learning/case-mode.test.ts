import { describe, expect, it } from 'vitest';
import { caseModeOf, formsOf, toggled } from './case-mode';

describe('the forms of a letter to be seen', () => {
  it.each([['upper', ['G']], ['lower', ['g']], ['both', ['G', 'g']]] as const)('%s', (mode, forms) => {
    expect(formsOf('G', mode)).toEqual(forms);
  });
});

describe('switching a form on or off', () => {
  it.each([
    ['both', 'upper', 'lower'],
    ['both', 'lower', 'upper'],
    ['upper', 'lower', 'both'],
    ['lower', 'upper', 'both'],
  ] as const)('%s, after a tap on %s, is %s', (mode, form, after) => {
    expect(toggled(mode, form)).toBe(after);
  });

  it.each(['upper', 'lower'] as const)('%s stays on as the only one', (mode) => {
    expect(toggled(mode, mode)).toBeUndefined();
  });
});

describe('what is stored', () => {
  it.each(['upper', 'lower', 'both'])('%s stays as it is', (mode) => {
    expect(caseModeOf(mode)).toBe(mode);
  });

  it('knows the way of writing from version 1.0 that was mixed', () => {
    expect(caseModeOf('mixed')).toBe('both');
  });

  it.each(['constructor', '', undefined, null, 1, ['both']])('%j is nothing known', (stored) => {
    expect(caseModeOf(stored)).toBeUndefined();
  });
});
