// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
import { REPO } from './config.js';
import { formLink, profileForLink } from './form-link.js';
import {
  KINDS,
  MEASURED_WITH,
  REQUESTS,
  bounds,
  idFor,
  lengthFrom,
  pathOf,
  problemsWith,
  scaleTo,
  settle,
  toolsIn,
} from './profile.js';

const byId = (id) => document.getElementById(id);
const GRID_CTRL = '../grid-ctrl/';
const GRID_CTRL_INBOX = 'gridctrl.inbox'; // where Grid Ctrl looks for a tool handed to it
const INBOX = 'toolprofiles.inbox'; // where Trace Ctrl leaves a tool to share, then opens this page at #inbox

function make(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

function picture(path, width, height, box = { width, height }) {
  const svgNode = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return node;
  };
  const left = -(box.width - width) / 2;
  const top = -(box.height - height) / 2;
  const drawing = svgNode('svg', { viewBox: `${left} ${top} ${box.width} ${box.height}`, 'aria-hidden': 'true' });
  drawing.append(svgNode('path', { d: path }));
  return drawing;
}

for (const link of document.querySelectorAll('[data-repo]')) {
  link.href = `https://github.com/${REPO}${link.dataset.repo}`;
}

/* ---------- the library ---------- */

const FEW = 8; // up to this many tools can be taken in at a glance, without a search
let tools = [];
let kind = 'All';
let pickedId = '';

const size = (tool) => `${tool.length} × ${tool.width} mm`;
const marks = (tool) => [
  ...(tool.measured ? [make('span', { className: 'mark' }, 'Measured')] : []),
  ...(tool.fits ? [make('span', { className: 'mark ok' }, 'Printed, fits')] : []),
];

function showShelf() {
  const words = byId('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (tool) => {
    const text = `${tool.name} ${tool.kind} ${tool.id.replaceAll('-', '')}`.toLowerCase();
    return (kind === 'All' || tool.kind === kind) && words.every((word) => text.includes(word));
  };
  const found = tools.filter(matches);

  byId('find').hidden = tools.length <= FEW;
  const kinds = ['All', ...KINDS.filter((name) => tools.some((tool) => tool.kind === name))];
  byId('kinds').replaceChildren(
    ...kinds.map((name) => {
      const button = make('button', { type: 'button', onclick: () => chooseKind(name) }, name);
      button.setAttribute('aria-pressed', String(name === kind));
      return button;
    }),
  );

  // One scale for everything on the shelf, so a small tool looks small.
  const box = {
    width: Math.max(60, ...found.map((tool) => tool.width)),
    height: Math.max(100, ...found.map((tool) => tool.length)),
  };
  byId('shelf').replaceChildren(
    ...found.map((tool) => {
      const card = make(
        'button',
        { type: 'button', className: 'tool', onclick: () => pick(tool.id) },
        picture(tool.path, tool.width, tool.length, box),
        make('b', {}, tool.name),
        make('span', { className: 'mono' }, size(tool)),
        make('span', { className: 'marks' }, ...marks(tool)),
      );
      card.dataset.id = tool.id;
      return card;
    }),
  );
  if (!tools.length) byId('count').textContent = 'No profiles here yet. Yours could be the first.';
  else if (!found.length) byId('count').textContent = 'No profile for that tool yet. Trace yours and share it below.';
  else
    byId('count').textContent =
      `${found.length} ${found.length === 1 ? 'tool' : 'tools'}, drawn to one scale. Pick one to make a bin or download its profile.`;
  showPicked(found.find((tool) => tool.id === pickedId) || found[0]);
}

function chooseKind(name) {
  kind = name;
  showShelf();
  byId('kinds').querySelector('[aria-pressed="true"]')?.focus();
}

function pick(id) {
  pickedId = id;
  showPicked(tools.find((tool) => tool.id === id));
  byId('picked').scrollIntoView({ block: 'nearest' });
}

function showPicked(tool) {
  const place = byId('picked');
  place.hidden = !tool;
  if (!tool) return;
  for (const card of byId('shelf').children) card.classList.toggle('here', card.dataset.id === tool.id);
  const file = (name) => `profiles/${tool.id}/${name}`;
  const request = (what) =>
    formLink(REPO, {
      title: `${what}: ${tool.name}`,
      request: what,
      brand: tool.brand,
      part: tool.part,
      kind: tool.kind,
    });
  // The request it came in with, where a reviewer can correct it by replying.
  const link = { href: `https://github.com/${REPO}/issues/${tool.request}`, target: '_blank', rel: 'noopener' };
  const nameLink = tool.request ? [make('a', link, 'Correct the name')] : [];
  const bin = make('button', { type: 'button', className: 'button main' }, 'Make a bin in Grid Ctrl');
  bin.onclick = () => openInGridCtrl(file('trace.json'));
  place.replaceChildren(
    make(
      'div',
      {},
      make('h2', {}, tool.name),
      make(
        'p',
        { className: 'help' },
        `${tool.kind}, ${size(tool)}. Traced by ${tool.credit.join(', ')}. `,
        ...nameLink,
      ),
      make('p', { className: 'help', id: 'binError', hidden: true }),
    ),
    make(
      'div',
      { className: 'actions' },
      bin,
      make('a', { className: 'button', href: file('profile.svg'), download: `${tool.id}.svg` }, 'SVG'),
      make('a', { className: 'button', href: file('profile.dxf'), download: `${tool.id}.dxf` }, 'DXF'),
      make(
        'a',
        { className: 'button', href: request(REQUESTS[1]), target: '_blank', rel: 'noopener' },
        'Suggest a fix',
      ),
      make('a', { className: 'button', href: request(REQUESTS[2]), target: '_blank', rel: 'noopener' }, 'It fits'),
    ),
  );
}

