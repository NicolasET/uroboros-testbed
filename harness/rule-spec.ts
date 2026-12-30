// `grid/rules.json`: the rules of the plugin's prompts that can be measured, each with the text that states it and the cases
// that show whether it works. Taking a rule out is cutting that text from a copy of the plugin: from the first words of
// `from` to the last ones of `to`, both included, each found once in the file. A version that reworded the rule makes the
// cut fail, rather than leave half of it in.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './config.ts';
import { matrixCases } from './matrix-fingerprint.ts';
import { caseKey, type MatrixCase } from './matrix-unit.ts';
import { VARIANT_ROLES, type VariantRole } from './role-variant.ts';

export interface Cut {
  /** The file, from the plugin's root. */
  file: string;
  from: string;
  to: string;
}

export interface RuleSpec {
  name: string;
  role: VariantRole;
  /** What the rule is there to get right: what its cases show. */
  why: string;
  /** `<mode>/<case>`: the cases with a defect only this rule asks for, and a clean copy, where a rule can only make noise. */
  cases: string[];
  cut: Cut[];
}

export type RuleCase = MatrixCase & { planted: boolean };

/** The cases a rule names, as the matrix knows them. */
export function casesOfRule(rule: RuleSpec): RuleCase[] {
  const known = matrixCases(rule.role);
  return rule.cases.map((key) => {
    const found = known.find((c) => caseKey(c) === key);
    if (!found) throw new Error(`grid/rules.json: ${rule.name} names "${key}", which is no case of the ${rule.role}`);
    return found;
  });
}

export function parseRules(text: string): RuleSpec[] {
  const rules = JSON.parse(text) as RuleSpec[];
  for (const rule of rules) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(rule.name)) throw new Error(`grid/rules.json: "${rule.name}" is no name for a folder`);
    if (!(VARIANT_ROLES as readonly string[]).includes(rule.role)) throw new Error(`grid/rules.json: ${rule.name} has no role "${rule.role}"`);
    if (!rule.cut.length || rule.cut.some((c) => !c.file || !c.from || !c.to)) throw new Error(`grid/rules.json: ${rule.name} says nothing to cut`);
    if (!casesOfRule(rule).some((c) => c.planted)) throw new Error(`grid/rules.json: ${rule.name} has no case with a defect: nothing would show what it does`);
  }
  const repeated = rules.map((r) => r.name).filter((name, i, all) => all.indexOf(name) !== i);
  if (repeated.length) throw new Error(`grid/rules.json: ${repeated.join(', ')} is there twice`);
  return rules;
}

export const readRules = (): RuleSpec[] => parseRules(readFileSync(join(ROOT, 'grid', 'rules.json'), 'utf8'));

const times = (text: string, part: string): number => text.split(part).length - 1;

/** The text without the rule, and the rule's own text. */
export function cutText(text: string, { file, from, to }: Cut): { left: string; taken: string } {
  if (times(text, from) !== 1) throw new Error(`${file} has "${from.slice(0, 60)}" ${times(text, from)} times, not once: this version words the rule another way`);
  const start = text.indexOf(from);
  const end = text.indexOf(to, start + from.length);
  if (end < 0) throw new Error(`${file} has no "${to.slice(-60)}" after "${from.slice(0, 60)}": this version words the rule another way`);
  const stop = end + to.length;
  // The space that joined it to what follows goes with it; a whole line goes with its line break.
  const joined = /^[ \n]/.test(text.slice(stop)) && (start === 0 || /[ \n]/.test(text[start - 1]!)) ? 1 : 0;
  return { left: text.slice(0, start) + text.slice(stop + joined), taken: text.slice(start, stop) };
}

const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** The Markdown files of a plugin, from its root. */
const prompts = (dir: string): string[] =>
  ['agents', 'references', 'skills'].flatMap((d) => (existsSync(join(dir, d)) ? readdirSync(join(dir, d), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => `${d}/${f.replace(/\\/g, '/')}`) : [])).sort();

/** A copy of the plugin without the rule, beside it. `words`: how long the rule is. `named`: files that still speak of it by its title. */
export function withoutRule(pluginDir: string, rule: RuleSpec): { dir: string; words: number; named: string[] } {
  const dir = `${pluginDir}-without-${rule.name}`;
  rmSync(dir, { recursive: true, force: true });
  cpSync(pluginDir, dir, { recursive: true });
  let taken = '';
  for (const cut of rule.cut) {
    const path = join(dir, cut.file);
    const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    const result = cutText(text, cut);
    writeFileSync(path, result.left);
    taken += `${result.taken}\n`;
  }
  const titles = [...taken.matchAll(/\*\*([A-Z][^*]{3,60}?)[.:]?\*\*/g)].map((m) => m[1]!);
  const named = prompts(dir).filter((file) => titles.some((title) => readFileSync(join(dir, file), 'utf8').includes(title)));
  return { dir, words: words(taken), named };
}
