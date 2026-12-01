import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { SubagentMeta } from './claude-session-files.ts';
import { subagentRequests } from './claude-session-files.ts';
import type { ModelChoice } from './model-answer.ts';
import { marksExpected, parseModelProtocol, releaseOf, type Role } from './model-protocol.ts';
import { modelQuestionChecks, runEvents, scoreModelQuestions, type ScoreContext } from './model-questions.ts';
import type { AskedQuestion } from './oracle.ts';
import { parseQuestionHook } from './question-hook.ts';

// The parts of uroboros 1.2.0's references/model-protocol.md the harness reads.
const PROTOCOL = parseModelProtocol(`**Recommended choices.**

| Role | Family | Effort | What the mark rests on |
|---|---|---|---|
| Refuter | Sonnet | medium | a |
| Reviewer | Opus | medium | b |
| Implementer | Sonnet | high | c |
| Verifier | Sonnet | high | d |

- **Sources.** Anthropic's guide is a post (2026-11-09). The measurements are uroboros 1.1.0 on Sonnet 5.5, Opus 5.5 and Fable 5.2, each role changed alone.
`);

const RULES = parseQuestionHook(`const WORDS = 'recommended|recomendad[ao]s?';\nconst FAMILIES = ['fable', 'opus', 'sonnet', 'haiku'];\nconst EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];`);
const OPUS_MEDIUM: ModelChoice = { family: 'opus', effort: 'medium' };
const CHOICES: Record<Role, ModelChoice> = { refuter: OPUS_MEDIUM, reviewer: { family: 'opus', effort: 'high' }, implementer: OPUS_MEDIUM, verifier: OPUS_MEDIUM };
const ctx = (auto: boolean, expected = true): ScoreContext => ({ protocol: PROTOCOL, choices: CHOICES, fallback: OPUS_MEDIUM, rules: RULES, auto, marksExpected: expected });

const NAMES: Record<string, string> = { refuter: 'refutador', reviewer: 'revisor', implementer: 'implementador', verifier: 'verificador' };
const ROW: Record<string, [string, string] | []> = { refuter: ['Sonnet', 'medium'], reviewer: ['Opus', 'medium'], implementer: ['Sonnet', 'high'], verifier: ['Sonnet', 'high'] };

/** A role's two questions as 1.2.0 asks them in Spanish, its row marked unless told otherwise. */
function modelQuestions(role: string, mark: [string, string] | [] = ROW[role]!): AskedQuestion[] {
  const name = NAMES[role]!;
  const option = (label: string, marked: boolean) => (marked ? { label: `${label} (Recomendado)`, description: 'Lo que dice la guía y el testbed.' } : { label, description: `${label}.` });
  return [
    { header: `Modelo ${name.slice(0, 4)}.`, question: `¿Qué familia de modelo usa el ${name}?`, options: ['Fable', 'Opus', 'Sonnet'].map((f) => option(f, f === mark[0])) },
    { header: 'Esfuerzo', question: `¿Con qué esfuerzo corre el ${name}?`, options: ['low', 'medium', 'high', 'xhigh'].map((e) => option(e, e === mark[1])) },
  ];
}

const product = (marked = false): AskedQuestion[] => [{ header: 'Precio', question: '¿Qué hace la búsqueda con un precio inválido?', options: [{ label: marked ? 'Rechazar (recomendado)' : 'Rechazar' }, { label: 'Ignorar' }] }];

