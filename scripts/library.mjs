// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Reads and writes the profiles in site/profiles. Each tool has a folder, and index.json lists them all.
import fs from 'node:fs';
import path from 'node:path';
import { dxf, svg, traceOf, traceText } from '../site/files.js';
import { bounds, pathOf } from '../site/profile.js';

export const FOLDER = 'site/profiles';
const indexFile = (folder) => path.join(folder, 'index.json');

export const readLibrary = (folder = FOLDER) => JSON.parse(fs.readFileSync(indexFile(folder), 'utf8'));

function writeLibrary(library, folder) {
  library.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  fs.writeFileSync(indexFile(folder), `[\n${library.map((tool) => JSON.stringify(tool)).join(',\n')}\n]\n`);
}

/** Adds a tool, replaces the profile of one that is there, or marks one as printed. `by` is a GitHub user name. */
export function publish({ tool, points, isFit }, by, folder = FOLDER) {
  const library = readLibrary(folder);
  const existing = library.find(({ id }) => id === tool.id);
  if (isFit) {
    existing.fits = true;
    writeLibrary(library, folder);
    return;
  }
  const credit = [...new Set([...(existing?.credit ?? []), `@${by}`])];
  const entry = { ...tool, width: Number(bounds(points).width.toFixed(1)), credit, fits: false };
  const place = path.join(folder, tool.id);
  fs.mkdirSync(place, { recursive: true });
  fs.writeFileSync(path.join(place, 'trace.json'), traceText(traceOf(entry, points)));
  fs.writeFileSync(path.join(place, 'profile.svg'), svg(entry, points));
  fs.writeFileSync(path.join(place, 'profile.dxf'), dxf(entry, points));
  writeLibrary([...library.filter(({ id }) => id !== tool.id), { ...entry, path: pathOf(points) }], folder);
}
