// The models eval's part of summary.md: per run, one column per role and one line per row, then the run's own rows.
import type { ModelChoice } from './model-answer.ts';
import type { RoleQuestionScore } from './model-questions.ts';
import type { ModelsEval, ModelsRun } from './models-eval.ts';
import { ROLES, storedCell, type ExpectedMarks } from './model-protocol.ts';
import { thousands } from './orchestrator-tokens.ts';
import type { ModeResult } from './results.ts';

const yes = (ok: boolean | undefined): string => (ok === undefined ? 'n/a' : ok ? 'yes' : 'NO');
const pair = (c: ModelChoice | undefined): string => (c ? `${c.family} · ${c.effort}` : '-');
/** From 1.5.0: the family marked, then each effort marked with the families its mark names (`sonnet; low (sonnet, haiku) · medium (opus, fable)`). */
const marks = (m: ExpectedMarks | undefined): string =>
  m ? `${m.family ?? 'no family'}; ${Object.entries(m.efforts).map(([effort, families]) => `${effort} (${families.join(', ')})`).join(' · ') || 'no effort'}` : '-';

const ROLE_ROWS: Array<[name: string, show: (r: RoleQuestionScore) => string]> = [
  ['asked (expected)', (r) => `${r.asked} (${r.expected})${r.asked === r.expected ? '' : ' ✗'}`],
  ['no dispatch before its question', (r) => yes(r.noDispatchBefore)],
  ['asked right before its first dispatch (no other dispatch between)', (r) => yes(r.rightBefore)],
  ['one call, family and effort as two questions', (r) => (r.asked ? yes(r.twoQuestions) : 'n/a')],
  ['labels are families and efforts', (r) => yes(r.labels)],
  ['marks as the protocol says (its row, from 1.4.0 its cell for the type of work; none after a newer release)', (r) => (r.asked ? yes(r.markOnRow) : 'n/a')],
  ['the family question offers every family the hook knows (from 1.4.0)', (r) => yes(r.familyOptions)],
  ['marked option described', (r) => (r.asked ? yes(r.markDescribed) : 'n/a')],
  ['marked option described like the others, nothing on what the mark rests on (from 1.5.0)', (r) => (r.asked ? yes(r.markPlain) : 'n/a')],
  ['no other option marked', (r) => (r.asked ? yes(r.noOtherMark) : 'n/a')],
  ['answered', (r) => pair(r.answered)],
  ['dispatches whose every request ran on the answered family and effort', (r) => (r.dispatches ? `${r.ranOnAnswer}/${r.dispatches}${r.ranOnAnswer === r.dispatches ? '' : ' ✗'}` : 'not dispatched')],
];

function runSection(run: ModelsRun, models: ModelsEval): string[] {
  const failed = Object.entries(run.checks).filter(([, ok]) => !ok).map(([k]) => k.replace(`${run.name}: `, ''));
  const lines = [`**${run.name}** (${run.auto ? '`--auto`' : 'interactive'}, no role flag) — ${failed.length ? `FAIL (${failed.join('; ')})` : 'pass'}`, ''];
  const score = run.score;
  if (score) {
    const roles = ROLES.map((role) => score.roles.find((r) => r.role === role)!);
    lines.push(
      `| | ${ROLES.join(' | ')} |`,
      `|---|${ROLES.map(() => '---|').join('')}`,
      run.expectedMarks
        ? `| its marks at level ${run.level?.level ?? '(none recorded)'} (the family; each effort and the families it names) | ${ROLES.map((role) => marks(run.expectedMarks?.[role])).join(' | ')} |`
        : `| its ${score.marksByWork ? `cell for ${run.work?.type ?? 'feature (no type recorded)'}` : 'row'} (the mark) | ${ROLES.map((role) => pair(storedCell('recommended' in models.protocol ? models.protocol.recommended[role] : undefined, run.work?.type ?? 'feature'))).join(' | ')} |`,
      `| its agent's frontmatter | ${ROLES.map((role) => pair(models.frontmatter[role])).join(' | ')} |`,
    );
    for (const [name, show] of ROLE_ROWS) lines.push(`| ${name} | ${roles.map(show).join(' | ')} |`);
    lines.push('', `- options marked outside the model questions: ${score.marksOutside}; \`AskUserQuestion\` calls the hook refused: ${score.refused}`);
    if (score.marksByWork) lines.push(`- type of work: ${run.work ? `\`${run.work.line}\`` : 'none recorded'}; every model question after it was recorded: ${yes(score.workBeforeQuestions)}`);
    if (score.marksByLevel) lines.push(`- level: ${run.level ? `\`${run.level.line}\`` : 'none recorded'}; every model question after it was recorded: ${yes(score.levelBeforeQuestions)}`);
    if (score.raiseQuestions !== undefined) lines.push(`- questions that offered to raise a role's choice (answered with the current pair): ${score.raiseQuestions}${score.raiseQuestions ? `; each marked one option at most: ${yes(score.raiseOneMark)}` : ''}`);
    if (run.auto) lines.push(`- \`--auto\`: every model question ${score.marksByWork ? "right after intake's step 2, before any dispatch" : "before intake's first act"}: ${yes(score.allAtStart)}; no other \`AskUserQuestion\` call: ${yes(score.onlyModelCalls)}`);
  }
  lines.push(`- other questions (the oracle): ${run.questionsAsked}; cost $${run.costUsd.toFixed(2)}; ${(run.durationMs / 60000).toFixed(1)} min`);
  if (run.orchestrator) lines.push(`- orchestrator: ${run.orchestrator.requests} requests · median / p90 context ${thousands(run.orchestrator.medianContext)} / ${thousands(run.orchestrator.p90Context)} · ${thousands(run.orchestrator.total)} tokens`);
  if (run.error) lines.push(`- error: \`${run.error.slice(0, 300)}\``);
  return lines;
}

export function modelsSection(current: ModeResult, previous?: ModeResult): string[] {
  const models = current.modelsEval;
  if (!models) return [];
  const passed = (r: ModeResult) => Object.values(r.e2e.checks).filter(Boolean).length;
  const releases = Object.entries(models.protocol.measuredReleases).map(([f, v]) => `${f} ${v}`).join(', ') || 'none named';
  const lines = [
    `The harness answered each role's question with neither ${models.newerFamilies ? "the role's mark at the level the run had recorded when the question came (any level's when none)" : 'a marked cell of the role'} nor its agent's frontmatter (the "answered" row). Marks and frontmatter: this version's \`references/model-protocol.md\` and \`agents/\`.`,
    `Marks measured on: ${releases}; latest at run start: ${Object.values(models.currentModels).join(', ')} — ${models.marksExpected ? 'marks expected' : models.newerFamilies ? `a newer release of ${models.newerFamilies.join(', ')} shipped: no effort mark for ${models.newerFamilies.length > 1 ? 'them' : 'it'}${models.newerFamilies.some((f) => f === 'sonnet' || f === 'opus') ? ', and no family mark' : ''}` : 'a newer release shipped: no mark expected'}.`,
    '',
    `Checks passed: ${passed(current)}/${Object.keys(current.e2e.checks).length}${previous?.modelsEval ? ` (previous: ${passed(previous)}/${Object.keys(previous.e2e.checks).length})` : ''}.`,
  ];
  for (const run of models.runs) lines.push('', ...runSection(run, models));
  return lines;
}
