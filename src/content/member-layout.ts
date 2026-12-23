export function honeycombRows<T>(members: readonly T[], columns = 4): T[][] {
  if (!members.length) return [];
  if (!Number.isInteger(columns) || columns < 1) {
    throw new RangeError("Honeycomb columns must be a positive integer.");
  }

  if (members.length === 3) {
    return [members.slice(0, 1), members.slice(1)];
  }
  const rowCount = Math.ceil(members.length / columns);
  const base = Math.floor(members.length / rowCount);
  const remainder = members.length % rowCount;
  const rows: T[][] = [];
  let offset = 0;

  for (let row = 0; row < rowCount; row++) {
    const size = base + (row < remainder ? 1 : 0);
    rows.push(members.slice(offset, offset + size));
    offset += size;
  }
  return rows;
}
