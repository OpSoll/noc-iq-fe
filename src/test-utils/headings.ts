import { expect } from 'vitest';

/** Returns the levels (1-6) of every h1–h6 element in document order. */
export function getHeadingLevels(container: HTMLElement): number[] {
  return Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6')).map(
    (el) => Number(el.tagName.slice(1))
  );
}

/**
 * Asserts the container has exactly one h1, that it comes first, and that no
 * heading level skips ahead of the previous one (e.g. h1 → h3).
 */
export function expectSequentialHeadings(container: HTMLElement) {
  const levels = getHeadingLevels(container);
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  expect(levels[0]).toBe(1);
  for (let i = 1; i < levels.length; i++) {
    expect(
      levels[i] - levels[i - 1],
      `heading ${i} jumps from h${levels[i - 1]} to h${levels[i]}`
    ).toBeLessThanOrEqual(1);
  }
}
