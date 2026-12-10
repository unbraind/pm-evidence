import assert from 'node:assert/strict';
import { open, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import type { CommandHandlerContext } from '@unbrained/pm-cli/sdk/authoring';
import { runCommand } from '../src/commands.ts';
import { authorization, bundleFixture } from './bundle-helpers.ts';

test('complete-input boundary refuses short reads and in-place edits during a descriptor read', async t => {
  const f = await bundleFixture(t); const auth = await authorization(f); const path = join(f.root, 'race.json');
  await writeFile(path, JSON.stringify(f.bundle) + '\n');
  const ctx = { command: 'evidence bundle-import', pm_root: f.workspace, args: [path], options: { item: f.target, expectedRevision: auth.revision, authorize: true }, global: { author: 'fixture' } } as CommandHandlerContext;
  const handle = await open(path); const prototype = Object.getPrototypeOf(handle) as Pick<typeof handle, 'read' | 'stat'>; await handle.close();
  const original = prototype.read;
  const statHandle = prototype.stat;
  const timestamp = 1_700_000_000;
  for (const mode of ['short', 'same-size-edit', 'same-size-edit-identical-mtime', 'short-verification'] as const) {
    await utimes(path, timestamp, timestamp);
    const inputIdentity = await stat(path);
    let reads = 0;
    prototype.read = async function (this: typeof handle, ...args: Parameters<typeof handle.read>) {
      const result = await original.apply(this, args);
      if (!Buffer.isBuffer(args[0]) || (args as unknown[])[3] !== 0) return result;
      const current = await statHandle.call(this);
      if (current.dev !== inputIdentity.dev || current.ino !== inputIdentity.ino) return result;
      reads += 1;
      if ((mode === 'short' && reads === 1) || (mode === 'short-verification' && reads === 2)) return { ...result, bytesRead: result.bytesRead - 1 };
      if (reads === 1 && (mode === 'same-size-edit' || mode === 'same-size-edit-identical-mtime')) {
        await writeFile(path, 'x'.repeat(result.bytesRead));
        const mtime = mode === 'same-size-edit-identical-mtime' ? timestamp : timestamp + 60;
        await utimes(path, timestamp, mtime);
        const edited = await stat(path);
        assert.equal(edited.size, inputIdentity.size);
        assert.equal(edited.mtimeMs, mode === 'same-size-edit-identical-mtime' ? inputIdentity.mtimeMs : mtime * 1000);
        if (mode === 'same-size-edit-identical-mtime') {
          // Model a coarse ctime tick on this descriptor only. The mtime and bytes are real.
          this.stat = (async () => {
            const sampled = await statHandle.call(this);
            sampled.ctimeMs = inputIdentity.ctimeMs;
            return sampled;
          }) as typeof handle.stat;
        }
      }
      return result;
    } as typeof handle.read;
    const message = mode === 'short' ? /Bundle read was incomplete or changed size/ : /Bundle file changed during the read/;
    try { await assert.rejects(runCommand('bundle-import', ctx), { exitCode: 2, message }, mode); assert.equal(reads, mode === 'short-verification' || mode === 'same-size-edit-identical-mtime' ? 2 : 1, mode); }
    finally { prototype.read = original; await writeFile(path, JSON.stringify(f.bundle) + '\n'); }
  }
  assert.equal((await f.client.get(f.target, { full: true })).item.evidence_state, undefined);
});
