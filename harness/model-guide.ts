import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A role's section (`## Reviewer`, `## Refuter`, …) of the plugin's model guide for this exact model, which a dispatch pastes verbatim. */
export function modelGuide(pluginDir: string, modelId: string, role: 'Reviewer' | 'Refuter' | 'Verifier' | 'Implementer'): string | undefined {
  const dir = join(pluginDir, 'references', 'model-guides');
  if (!existsSync(dir)) return undefined;
  const id = modelId.replace(/\[.*\]$/, '');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const text = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    if (/^model_id:\s*(.+)$/m.exec(text)?.[1]?.trim() !== id) continue;
    const heading = `\n## ${role}\n`;
    const start = text.indexOf(heading);
    if (start < 0) return undefined;
    const body = text.slice(start + heading.length);
    const end = body.indexOf('\n## ');
    return (end < 0 ? body : body.slice(0, end)).trim();
  }
  return undefined;
}
