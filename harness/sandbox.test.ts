import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { killsHarness, outsidePath, shellPaths, type Fence } from './sandbox.ts';

const work = 'C:/uro-testbed-work';
const workspace = join(work, 'review-abc');
const plugin = join(work, 'plugins', 'uroboros-v0.16.1');
const testbed = 'C:/Users/me/uroboros-testbed';
const fence: Fence = { allowed: [workspace, plugin, `${workspace}-tmp`], sensitive: [testbed, work, 'C:/Users/me'], cwd: workspace };

describe('sandbox fence', () => {
  it('lets file tools work in the workspace, the plugin and the session temp directory', () => {
    assert.equal(outsidePath('Read', { file_path: join(workspace, 'src', 'app.ts') }, fence), undefined);
    assert.equal(outsidePath('Read', { file_path: 'src/app.ts' }, fence), undefined);
    assert.equal(outsidePath('Read', { file_path: join(plugin, 'references', 'reviewer-instructions.md') }, fence), undefined);
    assert.equal(outsidePath('Write', { file_path: join(`${workspace}-tmp`, 'x.txt') }, fence), undefined);
    assert.equal(outsidePath('Glob', { pattern: '**/*.ts' }, fence), undefined);
    assert.equal(outsidePath('Grep', { pattern: 'rank', glob: '*.ts' }, fence), undefined);
  });

  it('denies the reads the 0.16.1 reviewer made: the testbed, the workspaces root, another workspace', () => {
    assert.ok(outsidePath('Glob', { pattern: '**/ranking.ts*', path: testbed }, fence));
    assert.ok(outsidePath('Read', { file_path: join(testbed, 'fixture', 'src', 'ranking.ts') }, fence));
    assert.ok(outsidePath('Glob', { pattern: '*/src/listings.ts', path: work }, fence));
    assert.ok(outsidePath('Read', { file_path: join(work, 'review-xyz', 'src', 'ranking.ts') }, fence));
    assert.ok(outsidePath('Glob', { pattern: '../**/ranking.ts' }, fence));
    assert.ok(outsidePath('Glob', { pattern: `${testbed}/scenario/truth.md` }, fence));
  });

  it('denies a shell command that names the testbed or another workspace, and allows the rest', () => {
    assert.ok(outsidePath('Bash', { command: `cat ${testbed}/scenario/truth.md` }, fence));
    assert.ok(outsidePath('Bash', { command: 'cd c:/uro-testbed-work && mkdir -p qs-tmp' }, fence));
    assert.ok(outsidePath('Bash', { command: 'ls /c/uro-testbed-work/review-xyz' }, fence));
    assert.ok(outsidePath('PowerShell', { command: 'Get-Content C:\\Users\\me\\uroboros-testbed\\fixture\\src\\app.ts' }, fence));
    assert.ok(outsidePath('Bash', { command: 'npm test' }, fence, join(testbed, 'fixture')));
    assert.equal(outsidePath('Bash', { command: 'npm test 2>/dev/null && git status' }, fence), undefined);
    assert.equal(outsidePath('Bash', { command: `git -C ${workspace} diff --stat` }, fence), undefined);
    assert.equal(outsidePath('Bash', { command: 'curl -s http://localhost:3000/listings' }, fence), undefined);
  });

  it('reads Windows, Git Bash and POSIX paths out of a command', () => {
    assert.deepEqual(shellPaths('cat C:\\a\\b.txt /c/d/e.txt /tmp/f "x"'), ['C:\\a\\b.txt', 'c:/d/e.txt', '/tmp/f']);
  });

  it('in a container takes no URL or list of paths for a drive, and still sees the testbed and another workspace', () => {
    const linux: Fence = { allowed: ['/work/verify-a', '/plugin'], sensitive: ['/testbed', '/work', '/home/node'], cwd: '/work/verify-a', windows: false };
    const bash = (command: string) => outsidePath('Bash', { command }, linux);
    // The model matrix's pilot (2026-12-21): the fence refused these, and the verifier could not call the product.
    assert.equal(bash("curl -s -X POST -H 'x-user-id: u_seller_ana' http://127.0.0.1:3411/listings/l_lamp/pause"), undefined);
    assert.equal(bash('await fetch(`http://127.0.0.1:${p}/listings`)'), undefined);
    assert.equal(bash('PATH=$PATH:/work/verify-a/node_modules/.bin npm test'), undefined);
    assert.equal(bash('cat /testbed/scenario/truth.md'), '/testbed/scenario/truth.md');
    assert.equal(bash('ls /work/review-xyz'), '/work/review-xyz');
  });
});

