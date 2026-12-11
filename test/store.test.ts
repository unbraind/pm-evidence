import assert from 'node:assert/strict';
import { test } from 'node:test';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { EXIT_CODE, mutateItem, PmCliError, readSettings } from '@unbrained/pm-cli/sdk';
import pmPackage from '@unbrained/pm-cli/package.json' with { type: 'json' };
import { rethrowEvidenceRegistrationError, Store } from '../src/store.ts';
import { cite } from '../index.ts';
import { EvidenceError } from '../src/core.ts';
import type { EvidenceState } from '../src/types.ts';
import { tracker } from './helpers.ts';

const [year, month, day] = pmPackage.version.split('.').map(Number);
const hostGuardsReadability = year * 10000 + month * 100 + day >= 20261207;

/** An unsafe registration must identify the affected item without changing it or the schema. */
async function assertHostRegistrationRefusal(f: Awaited<ReturnType<typeof tracker>>, register: () => Promise<unknown>): Promise<void> {
  const store = new Store(f.options);
  const before = await store.getRaw(f.item);
  await assert.rejects(register(), { name: 'EvidenceError', code: 'schema', remedy: `Correct evidence_state on ${f.item}, then retry registration` });
  assert.deepEqual(await store.getRaw(f.item), before);
  assert.equal((await f.client.schemaListFields()).fields.some(field => field.key === 'evidence_state'), false);
}

/** Drive real SDK conflicts by committing a competing revision immediately before every attempted write. */
class CompetingStore extends Store {
  /** Every failure comes from the actual SDK precondition, without SDK mocks. */
  override async commit(id: string, raw: unknown, value: EvidenceState, observation: string, expectedUpdatedAt?: string): Promise<void> {
    const competitor = new Store(this.options); const current = await competitor.get(id); current.value.revision++;
    await competitor.commit(id, current.raw, current.value, 'competing writer', current.item.updated_at);
    await super.commit(id, raw, value, observation, expectedUpdatedAt);
  }
}
/** Route one attempted write to an absent native identity to exercise SDK failure normalization. */
class AbsentStore extends Store {
  /** The SDK still performs the real mutation and refuses its absent target. */
  override async commit(_id: string, raw: unknown, value: EvidenceState, observation: string, expectedUpdatedAt?: string): Promise<void> { await super.commit('absent', raw, { ...value, citations: value.citations.map(citation => ({ ...citation, provenance: { ...citation.provenance, item: 'absent' } })) }, observation, expectedUpdatedAt); }
}

test('schema incompatibility, default attribution, expected revisions and bounded real conflict retries', async t => {
  const f = await tracker(t); await writeFile(join(f.root, 'doc.md'), 'claim');
  await cite(f.item, 'doc.md', { workspace: f.workspace, root: f.root, selector: { kind: 'lines', start: 1, end: 1 } });
  const store = new Store(f.options); const revision = (await store.get(f.item)).value.revision;
  assert.equal(await store.mutate(f.item, () => undefined, revision), undefined);
  await assert.rejects(new AbsentStore(f.options).mutate(f.item, () => ({ value: true, observation: 'absent target' })), /SDK evidence mutation failed/);
  await assert.rejects(new CompetingStore(f.options).mutate(f.item, () => ({ value: true, observation: 'stale revision attempt' })), /exhausted retries/);
  assert.equal((await store.get(f.item)).value.citations.length, 1);
  await f.client.schemaRemoveField('evidence_state');
  if (hostGuardsReadability) {
    await assertHostRegistrationRefusal(f, () => f.client.schemaAddField('evidence_state', { type: 'number' }).catch(rethrowEvidenceRegistrationError));
  } else {
    await f.client.schemaAddField('evidence_state', { type: 'number' });
  }
  const fresh = await tracker(t);
  await fresh.client.schemaAddField('evidence_state', { type: 'number' });
  await assert.rejects(new Store(fresh.options).register(), { name: 'EvidenceError', code: 'schema', message: /incompatible/ });
});

test('string registration names existing items whose legacy evidence cannot be read as strings', async t => {
  const f = await tracker(t);
  const legacy = { toString: 'stored legacy value' };
  await mutateItem({ pmRoot: f.workspace, settings: await readSettings(f.workspace), id: f.item, op: 'update', author: 'fixture', mutate: document => {
    document.metadata.evidence_state = legacy;
    return { changedFields: ['evidence_state'] };
  } });
  const store = new Store(f.options);
  assert.deepEqual((await store.getRaw(f.item)).raw, legacy);
  if (hostGuardsReadability) {
    await assertHostRegistrationRefusal(f, () => store.register());
  } else {
    await store.register();
    assert.equal((await f.client.schemaListFields()).fields.find(field => field.key === 'evidence_state')?.type, 'string');
  }
});

test('schema error mapping preserves unrelated errors and reports complete or bounded host item samples', () => {
  for (const error of [null, new Error('SDK unavailable'), new PmCliError('Bad argument', 2), new PmCliError('Another conflict', EXIT_CODE.CONFLICT)]) {
    assert.throws(() => rethrowEvidenceRegistrationError(error), actual => actual === error);
  }
  const refusal = new PmCliError('Field "evidence_state" was not registered: as defined it would leave 3 item(s) unreadable: first-item (evidence_state must be a string), second-item (evidence_state must be a string) and 1 more. Change or set those values first, then register the field.', EXIT_CODE.CONFLICT);
  assert.throws(() => rethrowEvidenceRegistrationError(refusal), error => error instanceof EvidenceError &&
    error.remedy === 'Correct evidence_state on first-item, second-item (and 1 more), then retry registration');
  const single = new PmCliError('Field "evidence_state" was not registered: as defined it would leave 1 item(s) unreadable: first-item (evidence_state must be a number). Change or set those values first, then register the field.', EXIT_CODE.CONFLICT);
  assert.throws(() => rethrowEvidenceRegistrationError(single), { name: 'EvidenceError', code: 'schema', remedy: 'Correct evidence_state on first-item, then retry registration' });
});