async function openInGridCtrl(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw Error(response.statusText);
    localStorage.setItem(GRID_CTRL_INBOX, JSON.stringify(await response.json()));
    location.href = `${GRID_CTRL}#inbox`;
  } catch {
    byId('binError').textContent = 'That profile could not be passed to Grid Ctrl. Download the SVG and open it there.';
    byId('binError').hidden = false;
  }
}

async function load() {
  try {
    // GitHub keeps copies for ten minutes. A new address each minute gets past them, so new profiles show up.
    const response = await fetch(`profiles/index.json?${Math.floor(Date.now() / 60000)}`);
    if (!response.ok) throw Error(response.statusText);
    tools = await response.json();
    showShelf();
  } catch {
    byId('count').textContent = 'The profiles could not be loaded. Reload the page to try again.';
  }
}
byId('search').oninput = showShelf;

/* ---------- sharing ---------- */

let traced = []; // the tools in the opened file

const option = (value, text = value) => make('option', { value }, text);
byId('kind').append(option('', 'Choose one'), ...KINDS.map((name) => option(name)));
byId('how').append(option('', 'Choose one'), ...MEASURED_WITH.map((name) => option(name)));

function showError(message) {
  byId('shareError').textContent = message;
  byId('shareError').hidden = !message;
}

async function openFile(file) {
  if (file) openTrace(await file.text(), file.name);
}

/** Takes the tool Trace Ctrl left, once. Without one the page opens as usual. */
function openInbox() {
  if (location.hash !== '#inbox') return;
  history.replaceState(null, '', '#share');
  let text = null;
  try {
    text = localStorage.getItem(INBOX);
    localStorage.removeItem(INBOX);
  } catch {
    // storage is turned off, so nothing could have been left
  }
  if (text) openTrace(text, 'From Trace Ctrl');
  else showError('Nothing came across from Trace Ctrl. Save its tool file and open it here.');
  byId('share').scrollIntoView();
}

function openTrace(text, title) {
  try {
    let trace;
    try {
      trace = JSON.parse(text);
    } catch {
      throw Error('That is not a tool file from Trace Ctrl.');
    }
    traced = toolsIn(trace);
    showError('');
    byId('dropTitle').textContent = title;
    byId('which').replaceChildren(...traced.map((tool, i) => option(String(i), tool.name)));
    byId('whichField').hidden = traced.length < 2;
    byId('shareForm').hidden = false;
    byId('steps').hidden = true;
    chooseTraced();
  } catch (error) {
    byId('shareForm').hidden = true;
    showError(error.message);
  }
}

function chooseTraced() {
  const tool = traced[Number(byId('which').value) || 0];
  const [brand, ...rest] = tool.name.trim().split(/\s+/);
  byId('brand').value = rest.length ? brand : '';
  byId('part').value = rest.length ? rest.join(' ') : tool.name;
  byId('length').value = tool.length;
  byId('how').value = '';
  showShare();
}

/** Draws the profile at the typed length and keeps the link up to date. */
function showShare() {
  const tool = traced[Number(byId('which').value) || 0];
  if (!tool) return;
  const value = (id) => byId(id).value.trim();
  const length = lengthFrom(value('length'));
  const drawn = bounds(tool.points).height;
  const points = settle(length ? scaleTo(tool.points, length) : tool.points);
  const { width, height } = bounds(points);
  byId('sharePicture').replaceChildren(
    picture(pathOf(points), width, height),
    make('span', { className: 'mono' }, `${height.toFixed(1)} × ${width.toFixed(1)} mm`),
  );

  const profile = length && profileForLink(scaleTo(tool.points, length));
  const already = tools.some((other) => other.id === idFor(value('brand'), value('part')));
  let missing = '';
  if (!value('brand') || !value('part')) missing = 'Add the brand and the part number.';
  else if (!value('kind')) missing = 'Choose the type of tool.';
  else if (!length) missing = 'Type the length you measured.';
  else if (!value('how')) missing = 'Choose what you measured the length with.';
  else if (!profile) missing = 'This profile has too much detail to share. Simplify it in Trace Ctrl.';
  else [missing = ''] = problemsWith(points, length);

  let note = missing;
  if (!note && already) note = 'This tool is already here, so this will be sent as a fix.';
  if (!note && Math.abs(length - drawn) > 0.5)
    note = `The profile will be sized from ${drawn.toFixed(1)} to ${length} mm.`;
  byId('shareNote').textContent = note;

  const send = byId('send');
  if (missing) {
    send.removeAttribute('href');
    send.setAttribute('aria-disabled', 'true');
    return;
  }
  send.removeAttribute('aria-disabled');
  send.href = formLink(REPO, {
    title: `Profile: ${value('brand')} ${value('part')}`,
    request: REQUESTS[already ? 1 : 0],
    brand: value('brand'),
    part: value('part'),
    kind: value('kind'),
    length: String(length),
    how: value('how'),
    profile: profile.text,
  });
}

byId('file').onchange = (event) => openFile(event.target.files[0]);
byId('which').onchange = chooseTraced;
byId('shareForm').oninput = (event) => event.target.id !== 'which' && showShare();
byId('shareForm').onsubmit = (event) => event.preventDefault();

await load();
openInbox();
window.addEventListener('hashchange', openInbox);
