import { existsSync, readFileSync } from 'node:fs';

/**
 * The reports a subagent returned in a session's transcript, in order, identified by their contract header. A
 * subagent's final report reaches the session as a `task_notification` whose summary is the report text, so each
 * report appears once. The plugin's Contract check breaks a report only when its block or a required field is
 * missing, so the header opens a line anywhere in the summary — after a sentence of prose, or after the opening of
 * the code fence the contract shows it in — and the report is the text from that line on.
 */
export function subagentReports(transcriptPath: string, header: string): string[] {
  if (!existsSync(transcriptPath)) return [];
  const reports: string[] = [];
  for (const line of readFileSync(transcriptPath, 'utf8').split('\n')) {
    if (!line.includes(header)) continue;
    const m = JSON.parse(line) as { type?: string; subtype?: string; summary?: string };
    if (m.type !== 'system' || m.subtype !== 'task_notification') continue;
    const report = reportIn(m.summary ?? '', header);
    if (report !== undefined) reports.push(report);
  }
  return reports;
}

/** The report a summary holds: from the first line the header opens, or the fence line just before it, to the end. */
export function reportIn(summary: string, header: string): string | undefined {
  // A fence of three or more backticks: models widen it when the report itself shows a fence.
  const at = new RegExp(`^[ \\t]*(?:\`{3,}\\w*\\s*)?${header}\\b`, 'm').exec(summary);
  return at ? summary.slice(at.index) : undefined;
}
