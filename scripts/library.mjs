// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Reads and writes the profiles in site/profiles. Each tool has a folder, and index.json lists them all.
import fs from 'node:fs';
import path from 'node:path';
import { dxf, svg, traceOf, traceText } from '../site/files.js';
import { bounds, idFor, pathOf } from '../site/profile.js';

export const FOLDER = 'site/profiles';
const indexFile = (folder) => path.join(folder, 'index.json');

export const readLibrary = (folder = FOLDER) => JSON.parse(fs.readFileSync(indexFile(folder), 'utf8'));

function writeLibrary(library, folder) {
  library.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  fs.writeFileSync(indexFile(folder), `[\n${library.map((tool) => JSON.stringify(tool)).join(',\n')}\n]\n`);
}

function writeProfile(entry, points, folder) {
  const place = path.join(folder, entry.id);
  fs.mkdirSync(place, { recursive: true });
  fs.writeFileSync(path.join(place, 'trace.json'), traceText(traceOf(entry, points)));
  fs.writeFileSync(path.join(place, 'profile.svg'), svg(entry, points));
  fs.writeFileSync(path.join(place, 'profile.dxf'), dxf(entry, points));
}

/**
 * Adds a tool, replaces the profile of one that is there, or marks one as printed. `by` is a GitHub user name and
 * `number` the request it came in with.
 */
export function publish({ tool, points, isFit }, by, number, folder = FOLDER) {
  const library = readLibrary(folder);
  const existing = library.find(({ id }) => id === tool.id);
  if (isFit) {
    existing.fits = true;
    writeLibrary(library, folder);
    return;
  }
  const credit = [...new Set([...(existing?.credit ?? []), `@${by}`])];
  const entry = { ...tool, width: Number(bounds(points).width.toFixed(1)), credit, fits: false, request: number };
  writeProfile(entry, points, folder);
  writeLibrary([...library.filter(({ id }) => id !== tool.id), { ...entry, path: pathOf(points) }], folder);
}

/** Changes the brand, part number or type of the tool that came in with a request. Gives back the tool, or a problem. */
export function correct(number, changes, folder = FOLDER) {
  const library = readLibrary(folder);
  const old = library.find(({ request }) => request === number);
  if (!old) return { problem: 'No profile in the library came from this request, or a newer request replaced it.' };
  const tool = { ...old, ...changes };
  tool.name = `${tool.brand} ${tool.part}`;
  tool.id = idFor(tool.brand, tool.part);
  if (!tool.id) return { problem: 'That leaves no name.' };
  if (library.some((other) => other !== old && other.id === tool.id)) {
    return { problem: `\`${tool.name}\` is already in the library.` };
  }
  const { outline } = JSON.parse(fs.readFileSync(path.join(folder, old.id, 'trace.json'), 'utf8'));
  fs.rmSync(path.join(folder, old.id), { recursive: true });
  writeProfile(tool, outline, folder);
  writeLibrary(
    library.map((other) => (other === old ? tool : other)),
    folder,
  );
  return { tool };
}
