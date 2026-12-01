import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const sourceRoot = fileURLToPath(new URL('../../src/', import.meta.url));
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? sourceFiles(path) : path.endsWith('.js') ? [path] : [];
  });
}

describe('Content Security Policy', () => {
  it('keeps app JavaScript free of inline style writes', () => {
    const violations = sourceFiles(sourceRoot).flatMap((path) => {
      const contents = readFileSync(path, 'utf8');
      const pattern = /\.style\b|(?:setAttribute|setProperty)\(\s*['"]style['"]|\bstyle\s*:/g;
      return [...contents.matchAll(pattern)].map(
        (match) => `${relative(repoRoot, path)}: ${match[0]}`,
      );
    });

    expect(violations).toEqual([]);
  });

  it('does not weaken the deployed style policy with unsafe-inline', () => {
    const config = readFileSync(join(repoRoot, 'netlify.toml'), 'utf8');
    const policy = config.match(/Content-Security-Policy\s*=\s*"([^"]+)"/)?.[1] ?? '';

    expect(policy).toContain("style-src 'self' https://fonts.googleapis.com");
    expect(policy).not.toMatch(/style-src[^;]*unsafe-inline/);
  });
});
