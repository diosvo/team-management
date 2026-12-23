import { sentinelClient } from '@better-auth/infra/client';
import {
  customSessionClient,
  inferAdditionalFields,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

const { client, fieldsPlugin, sessionPlugin, sentinelPlugin } = vi.hoisted(
  () => ({
    client: { id: 'auth-client' },
    fieldsPlugin: { id: 'infer-additional-fields' },
    sessionPlugin: { id: 'custom-session-client' },
    sentinelPlugin: { id: 'sentinel-client' },
  }),
);

vi.mock('@better-auth/infra/client', () => ({
  sentinelClient: vi.fn(() => sentinelPlugin),
}));

vi.mock('better-auth/react', () => ({
  createAuthClient: vi.fn(() => client),
}));

vi.mock('better-auth/client/plugins', () => ({
  inferAdditionalFields: vi.fn(() => fieldsPlugin),
  customSessionClient: vi.fn(() => sessionPlugin),
}));

async function loadClient() {
  vi.resetModules();
  return (await import('./auth-client')).default;
}

describe('auth-client', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test('creates the client with the additional-fields and custom-session plugins', async () => {
    const authClient = await loadClient();

    expect(inferAdditionalFields).toHaveBeenCalled();
    expect(customSessionClient).toHaveBeenCalled();
    expect(sentinelClient).not.toHaveBeenCalled();
    expect(createAuthClient).toHaveBeenCalledWith({
      plugins: [fieldsPlugin, sessionPlugin],
    });
    expect(authClient).toBe(client);
  });

  test('adds the sentinel plugin in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SENTINEL_IDENTIFY_URL', 'https://identify.example');

    await loadClient();

    expect(sentinelClient).toHaveBeenCalledWith({
      identifyUrl: 'https://identify.example',
      autoSolveChallenge: true,
      identifyOptions: { timeout: 5000 },
    });
    expect(createAuthClient).toHaveBeenCalledWith({
      plugins: [fieldsPlugin, sessionPlugin, sentinelPlugin],
    });
  });

  test('leaves the sentinel plugin out of e2e runs', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_AUTH_INFRA', 'off');

    await loadClient();

    expect(sentinelClient).not.toHaveBeenCalled();
  });
});
