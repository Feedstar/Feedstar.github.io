// Assign the oldest publications first. A later addition draws only from
// the unused members of its group, without renumbering earlier groups.
export const bodies = [
  'rings',
  'sol',
  'spiral',
  'binary',
  'ocean',
  'lens',
  'nova',
];
function signature(slug) {
  let value = 0;
  for (const c of slug) value = (Math.imul(value, 31) + c.charCodeAt(0)) >>> 0;
  return value;
}
// Subdivide a large collection evenly so the last shell never has a
// single isolated document. The range is [first, end).
export function starGroup(index, length) {
  const count = Math.max(1, Math.ceil(length / 8));
  const group = length
    ? Math.min(count - 1, Math.floor((index * count) / length))
    : 0;
  const first = Math.ceil((group * length) / count);
  return {
    count,
    group,
    first,
    end: Math.ceil(((group + 1) * length) / count),
  };
}
export function assignStars(ids) {
  let bag = [];
  return ids.map((id) => {
    if (!bag.length) bag = bodies.slice();
    const [style] = bag.splice(signature(id) % bag.length, 1);
    return style;
  });
}
