// The run marker a uroboros run leaves (`.uroboros/active-run.json`), read the way the measured version's own hooks read
// it: plain `JSON.parse` before 1.3.0, and from 1.3.0 with a leading byte-order mark dropped first (`hooks/run-marker.js`).
// A marker those hooks cannot read is a finding about the run, so it is reported with why, never repaired. From 1.3.0 a
// byte-order mark still shows, apart: the plugin writes its run files with Write only (SKILL.md), so a mark there means a
// script wrote the marker — reported, not counted, since the hooks read the file.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { atLeast, MARKER_BOM_READ_FROM } from './versions.ts';

const BOM = '﻿';

export type MarkerRead = { found: false } | { found: true; status?: string; bom: boolean } | { found: true; unreadable: string };

/** Why a marker's text does not parse as the hooks of the version parse it. */
export function markerProblem(text: string, version: string): string | undefined {
  const read = atLeast(version, MARKER_BOM_READ_FROM) && text.startsWith(BOM) ? text.slice(1) : text;
  try {
    JSON.parse(read);
    return undefined;
  } catch (e) {
    return read.startsWith(BOM) ? 'a byte-order mark (U+FEFF) before the JSON' : String(e instanceof Error ? e.message : e).slice(0, 120);
  }
}

export function readRunMarker(workspace: string, version: string): MarkerRead {
  const path = join(workspace, '.uroboros', 'active-run.json');
  if (!existsSync(path)) return { found: false };
  const text = readFileSync(path, 'utf8');
  const problem = markerProblem(text, version);
  if (problem) return { found: true, unreadable: problem };
  const bom = text.startsWith(BOM);
  return { found: true, status: (JSON.parse(bom ? text.slice(1) : text) as { status?: string }).status, bom };
}

export interface MarkerRows {
  /** The end-to-end row: closed as complete, or why the version's hooks could not read it. */
  check: [name: string, ok: boolean];
  /** From 1.3.0, reported and not counted: the marker was written without a byte-order mark. */
  note?: [name: string, ok: boolean];
}

export const BOM_NOTE = 'marker written without a byte-order mark';

export function markerRows(workspace: string, version: string): MarkerRows {
  const marker = readRunMarker(workspace, version);
  if (marker.found && 'unreadable' in marker) return { check: [`marker readable as the hooks read it (not: ${marker.unreadable})`, false] };
  const check: [string, boolean] = ['marker closed as complete', marker.found && marker.status === 'complete'];
  return marker.found && atLeast(version, MARKER_BOM_READ_FROM) ? { check, note: [BOM_NOTE, !marker.bom] } : { check };
}
