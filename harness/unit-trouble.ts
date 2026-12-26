// Whether a unit failed because of the machinery, not the model: the API down, the network, the account. Such a run says
// nothing of the model it was meant to measure, so it is run again and never stored.
export type Trouble = 'limit' | 'credential' | 'infra';

const LIMIT = /hit your (?:[\w.-]+ ){0,4}limit|usage limit|out of (?:extra )?usage|credit balance/i;
const CREDENTIAL = /API Error: 40[13]\b|authentication_error|invalid (?:bearer token|api key|x-api-key)|OAuth (?:token|authentication)|please run \/login|not logged in/i;
const INFRA = /API Error|overloaded|rate limit|internal server error|\b(?:ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|EPIPE)\b|socket hang up|fetch failed|connection error|process exited with code|terminated by signal/i;

export function troubleIn(text: string | undefined): Trouble | undefined {
  if (!text) return undefined;
  if (LIMIT.test(text)) return 'limit';
  if (CREDENTIAL.test(text)) return 'credential';
  return INFRA.test(text) ? 'infra' : undefined;
}

/**
 * The model families an account's limit covers, when it is not the whole account's: the last limit event that refused the
 * session names the window (`seven_day_opus`), and the message may name the family. Undefined: every family.
 */
export function limitedFamily(transcripts: string[], note: string, families: string[]): string | undefined {
  const refused = transcripts.flatMap((t) => t.split('\n').filter((l) => l.includes('"rate_limit_event"') && l.includes('"status":"rejected"')));
  const windows = refused.flatMap((l) => (JSON.parse(l) as { rate_limit_info?: { status?: string; rateLimitType?: string } }).rate_limit_info ?? []).filter((i) => i.status === 'rejected');
  const window = windows.at(-1)?.rateLimitType ?? '';
  // A named window decides alone: the account's own says nothing of a family, whatever model the message mentions.
  const said = window && window !== 'overage' ? window : note;
  return families.find((f) => new RegExp(`(?:^|[^a-z])${f}(?:[^a-z]|$)`, 'i').test(said));
}

/** What each session said went wrong: the text of every result its transcript marks as an error. */
export function sessionErrors(transcript: string): string[] {
  return transcript.split('\n').flatMap((line) => {
    if (!line.includes('"is_error":true') || !line.includes('"type":"result"')) return [];
    const m = JSON.parse(line) as { type?: string; is_error?: boolean; subtype?: string; result?: string; errors?: string[] };
    return m.type === 'result' && m.is_error ? [[m.subtype, m.result, ...(m.errors ?? [])].filter(Boolean).join(': ')] : [];
  });
}

/** The paths the fence refused a session (session.ts), once each. */
export function refusedPaths(transcript: string): string[] {
  return [...new Set([...transcript.matchAll(/"content":"([^"\n]*?) is outside this project\. Work only inside /g)].map((m) => m[1]!))];
}
