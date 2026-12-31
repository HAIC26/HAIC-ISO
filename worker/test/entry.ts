// Test-only entry: same code path, but the signing keys come from a locally generated key pair.
import { createLocalJWKSet } from 'jose';
import { handle, type Env } from '../src/app';

export default {
  fetch: (request: Request, env: Env & { TEST_JWKS: string }) =>
    handle(request, env, () => createLocalJWKSet(JSON.parse(env.TEST_JWKS))),
};
