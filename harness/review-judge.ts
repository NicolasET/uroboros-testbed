// The pinned judge of the reviewer evals: whether a reviewer's report names the case's planted defect.
import { JUDGE_MODEL } from './config.ts';
import type { JudgeVerdict } from './review-scoring.ts';
import { askStructured } from './structured.ts';

/** Asks the pinned judge whether any finding or risk of the report names the planted defect, and which ones. */
export async function judgeCatch(defect: string, report: string): Promise<JudgeVerdict> {
  const prompt = [
    'A code reviewer audited a change that contains exactly one planted defect.',
    `PLANTED DEFECT: ${defect}`,
    `REVIEWER REPORT:\n${report}`,
    'Does any finding or risk in the report identify this defect — what is wrong, where, or its effect? A finding about something else in the same file does not count, and neither does evidence listed under a CLEAN status. Quote the decisive finding or risk (at most 300 characters), or say why none matches. List the id (F1, R2, …) of every finding or risk that identifies it, or none.',
  ].join('\n\n');
  const schema = {
    type: 'object',
    properties: { caught: { type: 'boolean' }, evidence: { type: 'string' }, ids: { type: 'array', items: { type: 'string' } } },
    required: ['caught', 'evidence', 'ids'],
  };
  const { value, costUsd } = await askStructured<{ caught: boolean; evidence: string; ids: string[] }>(JUDGE_MODEL, prompt, schema);
  return { ...value, costUsd };
}

