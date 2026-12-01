import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { query, type EffortLevel, type SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { PROBE_PLUGIN_DIR, ROLE_MODEL_ALIAS } from './config.ts';
import { EFFORTS, type RoleVariant } from './role-variant.ts';
import { atLeast, EVERY_ROLE_ASKED_FROM } from './versions.ts';

export interface RoleProfile {
  /** Passed to uroboros and to the orchestrator session: resolves to the latest release of its family. */
  alias: string;
  /** The exact model the alias resolved to at run start. */
  modelId: string;
  /** The role model's own default effort (what Claude Code uses interactively), not the SDK's `high` fallback; a variant's is the one it names. */
  effort: EffortLevel;
  claudeCodeVersion: string;
}

/**
 * The run flags that hand uroboros every model it would otherwise ask about, for the measured version: the reviewer and the
 * implementer, and from 1.2.0 the refuter and the verifier, which until then followed the reviewer without a flag and
 * here still run on its model. A variant of the implementer names its own.
 */
export function modelFlags(version: string, profile: RoleProfile, implementer: RoleProfile = profile): string {
  const choice = (p: RoleProfile): string => `${p.alias}:${p.effort}`;
  const asked = `--reviewer=${choice(profile)} --implementer=${choice(implementer)}`;
  return atLeast(version, EVERY_ROLE_ASKED_FROM) ? `${asked} --refuter=${choice(profile)} --verifier=${choice(profile)}` : asked;
}

/**
 * Opens a throwaway session on a model alias, resets its effort to the model default
 * (`effortLevel: null`), and reads back the exact model and the effort it runs at through the probe skill.
 */
async function probe(alias: string): Promise<RoleProfile> {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => (release = resolve));
  async function* input(): AsyncGenerator<SDKUserMessage> {
    await ready;
    yield { type: 'user', message: { role: 'user', content: '/probe:effort' }, parent_tool_use_id: null, session_id: '' };
  }

  const session = query({
    prompt: input(),
    options: {
      cwd: mkdtempSync(join(tmpdir(), 'uro-testbed-probe-')),
      model: alias,
      plugins: [{ type: 'local', path: PROBE_PLUGIN_DIR }],
      settingSources: [],
      maxTurns: 2,
    },
  });
  await session.applyFlagSettings({ effortLevel: null });
  release();

  let modelId = '';
  let claudeCodeVersion = '';
  let text = '';
  for await (const m of session) {
    if (m.type === 'system' && m.subtype === 'init') {
      modelId = m.model;
      claudeCodeVersion = m.claude_code_version;
    }
    if (m.type === 'assistant') for (const block of m.message.content) if (block.type === 'text') text += block.text;
    if (m.type === 'result') break;
  }

  const effort = /EFFORT=(\w+)/.exec(text)?.[1] as EffortLevel | undefined;
  if (!effort || !EFFORTS.includes(effort)) throw new Error(`effort probe answered "${text}"`);
  return { alias, modelId, effort, claudeCodeVersion };
}

/** The role model: the latest Opus at its own default effort. */
export const resolveRoleProfile = (): Promise<RoleProfile> => probe(ROLE_MODEL_ALIAS);

/** The exact model a family alias resolves to today (its latest release). */
export const resolveModelId = async (alias: string): Promise<string> => (await probe(alias)).modelId;

/** The profile a variant's role runs on: the exact model its alias resolves to, at the effort the variant names. */
export async function resolveVariantProfile(variant: RoleVariant, roleModel: RoleProfile): Promise<RoleProfile> {
  const resolved = variant.alias === roleModel.alias ? roleModel : await probe(variant.alias);
  return { ...resolved, effort: variant.effort };
}
