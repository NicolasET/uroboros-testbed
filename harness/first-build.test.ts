// The copy of what an implementer built before any review: which subagent's return takes it, that it is taken once and
// whole, and that it is scored as the final code is. No model runs here.
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { HookInput } from '@anthropic-ai/claude-agent-sdk';
import { FIXTURE_DIR } from './config.ts';
import { builds, copyTree, dispatchedWith, keepFirstBuild, scoreFirstBuild } from './first-build.ts';
import { IMPLEMENT_DIR } from './implement-eval.ts';
import { scoreUnit } from './matrix-score.ts';
import type { UnitRun } from './matrix-unit.ts';

const IMPLEMENTER = 'uroboros:uroboros-implementer';
const BUILD = 'Read /plugin/references/implementer-instructions.md and follow it.';
const ACCEPTANCE = 'Read /plugin/references/acceptance-instructions.md and follow it.';
const temp = () => mkdtempSync(join(tmpdir(), 'first-build-'));

/** Returns a subagent to the hook as the SDK does, with its transcript on disk. */
async function stop(hooks: ReturnType<typeof keepFirstBuild>, agent_type: string, prompt: string): Promise<void> {
  const agent_transcript_path = join(temp(), 'agent.jsonl');
  writeFileSync(agent_transcript_path, `${JSON.stringify({ type: 'user', message: { role: 'user', content: prompt } })}\n`);
  await hooks.SubagentStop![0]!.hooks[0]!({ hook_event_name: 'SubagentStop', agent_type, agent_transcript_path } as HookInput, undefined, { signal: new AbortController().signal });
}

describe('the first build', () => {
  it('is an implementer’s that builds, not the acceptance tests’ nor another role’s', () => {
    assert.equal(builds(IMPLEMENTER, BUILD), true);
    assert.equal(builds(IMPLEMENTER, ACCEPTANCE), false);
    assert.equal(builds('uroboros:uroboros-reviewer', BUILD), false);
    // A build's prompt may name the acceptance tests further on.
    assert.equal(builds(IMPLEMENTER, `${BUILD}${' '.repeat(500)}${ACCEPTANCE}`), true);
  });

  it('reads the prompt from the subagent’s transcript, as text or as blocks', () => {
    const line = (content: unknown) => JSON.stringify({ type: 'user', message: { content } });
    assert.equal(dispatchedWith(`{"type":"system"}\n${line('one')}\n${line('two')}`), 'one');
    assert.equal(dispatchedWith(line([{ type: 'text', text: 'one' }])), 'one');
    assert.equal(dispatchedWith(''), '');
  });

  it('is copied once, when the first builder returns, without dependencies or git data', async () => {
    const workspace = temp();
    const dir = join(temp(), 'first-build');
    const hooks = keepFirstBuild(workspace, dir);
    for (const skipped of ['node_modules', '.git']) cpSync(join(FIXTURE_DIR, 'src'), join(workspace, skipped), { recursive: true });
    writeFileSync(join(workspace, 'a.ts'), 'tests only');
    await stop(hooks, IMPLEMENTER, ACCEPTANCE);
    assert.equal(existsSync(dir), false);
    writeFileSync(join(workspace, 'a.ts'), 'first');
    await stop(hooks, IMPLEMENTER, BUILD);
    writeFileSync(join(workspace, 'a.ts'), 'corrected');
    await stop(hooks, IMPLEMENTER, BUILD);
    assert.equal(readFileSync(join(dir, 'a.ts'), 'utf8'), 'first');
    assert.deepEqual([existsSync(join(dir, 'node_modules')), existsSync(join(dir, '.git')), existsSync(`${dir}.partial`)], [false, false, false]);
  });

  it('passes what the reference passes, though the final code was changed after it', async () => {
    const workspace = temp();
    cpSync(FIXTURE_DIR, workspace, { recursive: true });
    cpSync(join(IMPLEMENT_DIR, 'reference', 'src'), join(workspace, 'src'), { recursive: true });
    const dir = join(temp(), 'first-build');
    copyTree(workspace, dir);
    cpSync(join(FIXTURE_DIR, 'src'), join(workspace, 'src'), { recursive: true });
    const scored = await scoreFirstBuild(dir, workspace, join(IMPLEMENT_DIR, 'hidden-tests', 'orders.acceptance.test.ts'));
    assert.deepEqual([scored?.gateGreen, scored?.hidden.passed, scored?.hidden.total], [true, 14, 14]);
    assert.equal(await scoreFirstBuild(join(temp(), 'none'), workspace, ''), undefined);
  });
});

describe('an implementer’s score', () => {
  const run = (change: object) => ({ implement: { dispatches: 2, hidden: { passed: 14, total: 14, groups: {} }, firstBuild: { gateGreen: true, hidden: { passed: 11, total: 14, groups: {} } }, ...change } }) as unknown as UnitRun;
  const score = (change: object) => scoreUnit('implementer', 'implement', true, run({ gate: { test: true, typecheck: true, lint: true }, checks: {}, ...change }));

  it('is what its first build passes, whatever the end', () => {
    const s = score({})!;
    assert.deepEqual([s.hits, s.total], [11, 14]);
    assert.match(s.detail, /first build 11\/14, gate green · 2 dispatch/);
  });

  it('is nothing of every test when the tests could not load or the session broke before a build', () => {
    assert.deepEqual([score({ firstBuild: { gateGreen: false, hidden: { passed: 0, total: 0, groups: {} } } })!].map((s) => [s.hits, s.total]), [[0, 14]]);
    const broke = score({ firstBuild: undefined, error: 'timeout' })!;
    assert.deepEqual([broke.hits, broke.total], [0, 14]);
  });

  it('is left out, so it runs again, when a build returned and no copy was kept', () => {
    assert.equal(score({ firstBuild: undefined }), undefined);
  });
});