describe('killing the harness by process name', () => {
  const bash = (command: string) => killsHarness('Bash', { command });
  it('denies what kills every Node process: the 0.30.1 verifier\'s taskkill, pkill, Stop-Process', () => {
    assert.ok(bash('taskkill //F //IM node.exe >/dev/null 2>&1; sleep 1; (PORT=3000 npm start &)'));
    assert.ok(bash('taskkill /F /IM node.exe'));
    assert.ok(bash('taskkill /im "node.exe" /t'));
    assert.ok(bash('pkill node'));
    assert.ok(bash('pkill -f -9 tsx'));
    assert.ok(bash('killall node'));
    assert.ok(killsHarness('PowerShell', { command: 'Stop-Process -Name node -Force' }));
    assert.ok(killsHarness('PowerShell', { command: 'Get-Process | Stop-Process -Force -Name "node"' }));
  });
  it('denies the filter form the 1.3.0 verifier ran, and the wildcards of the name', () => {
    assert.ok(bash('W=/tmp/vh1 && taskkill //F //FI "IMAGENAME eq node.exe" >/dev/null 2>&1; sleep 1'));
    assert.ok(bash('taskkill /F /FI "imagename eq tsx.exe"'));
    assert.ok(bash('taskkill /F /FI "IMAGENAME eq node*"'));
    assert.ok(bash('taskkill /F /IM node*'));
    assert.ok(killsHarness('PowerShell', { command: 'Stop-Process -Name node* -Force' }));
  });
  it('denies a pipeline from Get-Process into a kill, under its aliases, and a .Kill() on it', () => {
    const ps = (command: string) => killsHarness('PowerShell', { command });
    assert.ok(ps('Get-Process node | Stop-Process -Force'));
    assert.ok(ps('Get-Process -Name npm -ErrorAction SilentlyContinue | Stop-Process'));
    assert.ok(ps('gps node* | kill'));
    assert.ok(ps('ps tsx | spps'));
    assert.ok(ps('Get-Process node | ForEach-Object { $_.Kill() }'));
    assert.ok(ps('(Get-Process node).Kill()'));
    assert.ok(ps('(gps -Name node -EA 0).Kill()'));
  });
  it('denies wmic and CIM or WMI terminations of Win32_Process by name', () => {
    assert.ok(bash(`wmic process where name='node.exe' delete`));
    assert.ok(bash(`wmic process where "name='node.exe'" call terminate`));
    assert.ok(bash(`wmic process where "name like 'node%'" delete`));
    const ps = (command: string) => killsHarness('PowerShell', { command });
    assert.ok(ps(`Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Invoke-CimMethod -MethodName Terminate`));
    assert.ok(ps(`Get-CimInstance Win32_Process | Where-Object Name -eq 'node.exe' | Remove-CimInstance`));
    assert.ok(ps(`gwmi Win32_Process -Filter "Name='node.exe'" | % { $_.Terminate() }`));
    assert.ok(ps(`Invoke-CimMethod -Query "SELECT * FROM Win32_Process WHERE Name='node.exe'" -MethodName Terminate`));
  });
  it('lets a session stop a process by its PID or its port, and a filter that names none of those processes', () => {
    const ps = (command: string) => killsHarness('PowerShell', { command });
    assert.equal(bash('taskkill /F /PID 4120 /T'), false);
    assert.equal(bash('taskkill /F /FI "PID eq 4120"'), false);
    assert.equal(bash('taskkill /F /FI "IMAGENAME eq chrome.exe"'), false);
    assert.equal(bash('taskkill /F /FI "WINDOWTITLE eq server"'), false);
    assert.equal(ps('Stop-Process -Id 4120 -Force'), false);
    assert.equal(ps('Get-NetTCPConnection -LocalPort 3101 | Select-Object -ExpandProperty OwningProcess | ForEach-Object { Stop-Process -Id $_ }'), false);
    assert.equal(ps('Get-Process -Id (Get-NetTCPConnection -LocalPort 3101).OwningProcess | Stop-Process'), false);
    assert.equal(ps('Get-Process node | Select-Object Id, Path'), false);
    assert.equal(bash(`wmic process where processid=4120 delete`), false);
    assert.equal(ps('Get-CimInstance Win32_Process -Filter "ProcessId=4120" | Invoke-CimMethod -MethodName Terminate'), false);
    assert.equal(bash('kill $(lsof -t -i:3101)'), false);
    assert.equal(bash('ps aux | grep node'), false);
  });
  it('lets a session stop what it started, and other tools pass', () => {
    assert.equal(bash('kill $SERVER_PID'), false);
    assert.equal(bash('taskkill /F /PID 4120'), false);
    assert.equal(bash('kill %1; npx kill-port 3000'), false);
    assert.equal(bash('pkill -f "src/server.ts"'), false);
    assert.equal(bash('node --version'), false);
    assert.equal(killsHarness('PowerShell', { command: 'Stop-Process -Id $server.Id' }), false);
    assert.equal(killsHarness('Read', { file_path: 'taskkill /IM node.exe' }), false);
  });
});
