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

test('serve config defaults PORT to 3000 when unset', async () => {
  const config = await resolveConfig('serve', { PORT: undefined });

  assert.equal(config.server?.port, 3000);
  assert.equal(config.preview?.port, 3000);
});

test('serve config falls back to port 3000 for invalid PORT values', async (t) => {
  for (const port of ['0', '65536', '1.5', 'not-a-port']) {
    await t.test(`falls back for PORT=${port}`, async () => {
      const config = await resolveConfig('serve', { PORT: port });

      assert.equal(config.server?.port, 3000);
      assert.equal(config.preview?.port, 3000);
    });
  }
});

test('build config defaults BASE_PATH to / without requiring PORT', async () => {
  const config = await resolveConfig('build', { BASE_PATH: undefined, PORT: undefined });

  assert.equal(config.base, '/');
  assert.equal(config.server?.port, undefined);
});

test('serve config defaults BASE_PATH to /', async () => {
  const config = await resolveConfig('serve', { BASE_PATH: undefined, PORT: '5173' });

  assert.equal(config.base, '/');
  assert.equal(config.server?.port, 5173);
});
