// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
import { toText } from '../site/profile.js';

/** A made-up screwdriver, 200 mm long. */
export const driver = [
  [12, 0],
  [18, 0],
  [18, 100],
  [30, 110],
  [28, 130],
  [30, 150],
  [30, 190],
  [24, 200],
  [6, 200],
  [0, 190],
  [0, 150],
  [2, 130],
  [0, 110],
  [12, 100],
];

/** The issue GitHub makes from the form. */
export function form(changes = {}) {
  const fields = {
    'What are you sharing?': 'A new tool',
    Brand: 'Acme',
    'Part number': 'SD 200',
    'Type of tool': 'Drivers',
    'Length in mm': '200',
    'Measured with': 'Caliper',
    Profile: `\`\`\`text\n${toText(driver)}\n\`\`\``,
    'Or drop in a trace.json': '_No response_',
    License: '- [X] I traced this myself from a tool in my hands, and I share it under CC BY-SA 4.0.',
    ...changes,
  };
  return Object.entries(fields)
    .map(([heading, value]) => `### ${heading}\n\n${value}`)
    .join('\n\n');
}
