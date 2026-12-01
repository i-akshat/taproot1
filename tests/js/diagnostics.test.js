import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildDistrictBrief } from '../../src/lib/briefing.js';
import { operationalDiagnosis, preventionPilot } from '../../src/lib/diagnostics.js';

const shippedAnalysis = JSON.parse(
  readFileSync(new URL('../../data/outputs/analysis.json', import.meta.url), 'utf8'),
);
const shippedComplaints = JSON.parse(
  readFileSync(new URL('../../data/raw.json', import.meta.url), 'utf8'),
).complaints;
const complaintsById = new Map(shippedComplaints.map((complaint) => [complaint.id, complaint]));

const cluster = (overrides = {}) => ({
  id: 'C01',
  label: 'Water supply · Ward 7',
  category: 'Water supply',
  ward: 7,
  dept: 'Water Supply',
  complaints: 10,
  open: 2,
  repeats: 4,
  repeat_rate: 0.4,
  false_closures: 3,
  bounced: 4,
  avg_transfers: 2.4,
  max_transfers: 5,
  pairs: [
    { closed: 'G-0001', refiled: 'G-0002' },
    { closed: 'G-0001', refiled: 'G-0003' },
  ],
  signals: {
    median_days_to_refile: 3,
    top_remark: { remark: 'Supply restored', share: 0.5 },
  },
  ...overrides,
});

const transferCases = [
  { id: 'G-0005', category: 'Water supply', ward: 7, transfers: 5 },
  { id: 'G-0002', category: 'Water supply', ward: 7, transfers: 5 },
  { id: 'G-0008', category: 'Water supply', ward: 7, transfers: 4 },
  { id: 'G-0009', category: 'Water supply', ward: 8, transfers: 8 },
  { id: 'G-0010', category: 'Road damage', ward: 7, transfers: 9 },
];

describe('operationalDiagnosis', () => {
  it('keeps closure and handoff leads linked to the matching case scope', () => {
    const leads = operationalDiagnosis(cluster(), transferCases);
    const closure = leads.find((lead) => lead.key === 'closure');
    const ownership = leads.find((lead) => lead.key === 'ownership');

    expect(leads[0].key).toBe('ownership');
    expect(closure.observation).toContain('37.5% of its 8 closed tickets');
    expect(closure.ids).toEqual(['G-0001', 'G-0002', 'G-0003']);
    expect(closure.verify).toContain('If restoration was verified');
    expect(ownership.ids).toEqual(['G-0002', 'G-0005', 'G-0008']);
    expect(ownership.ids).not.toContain('G-0009');
  });

  it('cites existing synthetic records in each cluster scope', () => {
    for (const item of shippedAnalysis.clusters) {
      for (const lead of operationalDiagnosis(item, shippedAnalysis.ping_pong_cases)) {
        for (const id of lead.ids) {
          const complaint = complaintsById.get(id);
          expect(complaint, `${item.id} ${lead.key} citation ${id}`).toBeDefined();
          expect(complaint.category).toBe(item.category);
          if (item.ward != null) expect(complaint.ward).toBe(item.ward);
        }
      }
    }
  });
});

describe('preventionPilot', () => {
  it('uses a single-owner pilot when handoffs exceed false closures', () => {
    const pilot = preventionPilot(cluster());
    expect(pilot.title).toBe('Single-owner routing pilot');
    expect(pilot.deadline).toBe(14);
    expect(pilot.baseline).toContain('4/10 complaints');
    expect(pilot.success).toContain('full 30-day observation window');
    expect(pilot.success).toContain('Report numerator and denominator');
    expect(pilot.guardrail).toContain('Do not reward lower ticket counts');
  });

  it('uses verified-resolution closure when closure signals tie handoffs', () => {
    const pilot = preventionPilot(cluster({ false_closures: 4, bounced: 4 }));
    expect(pilot.title).toBe('Verified-resolution closure pilot');
    expect(pilot.action).toContain('citizen confirmation before closure');
    expect(pilot.baselineNote).toContain('fully matured baseline');
  });
});

describe('buildDistrictBrief', () => {
  it('exports synthetic evidence, verification steps, and pilot safeguards', () => {
    const report = buildDistrictBrief({
      meta: { window: { start: '2026-09-01', end: '2026-11-29' } },
      summary: {
        complaints: 10,
        closed: 8,
        repeats: 4,
        repeat_rate: 0.4,
        false_closures: 3,
        false_closure_rate: 0.375,
        duplicates: 1,
        ping_pong: { bounced: 4, share: 0.4 },
      },
      clusters: [cluster()],
      ping_pong_cases: transferCases,
    });

    expect(report).toContain('Synthetic demonstration data; not a live government grievance feed.');
    expect(report).toContain(
      'They are investigation priorities, not confirmed causes or forecasts.',
    );
    expect(report).toContain('G-0001, G-0002, G-0003');
    expect(report).toContain('Verify or disprove');
    expect(report).toContain('full 30-day observation window');
    expect(report).toContain('Do not reward lower ticket counts');
  });
});
