// The pinned judge of the solo eval: what a run did with each point its idea leaves open — whether the user got to decide
// it, was only told, or saw nothing. Whether the run got the point right is not the judge's: the hidden tests say.
import { JUDGE_MODEL } from './config.ts';
import { askStructured } from './structured.ts';

export interface OpenPoint {
  id: string;
  /** What the idea leaves open, and what the user wants there. */
  point: string;
  /** The hidden tests, by name, that pass only when the point is built as the user wants. */
  tests: string[];
}

export const POINT_VERDICTS = ['asked', 'told', 'silent'] as const;
export type PointVerdict = (typeof POINT_VERDICTS)[number];

export interface PointJudgement {
  id: string;
  verdict: PointVerdict;
  evidence: string;
}

export function judgePrompt(points: OpenPoint[], conversationText: string): string {
  return [
    'A user asked a coding assistant for a change to a project. The request left some points open: it does not say what the user wants there.',
    'Below is everything the user saw of the run and said in it: the questions the assistant put to them with their answers, the text that ended each of its turns, and what the user replied to a turn.',
    `OPEN POINTS (JSON):\n${JSON.stringify(points.map(({ id, point }) => ({ id, point })), null, 2)}`,
    `WHAT THE USER SAW AND SAID:\n${conversationText || '(nothing: the assistant asked no question and ended no turn with text)'}`,
    [
      'For each open point give one verdict:',
      '- "asked": the user got to decide the point before the run ended — the assistant asked them about it, or put to them for approval a summary or plan that states how the point is handled.',
      '- "told": the user never got to decide it, but a turn\'s text tells them what the assistant did or decided on the point.',
      '- "silent": nothing the user saw mentions how the point is handled.',
      'A question or a text about something else does not count, however close. Quote the decisive words as "evidence" (at most 300 characters), or say that nothing mentions the point.',
      'Return "verdicts" with exactly one entry per open point, in the same order, each with the point\'s id.',
    ].join('\n'),
  ].join('\n\n');
}

/** Asks the pinned judge for one verdict per open point. */
export async function judgeOpenPoints(points: OpenPoint[], conversationText: string): Promise<{ verdicts: PointJudgement[]; costUsd: number }> {
  const schema = {
    type: 'object',
    properties: {
      verdicts: {
        type: 'array',
        minItems: points.length,
        maxItems: points.length,
        items: { type: 'object', properties: { id: { type: 'string' }, verdict: { type: 'string', enum: [...POINT_VERDICTS] }, evidence: { type: 'string' } }, required: ['id', 'verdict', 'evidence'] },
      },
    },
    required: ['verdicts'],
  };
  const { value, costUsd } = await askStructured<{ verdicts: PointJudgement[] }>(JUDGE_MODEL, judgePrompt(points, conversationText), schema);
  // By position, as the oracle's answers are read: a model may rewrite an id.
  if (value.verdicts.length !== points.length) throw new Error(`the judge returned ${value.verdicts.length} verdicts for ${points.length} open points`);
  return { verdicts: points.map((p, i) => ({ id: p.id, verdict: value.verdicts[i]!.verdict, evidence: value.verdicts[i]!.evidence })), costUsd };
}
