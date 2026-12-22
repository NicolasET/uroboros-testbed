// Whether a unit failed because of the machinery, not the model: the API down, the network, the account. Such a run says
// nothing of the model it was meant to measure, so it is run again and never stored.
export type Trouble = 'limit' | 'credential' | 'infra';

const LIMIT = /hit your (?:\w+ )?limit|usage limit|out of (?:extra )?usage|credit balance/i;
const CREDENTIAL = /API Error: 40[13]\b|authentication_error|invalid (?:bearer token|api key|x-api-key)|OAuth (?:token|authentication)|please run \/login|not logged in/i;
const INFRA = /API Error|overloaded|rate limit|internal server error|\b(?:ECONNRESET|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|EPIPE)\b|socket hang up|fetch failed|connection error|process exited with code|terminated by signal/i;

export function troubleIn(text: string | undefined): Trouble | undefined {
  if (!text) return undefined;
  if (LIMIT.test(text)) return 'limit';
  if (CREDENTIAL.test(text)) return 'credential';
  return INFRA.test(text) ? 'infra' : undefined;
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
