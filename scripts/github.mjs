// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// The few GitHub calls the checks need, and the event that started them.
import { execFileSync } from 'node:child_process';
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

/** Whether someone may review: they can write to this repo. */
export async function isReviewer({ login }) {
  const { permission } = await api('GET', `collaborators/${encodeURIComponent(login)}/permission`);
  return ['admin', 'write'].includes(permission);
}

const TRIES = 5;
const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString();

/** Runs `change`, which edits files in `folder` and gives back a commit message, then pushes the result to main. */
export async function commitToMain(folder, change) {
  git('config', 'user.name', 'github-actions[bot]');
  git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');
  for (let attempt = 1; ; attempt++) {
    const message = await change();
    git('add', folder);
    if (!git('status', '--porcelain', folder).trim()) return; // it is there already
    git('commit', '-m', message);
    try {
      git('push', 'origin', 'HEAD:main');
      return;
    } catch (error) {
      if (attempt === TRIES) throw error;
      git('fetch', 'origin', 'main'); // another change got in first, so start again from there
      git('reset', '--hard', 'origin/main');
    }
  }
}

/** Tells the workflow to publish the page. */
export const publishPage = () => fs.appendFileSync(process.env.GITHUB_OUTPUT, 'published=yes\n');

export const HOW_TO_CORRECT = 'reply with a line such as `part: 97 72 180`, `brand: KNIPEX` or `type: Pliers`';
