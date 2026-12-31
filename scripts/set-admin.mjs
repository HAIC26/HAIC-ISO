// Run ONCE on your own computer. Grants (or removes) the admin custom claim.
//   node set-admin.mjs <path-to-service-account.json> <email> [--remove]
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [keyPath, email, flag] = process.argv.slice(2);
if (!keyPath || !email) {
  console.error('Usage: node set-admin.mjs <service-account.json> <email> [--remove]');
  process.exit(1);
}
initializeApp({ credential: cert(JSON.parse(readFileSync(keyPath, 'utf8'))) });
const auth = getAuth();
const user = await auth.getUserByEmail(email).catch((error) => {
  if (error.code !== 'auth/user-not-found') throw error;
  console.error('User not found. Create it first: Firebase Console > Authentication > Users > Add user.');
  process.exit(1);
});
const claims = { ...(user.customClaims ?? {}) };
if (flag === '--remove') delete claims.admin;
else claims.admin = true;
await auth.setCustomUserClaims(user.uid, claims);
if (flag === '--remove') await auth.revokeRefreshTokens(user.uid);
console.log(`${flag === '--remove' ? 'Removed admin from' : 'Granted admin to'} ${email} (${user.uid}). Sign out and sign in again.`);
