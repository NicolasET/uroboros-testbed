/** Compares two `x.y.z` versions: negative when a < b, 0 when equal, positive when a > b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) - (pb[i] ?? 0);
  return 0;
}

export const atLeast = (version: string, min: string): boolean => compareVersions(version, min) >= 0;

/** From this uroboros version every run is one flow: no spec-kit pipeline, no `--goal` mode, no compat skill; artifacts live under `.uroboros/`. */
export const SINGLE_FLOW_FROM = '1.0.0';

/** From this uroboros version each role is one agent and the effort travels on the Agent call; before it, one agent variant per effort. */
export const ONE_AGENT_FROM = '0.32.0';

/** From this uroboros version every role — the refuter and the verifier too — is asked its model when it is first used, so a run names all four by flag to be asked none. */
export const EVERY_ROLE_ASKED_FROM = '1.2.0';

/** From this uroboros version the hooks drop a leading byte-order mark before parsing the run marker (`hooks/run-marker.js`), and run files are written with Write only (SKILL.md). */
export const MARKER_BOM_READ_FROM = '1.3.0';

/** From this uroboros version intake records the type of work (`WORK:`), the model question marks the cell of that type, Haiku is a family option, and under `--auto` the model questions come right after intake's step 2. */
export const MARKS_BY_WORK_FROM = '1.4.0';

/**
 * From this uroboros version intake records a level from 1 to 5 (`LEVEL:`, the size counted 1 to 4 — `very large` is the
 * fourth size — plus 1 for hard work) beside `SIZE:` and `WORK:`; the model questions mark by the ladder of Recommended
 * choices at that level, the effort question one effort per family; a question offers mid-run to raise a role's choice
 * (options `<Family> · <effort>`); a very large run builds its first round group by group.
 */
export const MARKS_BY_LEVEL_FROM = '1.5.0';

/** How a dispatch names a role's agent for the measured version: the agent type and the model, and from 0.32.0 the effort on the call. */
export function agentCall(role: 'reviewer' | 'implementer' | 'verifier', profile: { alias: string; effort: string }, version: string): string {
  return atLeast(version, ONE_AGENT_FROM)
    ? `subagent_type \`uroboros:uroboros-${role}\`, model \`${profile.alias}\`, effort \`${profile.effort}\``
    : `subagent_type \`uroboros:uroboros-${role}-${profile.effort}\`, model \`${profile.alias}\``;
}
