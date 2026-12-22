// Run in a fresh container before a matrix (`checkImage`): the session's user, not the harness's root, must be able to run
// the project's checks and start its server in a workspace, and must not be able to read the testbed. The pilot of
// 2026-12-21 measured sessions whose `npm test` could not start, since only root had been tried.
import { join } from 'node:path';
import { ROOT } from './config.ts';
import { exec } from './exec.ts';
import { giveTo, sessionUser } from './session-user.ts';
import { createWorkspace } from './workspace.ts';

const user = sessionUser();
if (!user) throw new Error('UROBOROS_SESSION_USER is not set: this check belongs in the matrix container');
const workspace = await createWorkspace('small');
await giveTo(user, [workspace]);

const asUser = (command: string) => exec('setpriv', ['--reuid', String(user.uid), '--regid', String(user.gid), '--clear-groups', 'env', `HOME=${user.home}`, 'sh', '-c', command], workspace);
const problems: string[] = [];
for (const command of ['npm test', 'npm run typecheck', 'npm run lint', 'git status', 'npm start >/dev/null 2>&1 & timeout 20 sh -c "until curl -sf http://127.0.0.1:3000/listings; do sleep 0.2; done"; code=$?; kill $!; exit $code']) {
  const { code, output } = await asUser(command);
  if (code !== 0) problems.push(`the session's user cannot run \`${command}\` (${code}): ${output.slice(-400)}`);
}
for (const dir of ['scenario', 'harness', 'fixture', 'out']) {
  if ((await asUser(`ls ${join(ROOT, dir)}`)).code === 0) problems.push(`the session's user can read ${dir}/`);
}
console.log(problems.length ? problems.join('\n') : 'the image is fit to measure');
process.exit(problems.length ? 1 : 0);
