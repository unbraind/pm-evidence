import assert from 'node:assert/strict';
import { test } from 'node:test';
import { jsonFragment } from '../src/json-spans.ts';

/** The retired sticky string token, kept as the acceptance oracle for the linear scanner. */
const retiredStringToken = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"/y;
/** Deterministic small-step PRNG so the differential corpus is identical on every run. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
}

test('the string scanner agrees with the retired sticky token on random hostile bodies', () => {
  const random = seededRandom(861127);
  const pieces = ['"', '\\', '/', 'b', 'f', 'n', 'r', 't', 'u', '0', '9', 'a', 'F', 'x', 'z', '\u0001', '\u001f', ' ', '\u2028', '\ud83d', 'e'];
  for (let round = 0; round < 2000; round++) {
    let body = '"';
    const width = Math.floor(random() * 12);
    for (let index = 0; index < width; index++) body += pieces[Math.floor(random() * pieces.length)];
    body += '"';
    retiredStringToken.lastIndex = 0;
    const match = retiredStringToken.exec(body);
    const accepted = match !== null && retiredStringToken.lastIndex === body.length;
    if (accepted) assert.equal(jsonFragment(body, []).text, body);
    else assert.throws(() => jsonFragment(body, []), /valid JSON/);
  }
});

/** Warm each input, then take its fastest of five interleaved samples in milliseconds. */
function minimumSampleMs(runs: readonly (() => void)[], nowMs = () => performance.now()): number[] {
  for (const run of runs) run();
  const best = runs.map(() => Infinity);
  for (let sample = 0; sample < 5; sample++) {
    for (const [index, run] of runs.entries()) {
      const began = nowMs();
      run();
      const elapsedMs = nowMs() - began;
      best[index] = Math.min(best[index], elapsedMs);
    }
  }
  return best;
}

/** Measure process CPU time rather than time spent waiting for a shared runner to schedule it. */
function cpuTimeMs(): number {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
}

test('the internal-whitespace scan scales linearly', () => {
  const gap = ' '.repeat(16_384);
  const scans = [64, 128].map(blocks => {
    // Double both the longest run and the number of short runs inside the array.
    const spaced = `[${gap.repeat(blocks)}${`${gap}0,`.repeat(blocks)}1]`;
    const pointer = [String(blocks)];
    return () => assert.equal(jsonFragment(spaced, pointer).text, '1');
  });
  const [smallMs, largeMs] = minimumSampleMs(scans, cpuTimeMs);
  const ratio = largeMs / smallMs;
  assert.ok(ratio < 3, `doubling whitespace took ${ratio.toFixed(2)}x as much CPU time (${smallMs.toFixed(1)}ms to ${largeMs.toFixed(1)}ms), expected < 3x`);
});

test('hostile JSON documents stay within the linear smoke budget', () => {
  const escapedValue = '"' + '\\u0041'.repeat(131_000) + '"';
  const escaped = `{ "k": ${escapedValue} }`;
  const numbered = '[' + '9'.repeat(1_000_000) + ']';
  const [escapedMs, numberedMs] = minimumSampleMs([
    () => assert.equal(jsonFragment(escaped, ['k']).text, escapedValue),
    () => assert.equal(jsonFragment(numbered, []).text.length, 1_000_002),
  ]);
  assert.ok(escapedMs < 1000, `hostile escaped-string scan took ${escapedMs.toFixed(1)}ms`);
  assert.ok(numberedMs < 800, `hostile digit-run scan took ${numberedMs.toFixed(1)}ms`);
});

test('truncated literals refuse exactly where the retired alternation did', () => {
  for (const source of ['tru', 'nul', 'fals', 'trx', 'nUll', 'true1', 'nulx']) assert.throws(() => jsonFragment(source, []), /valid JSON/);
});

test('JSON span tokenization does not execute regular expressions', t => {
  const lexemes = ['null', 'true', 'false', '0', '-0', '9007199254740993', '1.00e+400', '-4.2E-7', '""', String.raw`"A\u0042\n\/"`, '[]', '{}'];
  for (const gap of ['', ' ', '\r\n\t', ' \t'.repeat(16)]) {
    const prefix = `${gap}{${gap}"\\u006b"${gap}:${gap}[${gap}`;
    const separator = `,${gap}`;
    const source = `${prefix}${lexemes.join(separator)}${gap}]${gap}}${gap}`;
    const fragments: ReturnType<typeof jsonFragment>[] = [];

    // Observe only the production call. The parity oracle and assertions may use regexes.
    const exec = t.mock.method(RegExp.prototype, 'exec');
    try {
      for (const index of lexemes.keys()) fragments.push(jsonFragment(source, ['k', String(index)]));
    } finally {
      exec.mock.restore();
    }

    assert.equal(exec.mock.callCount(), 0, 'JSON span tokenization must use the forward scanner');
    let start = prefix.length;
    for (const [index, text] of lexemes.entries()) {
      const end = start + text.length;
      assert.deepEqual(fragments[index], { text, start, end });
      start = end + separator.length;
    }
  }
});
