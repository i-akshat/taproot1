import { describe, expect, it } from 'vitest';
import { cleanCauses, cleanJudgements } from '../../src/lib/safe.js';

const good = {
  hypothesis: 'h',
  confidence: 0.6,
  evidence_ids: ['G-0001'],
  what_would_disprove_it: 'd',
  critique: 'c',
};

describe('cleanCauses', () => {
  it('keeps a well-formed entry', () => {
    const out = cleanCauses({
      C01: {
        hypotheses: [good],
        prevention: {
          action: 'a',
          owner_role: 'o',
          deadline_days: 30,
          success_metric: 'm',
          expected_effect: 'e',
        },
        dropped_ids: 2,
      },
    });
    expect(out.C01.hypotheses[0].confidence).toBe(0.6);
    expect(out.C01.prevention.deadline_days).toBe(30);
    expect(out.C01.dropped_ids).toBe(2);
  });
  it('survives junk instead of throwing', () => {
    expect(cleanCauses(null)).toEqual({});
    expect(
      cleanCauses({ C01: null, C02: { hypotheses: 'x' }, C03: { hypotheses: [null, {}] } }),
    ).toEqual({});
  });
  it('clamps confidence, tolerates missing optional fields, filters bad ids', () => {
    const [h] = cleanCauses({
      C01: { hypotheses: [{ hypothesis: 'h', confidence: 7, evidence_ids: ['G-1', 5, ''] }] },
    }).C01.hypotheses;
    expect(h.confidence).toBe(1);
    expect(h.evidence_ids).toEqual(['G-1']);
    expect(h.critique).toBeNull();
  });
  it('a missing prevention block becomes null, not a crash', () => {
    expect(cleanCauses({ C01: { hypotheses: [good] } }).C01.prevention).toBeNull();
  });
});

describe('cleanJudgements', () => {
  it('keeps only entries with a boolean verdict', () => {
    const out = cleanJudgements({
      'G-1': { addressed: false, reason: 'r' },
      'G-2': { addressed: 'no' },
      'G-3': null,
      'G-4': { addressed: true },
    });
    expect(Object.keys(out)).toEqual(['G-1', 'G-4']);
    expect(out['G-4'].reason).toBe('no reason given');
  });
});
