// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
//
// What a profile is and when it is good enough. The page and the check on GitHub both use this file, so they agree.
// A profile is a list of [x, y] points in mm, closed from the last back to the first, with y down and the tool upright.

export const KINDS = ['Pliers', 'Cutters', 'Drivers', 'Wrenches', 'Measuring', 'Other'];
export const MEASURED_WITH = ['Ruler or tape', 'Caliper', 'Not measured'];
export const REQUESTS = ['A new tool', 'A fix to a profile already here', 'A bin I printed fits'];

const MIN_POINTS = 8;
const MAX_POINTS = 5000;
const MIN_LENGTH = 10;
const MAX_LENGTH = 1200;
const MIN_WIDTH = 1;

const round = (value, digits) => Number(value.toFixed(digits)) + 0;

export function bounds(points) {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { left, top, width: right - left, height: bottom - top };
}

/** Moves the profile to start at 0, 0 and rounds it. */
export function settle(points, digits = 1) {
  const { left, top } = bounds(points);
  const moved = points.map(([x, y]) => [round(x - left, digits), round(y - top, digits)]);
  return moved.filter(([x, y], i) => {
    const [px, py] = moved[(i || moved.length) - 1];
    return x !== px || y !== py;
  });
}

export const scaleTo = (points, length) => {
  const factor = length / bounds(points).height;
  return points.map(([x, y]) => [x * factor, y * factor]);
};

/** Turns a tool that lay at an angle in a photo so that it stands upright: the turn that makes it narrowest. */
export function standUpright(points) {
  const turned = (degrees) => {
    const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    return points.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
  };
  let best = { degrees: 0, width: bounds(points).width };
  const look = (from, to, step) => {
    for (let degrees = from; degrees <= to; degrees += step) {
      const { width } = bounds(turned(degrees));
      if (width < best.width - 1e-6) best = { degrees, width };
    }
  };
  look(-90, 90, 2);
  look(best.degrees - 2, best.degrees + 2, 0.1);
  return turned(best.degrees);
}

/** Leaves out points that lie within `tolerance` mm of the line without them. */
export function simplify(points, tolerance) {
  const keep = new Set([0, points.length - 1]);
  const spans = [[0, points.length - 1]];
  while (spans.length) {
    const [from, to] = spans.pop();
    const [ax, ay] = points[from];
    const [bx, by] = points[to];
    const reach = Math.hypot(bx - ax, by - ay);
    let [farthest, distance] = [0, tolerance];
    for (let i = from + 1; i < to; i++) {
      const [x, y] = points[i];
      const away = reach ? Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / reach : Math.hypot(x - ax, y - ay);
      if (away > distance) [farthest, distance] = [i, away];
    }
    if (farthest) {
      keep.add(farthest);
      spans.push([from, farthest], [farthest, to]);
    }
  }
  return points.filter((_, i) => keep.has(i));
}

/** The profile as the form carries it: "x,y x,y". */
export const toText = (points) => points.map((point) => point.join(',')).join(' ');

/** Reads what toText wrote, or a whole trace.json. Gives back null if it is neither. */
export function fromText(text) {
  const trimmed = String(text).trim();
  if (trimmed.startsWith('{')) {
    try {
      return pointsOf(JSON.parse(trimmed).outline);
    } catch {
      return null;
    }
  }
  if (!/^-?[\d.]+,-?[\d.]+(\s+-?[\d.]+,-?[\d.]+)*$/.test(trimmed)) return null;
  return pointsOf(trimmed.split(/\s+/).map((pair) => pair.split(',').map(Number)));
}

function pointsOf(list) {
  if (!Array.isArray(list) || !list.length || list.length > MAX_POINTS * 4) return null;
  const points = list.map((point) => [Number(point?.[0]), Number(point?.[1])]);
  return points.every((point) => point.every(Number.isFinite)) ? points : null;
}

