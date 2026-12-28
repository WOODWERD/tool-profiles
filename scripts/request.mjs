// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
//
// Reads a filled-in form and decides whether it can be published. The form's text comes from strangers: nothing in it
// is run, and only checked values leave this file.
import { createHash } from 'node:crypto';
import {
  KINDS,
  MEASURED_WITH,
  REQUESTS,
  bounds,
  fromText,
  idFor,
  lengthFrom,
  plain,
  problemsWith,
  settle,
} from '../site/profile.js';

const MAX_FILE = 1_000_000;
const ATTACHMENT = /https:\/\/github\.com\/user-attachments\/files\/\d+\/[\w.-]+/;
const HEADINGS = {
  'What are you sharing?': 'request',
  Brand: 'brand',
  'Part number': 'part',
  'Type of tool': 'kind',
  'Length in mm': 'length',
  'Measured with': 'how',
  Profile: 'profile',
  'Or drop in a trace.json': 'file',
  License: 'license',
};

/** Splits the issue GitHub makes from the form back into its fields. Unknown headings are ignored. */
export function readForm(body) {
  const fields = {};
  for (const part of String(body).replace(/\r/g, '').split(/^### /m).slice(1)) {
    const [heading, ...lines] = part.split('\n');
    const name = HEADINGS[heading.trim()];
    if (!name || name in fields) continue;
    const value = lines
      .join('\n')
      .trim()
      .replace(/^```\w*\n([\s\S]*?)\n?```$/, '$1')
      .trim();
    fields[name] = value === '_No response_' ? '' : value;
  }
  return fields;
}

/** The choice that was typed, whatever its capitals. The form's fields are all text. */
const chosen = (choices, typed = '') => choices.find((choice) => choice.toLowerCase() === typed.toLowerCase());

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) return null;
  const text = await response.text();
  return text.length > MAX_FILE ? null : text;
}

/**
 * Gives back { request, tool, points, problems, notes, fingerprint }. `library` is the list in site/profiles/index.json.
 * `points` is null when the request only says that a bin fits.
 */
export async function readRequest(body, library, getFile = download) {
  const fields = readForm(body);
  const problems = [];
  const notes = [];

  const request = REQUESTS.indexOf(chosen(REQUESTS, fields.request));
  const [isNew, isFix, isFit] = [request === 0, request === 1, request === 2];
  if (request < 0) problems.push(`"What are you sharing?" has to be one of these: ${REQUESTS.join(', ')}.`);

  const brand = plain(fields.brand, 40);
  const part = plain(fields.part, 60);
  const id = brand && part ? idFor(brand, part) : '';
  if (!id) problems.push('The brand or the part number is missing.');
  const existing = library.find((tool) => tool.id === id);
  if (isNew && existing) problems.push('This tool is already in the library. To improve it, send it as a fix.');
  if ((isFix || isFit) && id && !existing) problems.push('That tool is not in the library yet. Send it as a new tool.');

  const kind = chosen(KINDS, fields.kind);
  if (!kind) problems.push(`The type of tool has to be one of these: ${KINDS.join(', ')}.`);
  if (!/^- \[x\] I traced this myself/im.test(fields.license ?? '')) problems.push('The license box is not ticked.');

  let points = null;
  const length = lengthFrom(fields.length);
  const measured = MEASURED_WITH.slice(0, 2).includes(chosen(MEASURED_WITH, fields.how));
  if (!isFit) {
    let text = fields.profile;
    const url = !text && ATTACHMENT.exec(fields.file ?? '')?.[0];
    if (url) text = await getFile(url);
    points = text ? fromText(text) : null;
    if (points) {
      points = settle(points);
      problems.push(...problemsWith(points, length));
      const { width, height } = bounds(points);
      if (width > height) problems.push('The profile is lying on its side. Its longest side should run up and down.');
    } else problems.push(text ? 'The profile could not be read.' : 'The profile is missing.');
    if (!measured) notes.push('The length was not measured by hand, so it gets no "Measured" mark.');
  }

  const tool = { id, name: `${brand} ${part}`, brand, part, kind, length, measured };
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([request, tool, points]))
    .digest('hex')
    .slice(0, 20);
  return { request, isFit, tool, points, existing, problems, notes, fingerprint };
}
