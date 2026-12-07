// Line parser for serial-plotter: pure functions, no DOM, unit-testable.
// Accepted line formats (one sample per line):
//   "1.23, 4.56"            -> channels [1.23, 4.56]
//   "temp:21.5,hum:63"     -> named channels {temp: 21.5, hum: 63}
//   "42"                   -> single channel [42]
//   "t=123,v=5.1"          -> named channels {t: 123, v: 5.1}
// Lines starting with '#' or empty lines are ignored.
export function parseLine(line) {
  if (typeof line !== "string") return null;
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  const parts = trimmed.split(/[,\s;]+/).filter(Boolean);
  if (parts.length === 0) return null;
  const named = {};
  const values = [];
  for (const part of parts) {
    const m = part.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*[:=]\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/);
    if (m) {
      named[m[1]] = Number(m[2]);
      continue;
    }
    if (!/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(part)) return null;
    values.push(Number(part));
  }
  if (Object.keys(named).length > 0 && values.length > 0) return null; // mixed: reject
  if (Object.keys(named).length > 0) return { named };
  return { values };
}

export function channelNames(sample) {
  if (sample.named) return Object.keys(sample.named);
  return sample.values.map((_, i) => `ch${i + 1}`);
}

export function channelValues(sample) {
  if (sample.named) return Object.values(sample.named);
  return sample.values;
}
