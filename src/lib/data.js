import analysis from '../../data/outputs/analysis.json';
import { cleanCauses, cleanJudgements } from './safe.js';

const optional = import.meta.glob('../../data/outputs/{causes,closure_judgements}.json', {
  eager: true,
  import: 'default',
});

export { analysis };
export const causes = cleanCauses(optional['../../data/outputs/causes.json']);
export const judgements = cleanJudgements(optional['../../data/outputs/closure_judgements.json']);

let complaintIndex;

/** Raw complaint records load only when timelines, search, or a complaint dialog needs them. */
export function loadComplaints() {
  complaintIndex ??= import('../../data/raw.json')
    .then((module) => new Map(module.default.complaints.map((c) => [c.id, c])))
    .catch((error) => {
      complaintIndex = undefined;
      throw error;
    });
  return complaintIndex;
}
