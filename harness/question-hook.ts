// How the measured uroboros version's question hook (`hooks/no-recommended.js`) knows a mark and the model and effort
// question, read from the hook itself rather than copied into the harness: if a version adds a language or a family,
// the models eval knows the question the way that version's hook does. From uroboros 1.5.0 the hook builds its mark from
// more than its word list — a mark may name the families it is recommended with, `(recommended with Opus and Fable)` —
// and knows the question that raises a role's choice by its options, `<Family> · <effort>` (`PAIRS`): the harness then
// evaluates the hook's own definitions of `MARK` and `PAIRS`, nothing else of the file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

export interface QuestionRules {
  /** A mark: a parenthesized or bracketed word meaning "recommended" in one of the hook's languages (from 1.5.0, optionally naming families). */
  mark: RegExp;
  /** The model family names, lower case. */
  families: string[];
  /** The effort level names, lower case. */
  efforts: string[];
  /** The labels of the question that raises a role's choice (`sonnet · low`), lower case; empty before uroboros 1.5.0. */
  pairs: string[];
}

/** The string literals of the first `const <name> = …;` statement, joined (the hook builds its word list with `+`). */
function literals(source: string, name: string): string[] {
  const statement = new RegExp(`const ${name}\\s*=([\\s\\S]*?);`).exec(source)?.[1];
  if (!statement) throw new Error(`the question hook defines no ${name}`);
  return [...statement.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!);
}

// The top-level constants the hook builds its mark and its raise question from, in the order it may define them.
const MARK_DEFINITIONS = ['WORDS', 'FAMILIES', 'EFFORTS', 'FAMILY', 'WITH_FAMILIES', 'MARK', 'PAIRS'];

/** The hook's own `const` statements of those names, in source order; each ends with the `;` that ends its line. */
function definitions(source: string): string {
  return [...source.matchAll(/^const (\w+)\s*=[\s\S]*?;[ \t]*$/gm)].filter((m) => MARK_DEFINITIONS.includes(m[1]!)).map((m) => m[0]).join('\n');
}

/**
 * The hook's `MARK` and `PAIRS`, evaluated from its definitions when it builds the mark from more than its word list
 * (1.5.0+: `WITH_FAMILIES`) or defines the raise question's options; undefined for a hook whose mark is its word list alone.
 */
function evaluated(source: string): { mark?: RegExp; pairs?: string[] } | undefined {
  if (!/^const (?:WITH_FAMILIES|PAIRS)\s*=/m.test(source)) return undefined;
  const result = runInNewContext(`${definitions(source)}\n({ mark: typeof MARK === 'undefined' ? undefined : MARK, pairs: typeof PAIRS === 'undefined' ? undefined : PAIRS })`, {}) as { mark?: RegExp; pairs?: string[] };
  return {
    ...(result.mark ? { mark: new RegExp(result.mark.source, result.mark.flags) } : {}),
    ...(Array.isArray(result.pairs) ? { pairs: result.pairs.map((p) => String(p).toLowerCase()) } : {}),
  };
}

export function parseQuestionHook(source: string): QuestionRules {
  const words = literals(source, 'WORDS').join('');
  const fromHook = evaluated(source);
  return {
    mark: fromHook?.mark ?? new RegExp(`[(\\[]\\s*(?:${words})\\s*[)\\]]`, 'i'),
    families: literals(source, 'FAMILIES').map((f) => f.toLowerCase()),
    efforts: literals(source, 'EFFORTS').map((e) => e.toLowerCase()),
    pairs: fromHook?.pairs ?? [],
  };
}

/** The families a label's mark names, lower case, in order: `medium (recommended with Opus and Fable)` → opus, fable. None for a bare mark. */
export function markFamilies(label: string, rules: QuestionRules): string[] {
  const mark = rules.mark.exec(label)?.[0]?.toLowerCase() ?? '';
  return mark.split(/[^\p{L}]+/u).filter((word) => rules.families.includes(word));
}

export const readQuestionHook = (pluginDir: string): QuestionRules => parseQuestionHook(readFileSync(join(pluginDir, 'hooks', 'no-recommended.js'), 'utf8'));
