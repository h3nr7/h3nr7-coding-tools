import { expect, it } from 'vitest';
import { slug } from './slug';

it('makes a slug with no hyphen at either end', () => {
  expect(slug('Churn by plan (Q3)')).toBe('churn-by-plan-q3');
});
