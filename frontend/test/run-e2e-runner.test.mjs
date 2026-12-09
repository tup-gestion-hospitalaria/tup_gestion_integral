import assert from 'node:assert/strict';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { withMaterializedConfigs } from '../scripts/run-e2e.mjs';

test('restaura una materialización parcial antes de propagar el error', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'gi-e2e-configs-'));
  const existingTarget = join(directory, 'existing.ts');
  const existingExample = join(directory, 'existing.example.ts');
  const createdTarget = join(directory, 'created.ts');
  const createdExample = join(directory, 'created.example.ts');
  const failingTarget = join(directory, 'failing.ts');
  const missingExample = join(directory, 'missing.example.ts');
  let operationCalled = false;

  try {
    await writeFile(existingTarget, 'original');
    await writeFile(existingExample, 'materialized-existing');
    await writeFile(createdExample, 'materialized-created');

    await assert.rejects(
      withMaterializedConfigs(
        [
          { target: existingTarget, example: existingExample },
          { target: createdTarget, example: createdExample },
          { target: failingTarget, example: missingExample },
        ],
        async () => {
          operationCalled = true;
        },
      ),
      { code: 'ENOENT' },
    );

    assert.equal(operationCalled, false);
    assert.equal(await readFile(existingTarget, 'utf8'), 'original');
    await assert.rejects(access(createdTarget), { code: 'ENOENT' });
    await assert.rejects(access(failingTarget), { code: 'ENOENT' });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