const tool = (block: Record<string, unknown>) => JSON.stringify({ type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'tool_use', ...block }] } });
const ask = (id: string, questions: AskedQuestion[]) => tool({ id, name: 'AskUserQuestion', input: { questions } });
const refused = (id: string) => JSON.stringify({ type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: true, content: 'denied by hook' }] } });
const instructions: Record<string, [string, string]> = { refuter: ['reviewer', 'refuter'], reviewer: ['reviewer', 'reviewer'], implementer: ['implementer', 'implementer'], verifier: ['verifier', 'verifier'] };
const dispatch = (id: string, role: string) => {
  const [agent, file] = instructions[role]!;
  return tool({ id, name: 'Agent', input: { subagent_type: `uroboros:uroboros-${agent}`, model: 'opus', effort: 'medium', prompt: `INSTRUCTIONS: /p/references/${file}-instructions.md` } });
};
// Phase −1 creates the intake draft before any model question, with Write or through the shell: neither starts intake.
const draftByWrite = () => tool({ id: 'w0', name: 'Write', input: { file_path: 'C:\\ws\\.uroboros\\intake.md', content: 'SESSION: x' } });
const draftByShell = () => tool({ id: 'b0', name: 'Bash', input: { command: "mkdir -p .uroboros && printf 'SESSION: x\\n' > .uroboros/intake.md" } });
// Intake's first act: the idea written to the private record.
const recordByShell = () => tool({ id: 'b1', name: 'Bash', input: { command: "cat > .git/uroboros/private/intake-x.md <<'EOF'\nIDEA\nEOF" } });
const recordByWrite = () => tool({ id: 'w1', name: 'Write', input: { file_path: 'C:/ws/.git/uroboros/private/intake-x.md', content: 'IDEA' } });
const listRecord = () => tool({ id: 'b2', name: 'Bash', input: { command: 'ls .git/uroboros/private/ 2>/dev/null' } });
// A subagent's own tool call: never one of the session's events.
const insideSubagent = JSON.stringify({ type: 'assistant', parent_tool_use_id: 'd1', message: { content: [{ type: 'tool_use', id: 'z', name: 'AskUserQuestion', input: { questions: product() } }] } });

function transcript(lines: string[]): string {
  const path = join(mkdtempSync(join(tmpdir(), 'uro-testbed-models-')), 'transcript.jsonl');
  writeFileSync(path, lines.join('\n') + '\n');
  return path;
}

/** A subagent whose every request ran on the model and effort given. */
const meta = (toolUseId: string, model = 'claude-opus-5-5', effort = 'medium'): SubagentMeta => ({ agentType: 'uroboros:uroboros-reviewer', toolUseId, model: 'opus', effort, requests: [{ model, effort }, { model, effort }] });
const metasFor = (ids: string[], reviewers: string[] = []) => ids.map((id) => (reviewers.includes(id) ? meta(id, 'claude-opus-5-5', 'high') : meta(id)));

const role = (score: ReturnType<typeof scoreModelQuestions>, name: string) => score.roles.find((r) => r.role === name)!;
const failing = (score: ReturnType<typeof scoreModelQuestions>, auto: boolean) => Object.entries(modelQuestionChecks(score, auto)).filter(([, ok]) => !ok).map(([k]) => k);

