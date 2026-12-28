// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// The few GitHub calls the checks need, and the event that started them.
import fs from 'node:fs';

export const event = () => JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));

export async function api(method, path, body) {
  const response = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'user-agent': 'tool-profiles',
    },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    throw Object.assign(Error(`${method} ${path}: ${response.status} ${await response.text()}`), {
      status: response.status,
    });
  }
  return response.status === 204 ? null : response.json();
}

const MARK = '<!-- profile-check';

/** The check's own comment on a request, or undefined. Only one written by this repo's workflow counts. */
export async function checkComment(number) {
  for (let page = 1; ; page++) {
    const comments = await api('GET', `issues/${number}/comments?per_page=100&page=${page}`);
    const found = comments.find(({ user, body }) => user.login === 'github-actions[bot]' && body.startsWith(MARK));
    if (found || comments.length < 100) return found;
  }
}
export const markFor = (fingerprint) => `${MARK} ${fingerprint} -->`;
export const fingerprintIn = (comment) => /^<!-- profile-check ([0-9a-f]+) -->/.exec(comment?.body ?? '')?.[1];

/** Whether a reply is an approval: its first line is "approve" or "approved" and nothing else. */
export const isApproval = (reply) => /^\s*approved?[.!]?[^\S\n]*(\n|$)/i.test(reply);

export async function setLabel(number, name, on) {
  if (on) return api('POST', `issues/${number}/labels`, { labels: [name] });
  return api('DELETE', `issues/${number}/labels/${encodeURIComponent(name)}`).catch((error) => {
    if (error.status !== 404) throw error; // it wasn't there
  });
}
