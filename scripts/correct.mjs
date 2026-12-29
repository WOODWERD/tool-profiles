// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Runs when a reviewer replies with a correction such as "part: 97 72 180". On an open request it changes the form and
// checks it again. On one that is published it changes the profile in the library.
import { check } from './check-form.mjs';
import { api, commitToMain, event, isReviewer, publishPage } from './github.mjs';
import { FOLDER, correct } from './library.mjs';
import { correctForm, readCorrections, readForm } from './request.mjs';

const { issue, sender, comment } = event();
const { number } = issue;
const reply = (body) => api('POST', `issues/${number}/comments`, { body });

const { changes, problem } = readCorrections(comment.body);
if (!problem && !Object.keys(changes).length) process.exit(0); // it only starts like a correction
if (!(await isReviewer(sender))) process.exit(0);

if (problem) await reply(`Not changed. ${problem}`);
else if (issue.state === 'open') {
  const { title, body } = await api('GET', `issues/${number}`);
  const corrected = correctForm(body, changes);
  const nameIn = (form) => {
    const { brand, part } = readForm(form);
    return `${brand} ${part}`;
  };
  await api('PATCH', `issues/${number}`, {
    title: title.replace(nameIn(body), () => nameIn(corrected)),
    body: corrected,
  });
  await check({ number, body: corrected });
  await reply('Changed, and checked again. The result is in the first comment. Reply **approve** when it is right.');
} else {
  let result;
  await commitToMain(FOLDER, () => {
    result = correct(number, changes);
    return `Correct ${result.tool?.id} (#${number})`;
  });
  if (result.problem) await reply(`Not changed. ${result.problem}`);
  else {
    await reply(`Now \`${result.tool.name}\`, ${result.tool.kind}. It shows on the library page in about two minutes.`);
    publishPage();
  }
}
