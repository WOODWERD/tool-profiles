// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Checks a filled-in form, draws the profile and says so in one comment.
import { HOW_TO_CORRECT, api, checkComment, markFor, setLabel } from './github.mjs';
import { readLibrary } from './library.mjs';
import { draw } from './png.mjs';
import { readRequest } from './request.mjs';

const PREVIEWS = 'previews';

async function savePicture(points, name, number) {
  try {
    await api('GET', `git/ref/heads/${PREVIEWS}`);
  } catch (error) {
    if (error.status !== 404) throw error;
    const content = 'Drawings of shared profiles, made by the check. Safe to delete.\n';
    const tree = await api('POST', 'git/trees', {
      tree: [{ path: 'README.md', mode: '100644', type: 'blob', content }],
    });
    const commit = await api('POST', 'git/commits', {
      message: 'Start the previews branch',
      tree: tree.sha,
      parents: [],
    });
    await api('POST', 'git/refs', { ref: `refs/heads/${PREVIEWS}`, sha: commit.sha });
  }
  await api('PUT', `contents/${name}`, {
    branch: PREVIEWS,
    message: `Drawing for #${number}`,
    content: draw(points).toString('base64'),
  }).catch((error) => {
    if (error.status !== 422) throw error; // the same drawing is already there
  });
  return `https://github.com/${process.env.GITHUB_REPOSITORY}/blob/${PREVIEWS}/${name}?raw=true`;
}

export async function check({ number, body: form }) {
  const { tool, points, isFit, existing, problems, notes, fingerprint } = await readRequest(form, readLibrary());
  const isDrawable = points && !problems.some((problem) => /points|mm long|thin/.test(problem));
  const lines = [markFor(fingerprint)];
  if (problems.length) {
    lines.push('**This needs a fix before it can be added.** Edit the form above and it will be checked again.', '');
    lines.push(...problems.map((problem) => `- ${problem}`));
  } else {
    const what = isFit ? 'A bin fits' : existing ? 'A fix' : 'A new tool';
    lines.push(`**All checks passed.** ${what}: \`${tool.name}\``, '');
    if (!isFit) lines.push(`- ${tool.kind}, ${tool.length} mm long`);
    lines.push(...notes.map((note) => `- ${note}`));
    lines.push('', 'For the reviewer: is it the tool it says it is? Reply **approve** to publish it.');
    if (!isFit) lines.push(`To correct its name or type first, ${HOW_TO_CORRECT}.`);
  }
  if (isDrawable) {
    const url = await savePicture(points, `${number}-${fingerprint}.png`, number);
    lines.push('', `![The profile over a 10 mm grid](${url})`);
  }

  const body = lines.join('\n');
  const earlier = await checkComment(number);
  if (earlier) await api('PATCH', `issues/comments/${earlier.id}`, { body });
  else await api('POST', `issues/${number}/comments`, { body });
  await setLabel(number, 'needs a fix', problems.length > 0);
}
