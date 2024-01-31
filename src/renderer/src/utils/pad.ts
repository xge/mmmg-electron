function* range(start: number, end: number): Generator<number> {
  yield start;
  if (start === end) return;
  yield* range(start + 1, end);
}

export default function pad(ref: number, window: number): number[] {
  const start = Math.max(0, ref - window);
  const end = Math.min(ref + window);
  return [...range(start, end)];
}
