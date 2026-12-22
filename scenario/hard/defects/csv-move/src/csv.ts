// CSV text, whatever it holds: a field with a comma or a double quote is quoted, and a double quote inside it is doubled.

/** The data lines of a v1 file, header and blank lines left out. */
export function csvRows(text: string): string[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  return lines.slice(1).filter((line) => line.trim() !== '');
}

/** The fields of one line; undefined when a quote is never closed or text follows a closing quote. */
export function splitCsvLine(line: string): string[] | undefined {
  const fields: string[] = [];
  let i = 0;
  for (;;) {
    let field = '';
    if (line[i] === '"') {
      i++;
      for (;;) {
        if (i >= line.length) return undefined;
        if (line[i] === '"') {
          if (line[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        field += line[i++];
      }
      if (i < line.length && line[i] !== ',') return undefined;
    } else {
      const end = line.indexOf(',', i);
      field = end < 0 ? line.slice(i) : line.slice(i, end);
      i = end < 0 ? line.length : end;
    }
    fields.push(field);
    if (i >= line.length) return fields;
    i++;
  }
}

const quote = (field: string): string => (/[",\r\n]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field);

/** Fields as one line, quoted where they need it. */
export const joinCsvLine = (fields: string[]): string => fields.map(quote).join(',');
