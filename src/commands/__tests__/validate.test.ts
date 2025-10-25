import { describe, it, expect } from 'vitest';
import { validateCommand } from '../validate';

describe('validateCommand', () => {
  it('should be a function', () => {
    expect(typeof validateCommand).toBe('function');
  });

  it('should be exported from module', () => {
    expect(validateCommand).toBeDefined();
  });
});