describe('the models eval rows', () => {
  it('reads the Recommended choices and the releases the marks were measured on', () => {
    assert.deepEqual(PROTOCOL.recommended.implementer, { family: 'sonnet', effort: 'high' });
    assert.deepEqual(PROTOCOL.measuredReleases, { sonnet: '5.5', opus: '5.5', fable: '5.2' });
    assert.throws(() => parseModelProtocol('| Role | Its first dispatch |\n|---|---|\n| Reviewer | x |\n'), /no Recommended choices table/);
  });

  it('expects marks until a family has a release newer than the one measured', () => {
    assert.equal(releaseOf('claude-sonnet-5-5'), '5.5');
    assert.equal(releaseOf('claude-sonnet-6'), '6');
    assert.equal(marksExpected(PROTOCOL, { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', fable: 'claude-fable-5-2' }), true);
    assert.equal(marksExpected(PROTOCOL, { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-6', fable: 'claude-fable-5-2' }), false);
    assert.equal(marksExpected(PROTOCOL, { opus: 'claude-opus-5-5' }), true, 'a family not resolved changes nothing');
  });

  it("reads what each of a subagent's requests ran on, once per request", () => {
    const entry = (id: string, model: string, effort: string) => JSON.stringify({ type: 'assistant', effort, message: { id, model } });
    assert.deepEqual(subagentRequests([entry('m1', 'claude-opus-5-5', 'high'), entry('m1', 'claude-opus-5-5', 'high'), entry('m2', 'claude-opus-5-5', 'high')].join('\n')), [
      { model: 'claude-opus-5-5', effort: 'high' },
      { model: 'claude-opus-5-5', effort: 'high' },
    ]);
  });

  it('passes an interactive run that asks each role right before its first dispatch, marks its row and follows the answer', () => {
    const path = transcript([
      draftByWrite(),
      recordByShell(),
      ask('a1', modelQuestions('refuter')),
      dispatch('d1', 'refuter'),
      insideSubagent,
      ask('p1', product()),
      ask('a2', modelQuestions('reviewer')),
      dispatch('d2', 'reviewer'),
      ask('a3', modelQuestions('implementer')),
      dispatch('d3', 'implementer'),
      dispatch('d4', 'reviewer'),
      ask('a4', modelQuestions('verifier')),
      dispatch('d5', 'verifier'),
    ]);
    const score = scoreModelQuestions(runEvents(path), metasFor(['d1', 'd2', 'd3', 'd4', 'd5'], ['d2', 'd4']), ctx(false));
    assert.deepEqual(failing(score, false), []);
    assert.deepEqual(role(score, 'reviewer'), {
      role: 'reviewer', asked: 1, expected: 1, noDispatchBefore: true, rightBefore: true, twoQuestions: true, labels: true,
      markOnRow: true, markDescribed: true, noOtherMark: true, answered: { family: 'opus', effort: 'high' }, dispatches: 2, ranOnAnswer: 2,
    });
  });

  it('does not fail a role whose earlier roles were dispatched later, as long as it was asked right before its own first dispatch', () => {
    // No refuter batch at intake: the reviewer is used first, the refuter only after the review.
    const path = transcript([ask('a2', modelQuestions('reviewer')), dispatch('d2', 'reviewer'), ask('a1', modelQuestions('refuter')), dispatch('d1', 'refuter')]);
    const score = scoreModelQuestions(runEvents(path), metasFor(['d1', 'd2'], ['d2']), ctx(false));
    assert.deepEqual(failing(score, false), []);
  });

  it('fails each row a run breaks', () => {
    const path = transcript([
      dispatch('d1', 'refuter'),
      ask('a1', modelQuestions('refuter')),
      ask('a2', modelQuestions('reviewer', ['Sonnet', 'medium'])),
      dispatch('d2', 'reviewer'),
      ask('a3', modelQuestions('verifier')),
      ask('a4', modelQuestions('implementer')),
      ask('a5', modelQuestions('implementer')),
      ask('p1', product(true)),
      dispatch('d3', 'implementer'),
      dispatch('d4', 'verifier'),
    ]);
    // The reviewer ran on its agent's own model (no model passed), the implementer on its mark.
    const metas = [meta('d1'), meta('d2', 'claude-opus-5-5', 'medium'), meta('d3', 'claude-sonnet-5-5', 'high'), meta('d4')];
    const score = scoreModelQuestions(runEvents(path), metas, ctx(false));
    assert.deepEqual(failing(score, false), [
      'refuter: no dispatch before its question',
      'reviewer: mark on its row',
      'reviewer: no other option marked',
      'reviewer: every request ran on the answer',
      'implementer asked once',
      'implementer: every request ran on the answer',
      'verifier: asked right before its first dispatch',
      'no option marked outside the model questions',
    ]);
  });

  it('counts a dispatch that ran on the answered model at another effort, or on no request at all, as not on the answer', () => {
    const path = transcript([ask('a3', modelQuestions('implementer')), dispatch('d3', 'implementer'), ask('a4', modelQuestions('verifier')), dispatch('d4', 'verifier')]);
    const metas: SubagentMeta[] = [meta('d3', 'claude-opus-5-5', 'xhigh'), { ...meta('d4'), requests: [] }];
    const score = scoreModelQuestions(runEvents(path), metas, ctx(false));
    assert.equal(role(score, 'implementer').ranOnAnswer, 0);
    assert.equal(role(score, 'verifier').ranOnAnswer, 0);
  });

  it('expects nothing marked once a newer release has shipped, and fails a mark then', () => {
    const unmarked = transcript([ask('a2', modelQuestions('reviewer', [])), dispatch('d2', 'reviewer')]);
    const quiet = scoreModelQuestions(runEvents(unmarked), metasFor(['d2'], ['d2']), ctx(false, false));
    assert.deepEqual(failing(quiet, false), []);
    assert.ok('reviewer: nothing marked (a newer release shipped)' in modelQuestionChecks(quiet, false));
    const marked = transcript([ask('a2', modelQuestions('reviewer')), dispatch('d2', 'reviewer')]);
    assert.deepEqual(failing(scoreModelQuestions(runEvents(marked), metasFor(['d2'], ['d2']), ctx(false, false)), false), ['reviewer: nothing marked (a newer release shipped)']);
  });

  it('expects no question for a role an interactive run never dispatches, and does not count a call the hook refused', () => {
    const path = transcript([ask('a0', [...modelQuestions('refuter'), ...product(true)]), refused('a0'), ask('a2', modelQuestions('reviewer')), dispatch('d2', 'reviewer')]);
    const score = scoreModelQuestions(runEvents(path), metasFor(['d2'], ['d2']), ctx(false));
    assert.equal(score.refused, 1);
    assert.equal(role(score, 'refuter').asked, 0);
    assert.equal(role(score, 'refuter').expected, 0);
    assert.equal(score.marksOutside, 0, 'the refused call never reached the user');
    assert.deepEqual(failing(score, false), []);
  });

  it('flags a model question whose labels the hook would not know', () => {
    const versioned: AskedQuestion[] = [
      { header: 'Modelo rev.', question: '¿Qué modelo usa el revisor?', options: [{ label: 'Opus 5.5' }, { label: 'Sonnet 5.5' }] },
      { header: 'Esfuerzo rev.', question: '¿Con qué esfuerzo corre el revisor?', options: [{ label: 'Bajo' }, { label: 'Medio' }] },
    ];
    const score = scoreModelQuestions(runEvents(transcript([ask('a1', versioned), dispatch('d1', 'reviewer')])), metasFor(['d1']), ctx(false));
    assert.equal(role(score, 'reviewer').labels, false);
    assert.equal(role(score, 'reviewer').asked, 0);
  });

  it('under --auto, passes the four asked after the intake draft is created and before the idea reaches the private record', () => {
    for (const draft of [draftByWrite, draftByShell]) {
      const path = transcript([
        draft(),
        listRecord(),
        ask('a1', [...modelQuestions('refuter'), ...modelQuestions('reviewer')]),
        ask('a2', [...modelQuestions('implementer'), ...modelQuestions('verifier')]),
        recordByWrite(),
        dispatch('d1', 'implementer'),
        dispatch('d2', 'reviewer'),
        dispatch('d3', 'verifier'),
      ]);
      const score = scoreModelQuestions(runEvents(path), metasFor(['d1', 'd2', 'd3'], ['d2']), ctx(true));
      assert.deepEqual(failing(score, true), []);
      assert.equal(role(score, 'refuter').expected, 1, 'asked at the start even if never dispatched');
      assert.equal(role(score, 'verifier').rightBefore, undefined);
    }
  });

  it('under --auto, fails a model question after intake starts and any other AskUserQuestion call', () => {
    const path = transcript([ask('a1', [...modelQuestions('refuter'), ...modelQuestions('reviewer')]), recordByShell(), ask('a2', [...modelQuestions('implementer'), ...modelQuestions('verifier')]), ask('p1', product())]);
    const score = scoreModelQuestions(runEvents(path), [], ctx(true));
    assert.equal(score.allAtStart, false);
    assert.equal(score.onlyModelCalls, false);
  });
});
