import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

const GOOGLE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

let remoteKeys: JWTVerifyGetKey | undefined;
export function googleKeys(): JWTVerifyGetKey {
  remoteKeys ??= createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));
  return remoteKeys;
}

export interface AdminUser {
  uid: string;
  email?: string;
}

export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

/** Verifies signature (RS256), issuer, audience, expiry, subject and the admin custom claim. */
export async function verifyAdmin(
  request: Request,
  projectId: string,
  keys: JWTVerifyGetKey,
): Promise<AdminUser> {
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(request.headers.get('Authorization') ?? '');
  if (!match) throw new HttpError(401, 'unauthenticated', 'Missing Firebase ID token.');
  let payload;
  try {
    ({ payload } = await jwtVerify(match[1], keys, {
      algorithms: ['RS256'],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      requiredClaims: ['exp', 'iat', 'sub'],
    }));
  } catch {
    throw new HttpError(401, 'invalid_token', 'Invalid or expired token.');
  }
  const now = Math.floor(Date.now() / 1000) + 60;
  const authTime = payload.auth_time;
  if (!payload.sub || typeof authTime !== 'number' || authTime > now || (payload.iat as number) > now) {
    throw new HttpError(401, 'invalid_token', 'Invalid token claims.');
  }
  if (payload.admin !== true) throw new HttpError(403, 'forbidden', 'Admin permission required.');
  return { uid: payload.sub, email: typeof payload.email === 'string' ? payload.email : undefined };
}
