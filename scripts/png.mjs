// Copyright (C) 2026 WOODWERD LLC. SPDX-License-Identifier: AGPL-3.0-only
// Draws a profile, filled, over a 10 mm grid, as a PNG. GitHub shows it in the check's comment.
import { crc32, deflateSync } from 'node:zlib';
import { bounds } from '../site/profile.js';

const LONGEST = 700; // pixels
const MARGIN = 5; // mm
const ROWS = 4; // lines sampled in each row of pixels, to smooth the edges

export function draw(points) {
  const { width: toolWidth, height: toolHeight } = bounds(points);
  const scale = Math.min(6, LONGEST / (Math.max(toolWidth, toolHeight) + MARGIN * 2));
  const width = Math.ceil((toolWidth + MARGIN * 2) * scale);
  const height = Math.ceil((toolHeight + MARGIN * 2) * scale);
  const pixels = Buffer.alloc((width + 1) * height); // each row starts with a filter byte of 0

  for (let y = 0; y < height; y++) {
    const covered = new Float64Array(width);
    for (let sample = 0; sample < ROWS; sample++) {
      const line = (y + (sample + 0.5) / ROWS) / scale - MARGIN;
      const crossings = [];
      points.forEach(([ax, ay], i) => {
        const [bx, by] = points[(i + 1) % points.length];
        if (ay > line !== by > line) crossings.push((ax + ((line - ay) / (by - ay)) * (bx - ax) + MARGIN) * scale);
      });
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const [from, to] = [crossings[i], crossings[i + 1]];
        for (let x = Math.floor(from); x < Math.min(width, to); x++) {
          covered[x] += (Math.min(to, x + 1) - Math.max(from, x)) / ROWS;
        }
      }
    }
    for (let x = 0; x < width; x++) {
      const onGrid = [x, y].some((at) => {
        const mm = (pixel) => Math.floor((pixel / scale - MARGIN) / 10);
        return mm(at) !== mm(at - 1);
      });
      const paper = onGrid ? 215 : 255;
      pixels[y * (width + 1) + 1 + x] = Math.round(paper + (20 - paper) * Math.min(1, covered[x]));
    }
  }

  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const [size, check] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, check]);
  };
  const header = Buffer.alloc(13); // 8-bit gray, nothing else set
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
