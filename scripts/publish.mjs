// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Runs when a reviewer replies "approve" or adds the `approved` label. Publishes exactly what the check drew, and nothing that changed since.
import {
  HOW_TO_CORRECT,
  api,
  checkComment,
  commitToMain,
  event,
  fingerprintIn,
  isApproval,
  isReviewer,
  publishPage,
  setLabel,
} from './github.mjs';
import { FOLDER, publish, readLibrary } from './library.mjs';
import { readRequest } from './request.mjs';

const { issue, sender, comment } = event();
const { number } = issue;

if (comment && !isApproval(comment.body)) process.exit(0); // it only starts like one

async function refuse(reason) {
  await setLabel(number, 'approved', false);
  await api('POST', `issues/${number}/comments`, { body: `Not published. ${reason}` });
  process.exit(0);
}

if (!(await isReviewer(sender))) await refuse('Only a reviewer can approve a profile.');

const checked = fingerprintIn(await checkComment(number));
if (!checked) await refuse('The check has not finished yet. Approve it again once the drawing is there.');

let request;
await commitToMain(FOLDER, async () => {
  request = await readRequest(issue.body, readLibrary());
  if (request.fingerprint !== checked) {
    await refuse('The form changed after it was checked. Look at the new drawing, then approve it again.');
  }
  if (request.problems.length) await refuse(request.problems.join(' '));
  publish(request, issue.user.login, number);
  return `${request.isFit ? 'Mark as printed' : 'Add'} ${request.tool.id} (#${number})`;
});

const later = request.isFit ? '' : `\n\nFor the reviewer: to correct its name or type later, ${HOW_TO_CORRECT} here.`;
await setLabel(number, 'approved', true);
await api('POST', `issues/${number}/comments`, {
  body: `Published as \`${request.tool.id}\`. Thank you. It shows on the library page in about two minutes.${later}`,
});
await api('PATCH', `issues/${number}`, { state: 'closed', state_reason: 'completed' });
publishPage();
