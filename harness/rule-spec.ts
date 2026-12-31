// `grid/rules.json`: the rules of the plugin's prompts that can be measured, each with the text that states it and the cases
// that show whether it works. Taking a rule out is cutting that text from a copy of the plugin: from the first words of
// `from` to the last ones of `to`, both included, each found once in the file; with no `to`, `from` is all of it. A version that
// reworded the rule makes the cut fail, rather than leave half of it in.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './config.ts';
import { matrixCases } from './matrix-fingerprint.ts';
import { caseKey, type MatrixCase } from './matrix-unit.ts';
import { VARIANT_ROLES, type VariantRole } from './role-variant.ts';

export interface Cut {
  /** The file, from the plugin's root. */
  file: string;
  from: string;
  to?: string;
}

export interface RuleSpec {
  name: string;
  role: VariantRole;
  /** What the rule is there to get right: what its cases show. */
  why: string;
  /** `<mode>/<case>`: the cases with a defect this rule asks for, and a clean copy, where a rule can only make noise. */
  cases: string[];
  cut: Cut[];
  /** Words that only the rule uses: found in a file it was cut from, part of it is still there. */
  gone?: string[];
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
    if (!rule.cut.length || rule.cut.some((c) => !c.file || !c.from || c.to === '')) throw new Error(`grid/rules.json: ${rule.name} says nothing to cut`);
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
  let stop = start + from.length;
  if (to !== undefined) {
    if (times(text, to) > 1) throw new Error(`${file} has "${to.slice(-60)}" ${times(text, to)} times, not once: the cut could end at another one`);
    const end = text.indexOf(to, stop);
    if (end < 0) throw new Error(`${file} has no "${to.slice(-60)}" after "${from.slice(0, 60)}": this version words the rule another way`);
    stop = end + to.length;
  }
  // The space that joined it to what follows goes with it; a whole line goes with its line break.
  const joined = /^[ \n]/.test(text.slice(stop)) && (start === 0 || /[ \n]/.test(text[start - 1]!)) ? 1 : 0;
  return { left: text.slice(0, start) + text.slice(stop + joined), taken: text.slice(start, stop) };
}

const words = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** The Markdown files of a plugin, from its root. */
const prompts = (dir: string): string[] =>
  ['agents', 'references', 'skills'].flatMap((d) => (existsSync(join(dir, d)) ? readdirSync(join(dir, d), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => `${d}/${f.replace(/\\/g, '/')}`) : [])).sort();

/** The files of the plugin the rule is cut from, as they are without it, and the rule's own text. Writes nothing. */
function cutFiles(pluginDir: string, rule: RuleSpec): { files: Map<string, string>; taken: string } {
  const files = new Map<string, string>();
  let taken = '';
  for (const cut of rule.cut) {
    const result = cutText(files.get(cut.file) ?? readFileSync(join(pluginDir, cut.file), 'utf8').replace(/\r\n/g, '\n'), cut);
    files.set(cut.file, result.left);
    taken += `${result.taken}\n`;
  }
  for (const [file, text] of files) {
    const still = rule.gone?.find((part) => text.includes(part));
    if (still) throw new Error(`${file} still says "${still}" without ${rule.name}: this version states part of the rule somewhere else`);
  }
  return { files, taken };
}

/** How long the rule is, in words. */
export const ruleWords = (pluginDir: string, rule: RuleSpec): number => words(cutFiles(pluginDir, rule).taken);

/**
 * A copy of the plugin without the rule, beside it. `words`: how long the rule is. `named`: files that still speak of it by its
 * title. The copy's name says what was cut, and one that is there is used as it is, never written again: another measurement's
 * containers may be reading it.
 */
export function withoutRule(pluginDir: string, rule: RuleSpec): { dir: string; words: number; named: string[] } {
  const { files, taken } = cutFiles(pluginDir, rule);
  const dir = `${pluginDir}-without-${rule.name}-${createHash('sha256').update(JSON.stringify([...files])).digest('hex').slice(0, 10)}`;
  if (!existsSync(dir)) {
    const making = `${dir}.${process.pid}`;
    cpSync(pluginDir, making, { recursive: true });
    for (const [file, text] of files) writeFileSync(join(making, file), text);
    try {
      renameSync(making, dir);
    } catch (e) {
      rmSync(making, { recursive: true, force: true });
      if (!existsSync(dir)) throw e; // else another call made the same copy first
    }
  }
  const titles = [...taken.matchAll(/\*\*([A-Z][^*]{3,60}?)[.:]?\*\*/g)].map((m) => m[1]!);
  const named = prompts(dir).filter((file) => titles.some((title) => readFileSync(join(dir, file), 'utf8').includes(title)));
  return { dir, words: words(taken), named };
}
