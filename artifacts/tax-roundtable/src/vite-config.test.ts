import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import viteConfig from '../vite.config.ts';

const originalEnvironment = new Map<string, string | undefined>();

function setEnvironment(values: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(values)) {
    if (!originalEnvironment.has(key)) {
      originalEnvironment.set(key, process.env[key]);
    }

    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

after(() => {
  for (const [key, value] of originalEnvironment) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
});

async function resolveConfig(
  command: 'build' | 'serve',
  environment: Record<string, string | undefined>,
) {
  setEnvironment({
    NODE_ENV: 'production',
    REPL_ID: undefined,
    PORT: undefined,
    BASE_PATH: '/tax-roundtable/',
    ...environment,
  });

  return viteConfig({
    command,
    mode: 'production',
    isSsrBuild: false,
    isPreview: false,
  });
}

test('build config does not require or assign PORT', async () => {
  const config = await resolveConfig('build', { PORT: undefined });

  assert.equal(config.base, '/tax-roundtable/');
  assert.equal(config.server?.port, undefined);
  assert.equal(config.preview?.port, undefined);
});

test('serve config assigns valid PORT boundaries to dev and preview servers', async (t) => {
  for (const port of ['1', '5173', '65535']) {
    await t.test(`uses PORT=${port}`, async () => {
      const config = await resolveConfig('serve', { PORT: port });

      assert.equal(config.base, '/tax-roundtable/');
      assert.equal(config.server?.port, Number(port));
      assert.equal(config.preview?.port, Number(port));
    });
  }
});

test('serve config requires PORT', async () => {
  await assert.rejects(
    resolveConfig('serve', { PORT: undefined }),
    /PORT environment variable is required/,
  );
});

test('serve config rejects invalid PORT values', async (t) => {
  for (const port of ['0', '65536', '1.5', 'not-a-port']) {
    await t.test(`rejects PORT=${port}`, async () => {
      await assert.rejects(
        resolveConfig('serve', { PORT: port }),
        new RegExp(`Invalid PORT value: "${port}"`),
      );
    });
  }
});

test('build config requires BASE_PATH without requiring PORT', async () => {
  await assert.rejects(
    resolveConfig('build', { BASE_PATH: undefined, PORT: undefined }),
    /BASE_PATH environment variable is required/,
  );
});

test('serve config requires BASE_PATH', async () => {
  await assert.rejects(
    resolveConfig('serve', { BASE_PATH: undefined, PORT: '5173' }),
    /BASE_PATH environment variable is required/,
  );
});
