// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
//
// Links to the GitHub form with its fields filled in. The names are the ids in .github/ISSUE_TEMPLATE/share-profile.yml.
import { settle, simplify, toText } from './profile.js';

/** GitHub refuses links that are too long and doesn't publish the limit, so profiles are kept well short of 8,000. */
export const MAX_PROFILE = 5500;

/** The profile as text, with fewer points if it would make the link too long. Gives back null if nothing is enough. */
export function profileForLink(points) {
  for (const tolerance of [0, 0.03, 0.06, 0.1, 0.15, 0.2]) {
    const text = toText(settle(tolerance ? simplify(points, tolerance) : points));
    if (text.length <= MAX_PROFILE) return { text, tolerance };
  }
  return null;
}

export function formLink(repo, fields) {
  const title = fields.title || 'Profile';
  const pairs = Object.entries({ template: 'share-profile.yml', ...fields, title });
  const query = pairs
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(value).replace(/%2C/g, ',').replace(/%20/g, '+')}`);
  return `https://github.com/${repo}/issues/new?${query.join('&')}`;
}
