// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { correct, publish, readLibrary } from '../scripts/library.mjs';
import { draw } from '../scripts/png.mjs';
import { isApproval } from '../scripts/github.mjs';
import { correctForm, readCorrections, readRequest } from '../scripts/request.mjs';
import { driver, form } from './sample.mjs';

const read = (changes, library = [], getFile) => readRequest(form(changes), library, getFile);
const here = [{ id: 'acme-sd-200' }];

test('a good form passes', async () => {
  const { problems, tool, points } = await read();
  assert.deepEqual(problems, []);
  assert.equal(tool.id, 'acme-sd-200');
  assert.equal(tool.measured, true);
  assert.deepEqual(points, driver);
});

test('what is wrong is named', async () => {
  const cases = [
    [{ License: '- [ ] I traced this myself' }, /not ticked/],
    [{ 'Length in mm': '150' }, /200 mm long, but the length given is 150/],
    [{ 'Length in mm': '_No response_' }, /length is missing/],
    [{ Profile: '_No response_' }, /profile is missing/],
    [{ Profile: '1,2 banana' }, /could not be read/],
    [{ Profile: '0,0 50,200 50,0 0,200 0,150 0,120 0,100 0,60 0,30' }, /crosses itself/],
    [{ 'Type of tool': 'Spaceship' }, /type of tool/],
    [{ Brand: '///', 'Part number': '..' }, /part number is missing/],
    [{ 'What are you sharing?': 'A bin I printed fits' }, /not in the library/],
  ];
  for (const [changes, expected] of cases) assert.match((await read(changes)).problems.join(' '), expected);
  assert.match((await read({}, here)).problems.join(' '), /already in the library/);
});

test('an attached file is read, and only from GitHub', async () => {
  const asked = [];
  const getFile = async (url) => {
    asked.push(url);
    return JSON.stringify({ home: 'Drawer 2', outline: driver });
  };
  const attach = (url) => ({ Profile: '_No response_', 'Or drop in a trace.json': `[trace.json](${url})` });
  const good = await read(attach('https://github.com/user-attachments/files/12/trace.json'), [], getFile);
  assert.deepEqual(good.problems, []);
  assert.ok(!JSON.stringify(good).includes('Drawer'));
  await read(attach('https://example.com/user-attachments/files/12/trace.json'), [], getFile);
  assert.equal(asked.length, 1);
});

test('names cannot carry markup or leave the folder', async () => {
  const { tool } = await read({ Brand: '`@someone` <img src=x>', 'Part number': '../../etc' });
  assert.doesNotMatch(tool.name, /[`<>]/);
  assert.match(tool.id, /^[a-z0-9-]+$/);
});

test('a later heading in the text cannot replace an answer', async () => {
  const { tool } = await readRequest(`${form()}\n\n### Brand\n\nOther`, []);
  assert.equal(tool.brand, 'Acme');
});

test('any change to the form changes its fingerprint', async () => {
  const first = (await read()).fingerprint;
  assert.equal((await read()).fingerprint, first);
  assert.notEqual((await read({ 'Part number': 'SD 201' })).fingerprint, first);
  assert.notEqual((await read({ 'Length in mm': '200.2' })).fingerprint, first);
});

test('publishing adds, then fixes, then marks as printed', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'profiles-'));
  fs.writeFileSync(path.join(folder, 'index.json'), '[]');
  publish(await read(), 'first', 1, folder);
  publish(await read({ 'What are you sharing?': 'A fix to a profile already here' }, here), 'second', 2, folder);
  publish(await read({ 'What are you sharing?': 'A bin I printed fits' }, here), 'third', 3, folder);
  const [tool, ...others] = readLibrary(folder);
  assert.equal(others.length, 0);
  assert.deepEqual(tool.credit, ['@first', '@second']);
  assert.equal(tool.fits, true);
  assert.equal(tool.request, 2);
  const trace = JSON.parse(fs.readFileSync(path.join(folder, tool.id, 'trace.json')));
  assert.equal(trace.format, 1);
  assert.deepEqual(trace.outline, driver);
  assert.match(fs.readFileSync(path.join(folder, tool.id, 'profile.dxf'), 'utf8'), /EOF\n$/);
  fs.rmSync(folder, { recursive: true });
});

test('the drawing is a PNG', () => {
  assert.equal(draw(driver).subarray(1, 4).toString(), 'PNG');
});

test('only a plain "approve" is an approval', () => {
  for (const reply of ['approve', 'Approve', 'Approved.', 'approve \r\n\r\nOn Sunday, someone wrote:']) {
    assert.ok(isApproval(reply), reply);
  }
  for (const reply of ['approve?', 'approve this later', 'do not approve', 'approver', '']) {
    assert.ok(!isApproval(reply), reply);
  }
});

test('a reply with a correction is read', () => {
  const { changes } = readCorrections('Part number: 97 72 180\r\nbrand :  KNIPEX\ntype: pliers\n\nthanks');
  assert.deepEqual(changes, { part: '97 72 180', brand: 'KNIPEX', kind: 'Pliers' });
  assert.deepEqual(readCorrections('part of a set, I think').changes, {});
  assert.match(readCorrections('type: hammer').problem, /one of these/);
});

test('correcting a form changes only those fields, and it still passes', async () => {
  const changes = { part: '97 72 180', kind: 'Pliers' };
  const { tool, points, problems } = await readRequest(correctForm(form(), changes), []);
  assert.deepEqual(problems, []);
  assert.equal(tool.name, 'Acme 97 72 180');
  assert.equal(tool.kind, 'Pliers');
  assert.deepEqual(points, driver);
  assert.equal(correctForm(form(), {}), form());
});

test('correcting a published tool moves it and keeps the rest', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'profiles-'));
  fs.writeFileSync(path.join(folder, 'index.json'), '[]');
  publish(await read(), 'first', 1, folder);
  publish(await read({ 'Part number': 'SD 300' }), 'second', 2, folder);
  const before = readLibrary(folder).find(({ request }) => request === 1);
  assert.equal(correct(1, { part: '97 72 180' }, folder).tool.id, 'acme-97-72-180');
  const after = readLibrary(folder).find(({ request }) => request === 1);
  assert.deepEqual(after, { ...before, id: 'acme-97-72-180', part: '97 72 180', name: 'Acme 97 72 180' });
  assert.deepEqual(fs.readdirSync(folder).sort(), ['acme-97-72-180', 'acme-sd-300', 'index.json']);
  const trace = JSON.parse(fs.readFileSync(path.join(folder, after.id, 'trace.json')));
  assert.equal(trace.name, after.name);
  assert.deepEqual(trace.outline, driver);
  assert.match(correct(1, { part: 'SD 300' }, folder).problem, /already in the library/);
  assert.match(correct(9, { part: 'x' }, folder).problem, /No profile/);
  assert.equal(correct(1, { kind: 'Pliers' }, folder).tool.kind, 'Pliers');
  fs.rmSync(folder, { recursive: true });
});