/** The tools in a trace.json from Trace Ctrl, one or a set. Throws with a message for the person. */
export function toolsIn(trace) {
  if (trace?.units && trace.units !== 'mm') throw Error('That file is not in millimeters.');
  if (['practice', 'unknown'].includes(trace?.scale)) throw Error('That file does not say how big the tool is.');
  const isSet = Array.isArray(trace?.tools);
  const tools = (isSet ? trace.tools : [trace]).map((tool) => {
    const points = pointsOf(tool?.outline);
    if (!points) throw Error('That file has no tool profile in it.');
    const upright = isSet ? standUpright(points) : points;
    // The file's own length is the right one. Standing a tool upright can stretch the outline's by a little.
    const drawn = bounds(upright).height;
    const length = Math.abs(tool.length - drawn) < drawn * 0.02 ? tool.length : drawn;
    return { name: String(tool.name || 'Tool').slice(0, 100), points: upright, length: Number(length.toFixed(1)) };
  });
  if (!tools.length) throw Error('That file has no tool profile in it.');
  return tools;
}

const area = (points) =>
  Math.abs(
    points.reduce((sum, [x, y], i) => {
      const [nx, ny] = points[(i + 1) % points.length];
      return sum + x * ny - nx * y;
    }, 0) / 2,
  );

/** True if any two sides cross or touch, other than neighbors at their shared point. */
export function crossesItself(points) {
  const side = ([ax, ay], [bx, by], [cx, cy]) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  const within = ([ax, ay], [bx, by], [cx, cy]) =>
    Math.min(ax, bx) <= cx && cx <= Math.max(ax, bx) && Math.min(ay, by) <= cy && cy <= Math.max(ay, by);
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = [points[i], points[(i + 1) % n]];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [c, d] = [points[j], points[(j + 1) % n]];
      const [s1, s2, s3, s4] = [side(a, b, c), side(a, b, d), side(c, d, a), side(c, d, b)];
      if (s1 !== s2 && s3 !== s4) return true;
      if ((!s1 && within(a, b, c)) || (!s2 && within(a, b, d)) || (!s3 && within(c, d, a)) || (!s4 && within(c, d, b)))
        return true;
    }
  }
  return false;
}

/** What is wrong with a profile, as sentences. Empty when it is fine. */
export function problemsWith(points, length) {
  if (points.length < MIN_POINTS) return ['The profile has too few points.'];
  if (points.length > MAX_POINTS) return [`The profile has more than ${MAX_POINTS} points.`];
  const { width, height } = bounds(points);
  const problems = [];
  if (height < MIN_LENGTH || height > MAX_LENGTH) {
    problems.push(`The profile is ${round(height, 1)} mm long. It has to be ${MIN_LENGTH} to ${MAX_LENGTH} mm.`);
  }
  if (width < MIN_WIDTH || area(points) < MIN_LENGTH * MIN_WIDTH) problems.push('The profile is too thin.');
  if (!(length > 0)) problems.push('The length is missing.');
  else if (Math.abs(height - length) > Math.max(0.5, length * 0.005)) {
    problems.push(`The profile is ${round(height, 1)} mm long, but the length given is ${length} mm.`);
  }
  if (crossesItself(points)) problems.push('The profile crosses itself.');
  return problems;
}

/** One line of plain text, with nothing in it that could act as markup. */
export const plain = (text, most) =>
  String(text ?? '')
    .replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/[`<>|\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);

export const idFor = (brand, part) =>
  `${brand} ${part}`
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-|-$/g, '');

/** A length someone typed, in mm. A decimal comma is fine. */
export function lengthFrom(text) {
  const match = /^\s*(\d+(?:[.,]\d+)?)\s*(?:mm)?\s*$/i.exec(String(text ?? ''));
  return match ? Number(match[1].replace(',', '.')) : null;
}

/** The profile as an SVG path. */
export const pathOf = (points) => `M${points.map((point) => point.join(' ')).join('L')}Z`;
