import { describe, expect, it } from 'vitest';
import { days, langTag, pct, rate, wardLabel } from '../../src/lib/format.js';

describe('format', () => {
  it('computes and formats repeat rates', () => {
    expect(rate(52, 106)).toBeCloseTo(0.4906, 4);
    expect(rate(1, 0)).toBe(0);
    expect(pct(0.4906)).toBe('49.1%');
  });
  it('labels wards and durations', () => {
    expect(wardLabel(null)).toBe('All wards');
    expect(wardLabel(7)).toBe('Ward 7');
    expect(days(null)).toBe('n/a');
    expect(days(1.84)).toBe('1.8 d');
  });
  it('tags Devanagari as hi, Roman Hindi as hi-Latn, English as en', () => {
    expect(langTag('पानी नहीं आ रहा', 'hindi')).toBe('hi');
    expect(langTag('paani nahi aa raha', 'hinglish')).toBe('hi-Latn');
    expect(langTag('No water supply', 'english')).toBe('en');
  });
});
