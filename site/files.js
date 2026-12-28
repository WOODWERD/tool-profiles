// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// The files kept for each profile. trace.json has the layout Trace Ctrl writes and Grid Ctrl reads.
import { bounds, pathOf } from './profile.js';

export const LICENSE = 'CC-BY-SA-4.0';
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapeText = (text) => String(text).replace(/[&<>"]/g, (character) => ESCAPES[character]);

export function traceOf(tool, points) {
  const { width } = bounds(points);
  return {
    format: 1,
    id: tool.id,
    name: tool.name,
    units: 'mm',
    length: tool.length,
    width: Number(width.toFixed(1)),
    thickness: null,
    scale: tool.measured ? 'typed length' : 'not measured',
    clearance: 0,
    madeBy: 'Tool Profiles',
    license: LICENSE,
    credit: tool.credit,
    outline: points,
  };
}

/** The trace as text, with each point on one line. */
export const traceText = (trace) =>
  `${JSON.stringify(trace, null, 1).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)\s+\]/g, '[$1,$2]')}\n`;

const creditLine = (tool) => `Traced by ${tool.credit.join(', ')}. ${LICENSE}.`;

export function svg(tool, points) {
  const { width, height } = bounds(points);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">` +
    `<title>${escapeText(tool.name)}</title><desc>${escapeText(creditLine(tool))}</desc>` +
    `<path d="${pathOf(points)}" fill="none" stroke="#000" stroke-width="0.1"/></svg>\n`
  );
}

/** A DXF (R12) with one closed polyline. DXF is pairs of lines: a code, then its value. */
export function dxf(tool, points) {
  const { height } = bounds(points);
  const pairs = [
    [999, creditLine(tool)],
    [0, 'SECTION'],
    [2, 'HEADER'],
    [9, '$ACADVER'],
    [1, 'AC1009'],
    [9, '$INSUNITS'],
    [70, 4], // millimeters
    [0, 'ENDSEC'],
    [0, 'SECTION'],
    [2, 'ENTITIES'],
    [0, 'POLYLINE'],
    [8, 'OUTLINE'],
    [66, 1],
    [70, 1],
    [10, 0],
    [20, 0],
    [30, 0],
  ];
  for (const [x, y] of points) {
    pairs.push([0, 'VERTEX'], [8, 'OUTLINE'], [10, x], [20, Number((height - y).toFixed(3))], [30, 0]);
  }
  pairs.push([0, 'SEQEND'], [8, 'OUTLINE'], [0, 'ENDSEC'], [0, 'EOF']);
  return `${pairs.flat().join('\n')}\n`;
}
