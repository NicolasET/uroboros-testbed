// The account's credential never reaches a log, a transcript or a result: whatever the harness writes goes through here.
// It is known only by the name of its variable; the matrix passes it to a container by that name too.
export const CREDENTIALS = ['CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN'] as const;

export function redact(text: string, env: NodeJS.ProcessEnv = process.env): string {
  return CREDENTIALS.reduce((out, name) => {
    const value = env[name];
    return value ? out.replaceAll(value, `[${name}]`) : out;
  }, text);
}

/** The environment without the credential, for what the harness runs that is not a session: a gate runs code a model wrote. */
export function withoutCredentials(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !(CREDENTIALS as readonly string[]).includes(name)));
}
