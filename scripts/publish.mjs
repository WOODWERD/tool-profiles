// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Runs when a reviewer replies "approve" or adds the `approved` label. Publishes exactly what the check drew, and nothing that changed since.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { api, checkComment, event, fingerprintIn, isApproval, setLabel } from './github.mjs';
import { FOLDER, publish, readLibrary } from './library.mjs';
import { readRequest } from './request.mjs';

const TRIES = 5;
const { issue, sender, comment } = event();
const { number } = issue;
const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'inherit'] }).toString();

if (comment && !isApproval(comment.body)) process.exit(0); // it only starts like one

async function refuse(reason) {
  await setLabel(number, 'approved', false);
  await api('POST', `issues/${number}/comments`, { body: `Not published. ${reason}` });
  process.exit(0);
}

const { permission } = await api('GET', `collaborators/${encodeURIComponent(sender.login)}/permission`);
if (!['admin', 'write'].includes(permission)) await refuse('Only a reviewer can approve a profile.');

const checked = fingerprintIn(await checkComment(number));
if (!checked) await refuse('The check has not finished yet. Approve it again once the drawing is there.');
git('config', 'user.name', 'github-actions[bot]');
git('config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com');

let request;
for (let attempt = 1; ; attempt++) {
  request = await readRequest(issue.body, readLibrary());
  if (request.fingerprint !== checked) {
    await refuse('The form changed after it was checked. Look at the new drawing, then approve it again.');
  }
  if (request.problems.length) await refuse(request.problems.join(' '));
  publish(request, issue.user.login);
  git('add', FOLDER);
  if (!git('status', '--porcelain', FOLDER).trim()) break; // it is there already
  git('commit', '-m', `${request.isFit ? 'Mark as printed' : 'Add'} ${request.tool.id} (#${number})`);
  try {
    git('push', 'origin', 'HEAD:main');
    break;
  } catch (error) {
    if (attempt === TRIES) throw error;
    git('fetch', 'origin', 'main'); // another profile got in first, so start again from there
    git('reset', '--hard', 'origin/main');
  }
}

await setLabel(number, 'approved', true);
await api('POST', `issues/${number}/comments`, {
  body: `Published as \`${request.tool.id}\`. Thank you. It shows on the library page in about two minutes.`,
});
await api('PATCH', `issues/${number}`, { state: 'closed', state_reason: 'completed' });
fs.appendFileSync(process.env.GITHUB_OUTPUT, 'published=yes\n');
