// How the measured uroboros version's question hook (`hooks/no-recommended.js`) knows a mark and the model and effort
// question, read from the hook itself rather than copied into the harness: if a version adds a language or a family,
// the models eval knows the question the way that version's hook does.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface QuestionRules {
  /** A mark: a parenthesized or bracketed word meaning "recommended" in one of the hook's languages. */
  mark: RegExp;
  /** The model family names, lower case. */
  families: string[];
  /** The effort level names, lower case. */
  efforts: string[];
}

/** The string literals of the first `const <name> = …;` statement, joined (the hook builds its word list with `+`). */
function literals(source: string, name: string): string[] {
  const statement = new RegExp(`const ${name}\\s*=([\\s\\S]*?);`).exec(source)?.[1];
  if (!statement) throw new Error(`the question hook defines no ${name}`);
  return [...statement.matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]!);
}

export function parseQuestionHook(source: string): QuestionRules {
  const words = literals(source, 'WORDS').join('');
  return {
    mark: new RegExp(`[(\\[]\\s*(?:${words})\\s*[)\\]]`, 'i'),
    families: literals(source, 'FAMILIES').map((f) => f.toLowerCase()),
    efforts: literals(source, 'EFFORTS').map((e) => e.toLowerCase()),
  };
}

export const readQuestionHook = (pluginDir: string): QuestionRules => parseQuestionHook(readFileSync(join(pluginDir, 'hooks', 'no-recommended.js'), 'utf8'));
