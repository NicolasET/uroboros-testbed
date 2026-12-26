// One number per unit, so every role reads the same way in the store and the report: hits out of what there was to get
// right, and what a clean copy made up. The whole pipeline counts as one: everything or nothing. The implementer is scored
// by the hidden tests its first build passes, before any review; how the run ended is kept beside it.
import type { Mode } from './config.ts';
import { verdictFor } from './grid-verdict.ts';
import type { UnitRun, UnitScore } from './matrix-unit.ts';
import type { ModeResult } from './results.ts';
import type { VariantRole } from './role-variant.ts';

const single = (ok: boolean, detail: string): UnitScore => ({ hits: ok ? 1 : 0, total: 1, falsePositives: 0, detail });
const clean = (noisy: boolean, detail: string): UnitScore => ({ hits: 0, total: 0, falsePositives: noisy ? 1 : 0, detail });

const wholeRun = (role: VariantRole, mode: ModeResult): UnitScore => {
  const { lost, detail } = verdictFor(role, mode);
  return single(lost.length === 0, lost.length ? lost.join(' · ') : detail);
};

/** The score of what one run left; undefined when it left nothing to score. `planted`: the case holds a defect. */
export function scoreUnit(role: VariantRole, mode: Mode, planted: boolean, run: UnitRun): UnitScore | undefined {
  if (run.review) {
    const { status = 'no report', findings, risks, caught } = run.review;
    const said = `${status}, ${findings} finding(s), ${risks} risk(s)`;
    // The judge never answered on a report that raised something: that says nothing of the reviewer, so the run is not
    // scored and runs again. A report that raised nothing is a miss with or without a judge.
    if (planted && run.review.reported && caught === undefined && findings + risks > 0) return undefined;
    return planted ? single(caught === true, said) : clean(status !== 'CLEAN', said);
  }
  if (run.refute) {
    const { items } = run.refute;
    const hits = items.filter((i) => i.right).length;
    const wrong = items.filter((i) => !i.right).map((i) => `${i.id} ${i.truth}: ${i.outcome || 'no result'}`);
    return { hits, total: items.length, falsePositives: 0, detail: wrong.join(' · ') || 'every item right' };
  }
  if (run.verify) {
    const { reported, caught, strayFails, notRun } = run.verify;
    const said = reported ? `${strayFails} stray failure(s), ${notRun} not run` : 'no report';
    return planted ? single(caught === true, said) : clean(!reported || strayFails > 0, said);
  }
  if (run.implement) {
    const { firstBuild, hidden, error, dispatches } = run.implement;
    const m = { mode, implementEval: { version: 0, variants: [{ name: 'default', flags: [], runs: [run.implement] }] } } as unknown as ModeResult;
    const end = wholeRun(role, m);
    // No copy though an implementer ran and nothing cut the session: the harness missed it, so the run runs again.
    if (!firstBuild && dispatches > 0 && !error) return undefined;
    const passed = firstBuild?.hidden.passed ?? 0;
    // A build whose tests could not even load passes none of them; `|| 1`, so that it never reads as a clean copy.
    const total = firstBuild?.hidden.total || hidden.total || 1;
    return { hits: passed, total, falsePositives: 0, finished: end.hits === 1, detail: `first build ${passed}/${total}, gate ${firstBuild?.gateGreen ? 'green' : 'red'} · ${dispatches} dispatch(es) · end: ${end.detail}` };
  }
  // The same for a finished run of the whole idea whose judge left no verdict: it would pass on what was never read.
  if (mode === 'default' && run.pipeline?.e2e.checks['session ended without error'] && !(run.pipeline.ambiguity && run.pipeline.earlier?.changed)) return undefined;
  return run.pipeline && wholeRun(role, run.pipeline);
}
