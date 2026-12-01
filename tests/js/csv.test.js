import { describe, expect, it } from 'vitest';
import { toCsv } from '../../src/lib/csv.js';

describe('toCsv', () => {
  it('quotes commas, quotes and newlines, and ends rows with CRLF', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          ['x,y', 'say "hi"'],
          ['one\ntwo', 3],
        ],
      ),
    ).toBe('a,b\r\n"x,y","say ""hi"""\r\n"one\ntwo",3\r\n');
  });
  it('neutralises spreadsheet formulas but leaves negative numbers alone', () => {
    expect(toCsv(['v'], [['=SUM(A1)'], ['+1+1'], ['@cmd'], ['-5'], ['-2.5'], ['-x']])).toBe(
      "v\r\n'=SUM(A1)\r\n'+1+1\r\n'@cmd\r\n-5\r\n-2.5\r\n'-x\r\n",
    );
  });
  it('writes null as an empty cell and keeps Devanagari intact', () => {
    expect(toCsv(['a', 'b'], [[null, 'नाली']])).toBe('a,b\r\n,नाली\r\n');
  });
});
