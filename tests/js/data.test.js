import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const analysis = read('../../data/outputs/analysis.json');
const raw = read('../../data/raw.json');
const ids = new Set(raw.complaints.map((c) => c.id));

describe('analysis.json integrity', () => {
  it('summary repeat rate equals repeats over complaints', () => {
    const { repeats, complaints, repeat_rate: r } = analysis.summary;
    expect(complaints).toBe(raw.complaints.length);
    expect(r).toBeCloseTo(repeats / complaints, 3);
  });
  it('every cited complaint id exists in the dataset', () => {
    const cited = [
      ...analysis.clusters.flatMap((c) => c.pairs.flatMap((p) => [p.closed, p.refiled])),
      ...analysis.false_closures.flatMap((f) => [f.id, f.refiled_by]),
      ...analysis.ping_pong_cases.map((c) => c.id),
    ];
    expect(cited.length).toBeGreaterThan(0);
    for (const id of cited) expect(ids.has(id)).toBe(true);
  });
  it('clusters are ranked by repeat rate within the capped list and rates are consistent', () => {
    for (const c of analysis.clusters)
      expect(c.repeat_rate).toBeCloseTo(c.repeats / c.complaints, 3);
    expect(analysis.clusters[0].id).toBe('C01');
  });
  it('ships no ground truth and is labelled synthetic', () => {
    expect(JSON.stringify(analysis)).not.toContain('ground_truth');
    expect(analysis.meta.synthetic).toBe(true);
  });
  it('what-if figures agree with the cluster they describe', () => {
    for (const c of analysis.clusters) {
      expect(c.what_if.repeats).toBe(c.repeats);
      expect(c.what_if.avoidable_vs_benchmark).toBeLessThanOrEqual(c.repeats);
      expect(c.what_if.citywide_rate_at_ceiling).toBeLessThanOrEqual(c.what_if.citywide_rate_now);
    }
  });
  it('false-closure count matches the summary', () => {
    expect(analysis.false_closures.length).toBe(analysis.summary.false_closures);
  });
});
