import { createHash } from 'crypto';

/**
 * Real client, place and firm names the published samples must never carry, kept as hashes so
 * the repository does not name them either: the first 16 hex digits of SHA-256 of the lowercase
 * word or two-word phrase.
 */
const REAL_NAMES = new Set([
  'cd5560e2fadf7503', 'e7d1555fa1f03325', 'b01c6c8122ece361', 'e51b9ef02ef25c5c', '444231f17c6a982e',
  '81194b52eca62cf2', 'ab41faef4f6a7dbf', 'a19dfed4b74b040c', '2c58b83b1c66829f', '8c3d8b0e680ddeea',
  '01eb710772a594d9', '8aceca6bb71b600b', 'f0b8c7bc41a6ddaf', '279c790e3237c16c', '4676fef2821e300a',
]);

const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

/** The words and two-word phrases of a text that are real names (as hashes), if any. */
export function realNamesIn(text: string): string[] {
  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const found = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    for (const phrase of [words[i], i + 1 < words.length ? `${words[i]} ${words[i + 1]}` : '']) {
      if (phrase && REAL_NAMES.has(hash(phrase))) found.add(hash(phrase));
    }
  }
  return [...found];
}
