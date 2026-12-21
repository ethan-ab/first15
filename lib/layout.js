// Equal spacing on the perimeter keeps untimed reposts out of the time rings.
function repostPositions(count, width, height) {
  const rx = width * .44, ry = height * .44;
  const spacing = 2 * Math.min(rx, ry) * Math.sin(Math.PI / Math.max(2, count));
  const size = Math.max(12, Math.min(34, spacing - 10, height * .1, width * .1));
  return Array.from({ length: count }, (_, i) => {
    const angle = 2 * Math.PI * i / count - Math.PI / 2;
    return { x: rx * Math.cos(angle), y: ry * Math.sin(angle), size };
  });
}

// Lay out the complete timeline once per resize. Playback only changes visibility.
function layoutNodes(rows, duration, width, height) {
  const w = Math.max(1, width),
    h = Math.max(1, height);
  const rx = w * 0.424,
    ry = h * 0.422;
  const scale = Math.min(1.12, w / 964, h / 610);
  const peak = rows.reduce((max, q) => Math.max(max, q.views || 0), 1);
  const pitch = Math.sqrt((Math.PI * rx * ry) / Math.max(1, rows.length));
  const cap = Math.max(6, pitch * 0.78 - 8);
  const root = w < 500 ? 26 : 39;
  const labels = [{ x: 0, y: root + 22, half: 68, height: 18 }];
  const placed = [];
  const nodes = [];
  const order = rows.map((_, i) => i).sort((a, b) => rows[a].delay - rows[b].delay || a - b);

  function touches(box, x, y, radius) {
    const dx = Math.max(0, Math.abs(box.x - x) - box.half);
    const dy = Math.max(0, Math.abs(box.y - y) - box.height);
    return dx * dx + dy * dy < radius * radius;
  }

  const exhausted = new Set();
  const angles = Array.from({ length: 144 }, (_, j) => {
    const angle = (j * Math.PI) / 72;
    return [Math.cos(angle), Math.sin(angle)];
  });
  for (const i of order) {
    const q = rows[i];
    const weight = Math.sqrt(Math.max(0, q.views || 0) / peak);
    const size = Math.min(cap * (0.8 + weight * 0.2), Math.max(29, (35 + weight * 24) * scale));
    const radius = size / 2 + 4;
    const target = Math.min(1, Math.max(0, q.delay / (duration || 1))) ** 0.44;
    const start = placed.length * 2.399963229728653; // golden angle
    const half = 6 + 4.5 * (q.handle.length + 1);
    let best,
      score = Infinity;

    // Prefer the true time ellipse. Search adjacent rings only for crowding.
    const step = Math.min(1, Math.max(5, radius * 0.55) / Math.max(rx, ry));
    for (let k = 0; k * step <= 1 && k * step <= score; k++) {
      for (const r of k ? [target + k * step, target - k * step] : [target]) {
        if (r < 0 || r > 1 || r * Math.max(rx, ry) < root + radius + 6) continue;
        const key = radius + "/" + r;
        if (exhausted.has(key)) continue;
        let free = false;
        for (let j = 0; j < 144; j++) {
          const [cos, sin] = angles[((placed.length + j) * 55) % 144];
          const x = rx * r * cos,
            y = ry * r * sin;
          if (
            Math.abs(x) + radius > w / 2 ||
            Math.abs(y) + radius > h / 2 ||
            x * x + y * y < (root + radius + 6) ** 2 ||
            touches(labels[0], x, y, radius)
          )
            continue;
          let clearance = Infinity;
          const label = { x, y: y + radius + 13, half, height: 10 };
          let hidden = Math.abs(x) + half > w / 2 || label.y + 10 > h / 2 || touches(label, 0, 0, root + 6);
          for (const p of placed) {
            const d = (x - p.x) ** 2 + (y - p.y) ** 2 - (radius + p.size / 2 + 4) ** 2;
            if (d < clearance) clearance = d;
            if (d < 0) break;
            if (!hidden && touches(label, p.x, p.y, p.size / 2 + 5)) hidden = true;
          }
          if (clearance < 0) continue;
          free = true;
          const blocked = labels.some((b) => touches(b, x, y, radius));
          hidden ||= labels.some(
            (b) => Math.abs(b.x - x) < b.half + half && Math.abs(b.y - label.y) < b.height + 10,
          );
          const cost = k * step + (blocked ? 0.023 : 0) + (hidden ? 0.015 : 0) + 35 / (2500 + clearance);
          if (cost < score) {
            score = cost;
            best = { x, y, size, hideLabel: hidden };
          }
        }
        if (!free) exhausted.add(key);
      }
    }
    // A collapsed or exceptionally small scene may have no free ring.
    best ||= { x: rx * Math.cos(start), y: ry * Math.sin(start), size, hideLabel: true };
    nodes[i] = best;
    placed.push(best);
    if (!best.hideLabel) labels.push({ x: best.x, y: best.y + radius + 13, half, height: 10, node: best });
  }
  // Later avatars take priority over existing captions.
  for (const box of labels.slice(1)) {
    box.node.hideLabel = placed.some((p) => p !== box.node && touches(box, p.x, p.y, p.size / 2 + 5));
  }
  return nodes;
}
