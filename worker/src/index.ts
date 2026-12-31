import { handle, type Env } from './app';
import { googleKeys } from './auth';

export default {
  fetch: (request: Request, env: Env) => handle(request, env, googleKeys),
};
