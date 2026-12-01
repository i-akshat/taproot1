import { describe, expect, it } from 'vitest';
import { normalizeSearchQuery, searchComplaints } from '../../src/lib/search.js';

const complaints = [
  {
    id: 'G-0002',
    citizen_id: 'C-2',
    text: 'No water today',
    category: 'Water supply',
    ward: 7,
    dept_filed: 'Public Works',
    filed_at: '2026-09-12',
  },
  {
    id: 'G-0001',
    citizen_id: 'C-1',
    text: 'Street light is out',
    category: 'Lighting',
    ward: 7,
    dept_filed: 'Electrical',
    filed_at: '2026-09-10',
  },
  {
    id: 'G-0003',
    citizen_id: 'C-3',
    text: 'Water pipe leak',
    category: 'Water supply',
    ward: 2,
    dept_filed: 'Water Supply',
    filed_at: '2026-09-12',
  },
];

describe('searchComplaints', () => {
  it('returns no results for an empty or whitespace-only query', () => {
    expect(searchComplaints(complaints, '')).toEqual([]);
    expect(searchComplaints(complaints, '   ')).toEqual([]);
  });

  it('prioritizes an exact complaint ID and matches without regard to case', () => {
    const matches = searchComplaints(complaints, 'g-0001');
    expect(matches[0].complaint.id).toBe('G-0001');
    expect(matches[0].score).toBeGreaterThan(matches[1]?.score ?? 0);
  });

  it('requires every query term and searches across complaint fields', () => {
    expect(
      searchComplaints(complaints, 'water ward 7').map(({ complaint }) => complaint.id),
    ).toEqual(['G-0002']);
    expect(searchComplaints(complaints, 'water missing')).toEqual([]);
  });

  it('normalizes compatibility characters and whitespace', () => {
    expect(normalizeSearchQuery('\uFB01')).toBe('fi');
    expect(
      searchComplaints(complaints, '  ＷＡＴＥＲ   ＳＵＰＰＬＹ ').map(
        ({ complaint }) => complaint.id,
      ),
    ).toEqual(['G-0002', 'G-0003']);
  });

  it('breaks equal relevance ties by newest filing date, then complaint ID', () => {
    expect(searchComplaints(complaints, 'water').map(({ complaint }) => complaint.id)).toEqual([
      'G-0002',
      'G-0003',
    ]);
  });
});
