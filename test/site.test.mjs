// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { MAX_PROFILE, formLink, profileForLink } from '../site/form-link.js';
import {
  KINDS,
  MEASURED_WITH,
  REQUESTS,
  bounds,
  fromText,
  problemsWith,
  settle,
  standUpright,
  toText,
  toolsIn,
} from '../site/profile.js';
import { driver } from './sample.mjs';

const file = (name) => fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('the form offers the same choices as the page', () => {
  const form = file('.github/ISSUE_TEMPLATE/share-profile.yml');
  for (const choice of [...KINDS, ...MEASURED_WITH, ...REQUESTS]) assert.ok(form.includes(`"${choice}"`), choice);
});

test('the form has only text fields, so a link can fill them in', () => {
  const form = file('.github/ISSUE_TEMPLATE/share-profile.yml');
  assert.ok(!form.includes('type: dropdown'));
});

test('the version is the same everywhere', () => {
  const [current] = /x\d+\.\d+\.\d+/.exec(file('CHANGELOG.md'));
  for (const page of ['site/index.html', 'site/guide.html']) {
    const found = file(page).match(/x\d+\.\d+\.\d+/g);
    assert.ok(found.length && found.every((version) => version === current), page);
  }
});

test('every picture on the pages is there, and none is left over', () => {
  const shown = new Set(['index', 'guide'].flatMap((page) => file(`site/${page}.html`).match(/guide\/[\w.-]+\.webp/g)));
  const there = fs.readdirSync(new URL('../site/guide/', import.meta.url)).map((name) => `guide/${name}`);
  assert.deepEqual([...shown].sort(), there.sort());
});

test('a profile survives the trip through the link', () => {
  const { text } = profileForLink(driver);
  const link = formLink('a/b', { title: 'T & c', profile: text });
  assert.equal(new URL(link).searchParams.get('profile'), text);
  assert.equal(new URL(link).searchParams.get('title'), 'T & c');
  assert.deepEqual(fromText(text), driver);
});

test('a very detailed profile is thinned until it fits, and stays true', () => {
  const circle = Array.from({ length: 4000 }, (_, i) => {
    const angle = (i / 4000) * 2 * Math.PI;
    return [100 + 100 * Math.cos(angle), 100 + 100 * Math.sin(angle)];
  });
  const { text } = profileForLink(circle);
  assert.ok(text.length <= MAX_PROFILE);
  assert.deepEqual(problemsWith(fromText(text), 200), []);
});

test('a tool from a set is stood upright at its true size', () => {
  const turn = 0.6;
  const leaning = driver.map(([x, y]) => [
    x * Math.cos(turn) - y * Math.sin(turn),
    x * Math.sin(turn) + y * Math.cos(turn),
  ]);
  const { width, height } = bounds(standUpright(leaning));
  assert.ok(Math.abs(height - 200) < 0.1 && Math.abs(width - 30) < 0.1);
  const [tool] = toolsIn({ units: 'mm', tools: [{ name: 'a', outline: leaning }] });
  assert.ok(Math.abs(bounds(tool.points).height - 200) < 0.1);
});

test('practice profiles are turned away', () => {
  assert.throws(() => toolsIn({ scale: 'practice', outline: driver }), /how big/);
  assert.throws(() => toolsIn({}), /no tool profile/);
});

test('every profile in the library is sound and has its files', () => {
  for (const tool of JSON.parse(file('site/profiles/index.json'))) {
    const trace = JSON.parse(file(`site/profiles/${tool.id}/trace.json`));
    assert.deepEqual(problemsWith(settle(trace.outline), tool.length), [], tool.id);
    assert.deepEqual(trace.credit, tool.credit, tool.id);
    assert.ok(!('home' in trace), tool.id);
    for (const name of ['profile.svg', 'profile.dxf']) assert.ok(file(`site/profiles/${tool.id}/${name}`), tool.id);
  }
});

test('text and points match', () => assert.equal(toText([[1, 2.5]]), '1,2.5'));

test('a tool keeps the length its file gives, and a wrong one is ignored', () => {
  const tool = (length) => ({ name: 'Driver', length, outline: driver });
  assert.deepEqual(
    toolsIn({ units: 'mm', tools: [tool(199.6), tool(120), tool(null)] }).map(({ length }) => length),
    [199.6, 200, 200],
  );
  assert.equal(toolsIn({ units: 'mm', ...tool(200) })[0].length, 200);
});
