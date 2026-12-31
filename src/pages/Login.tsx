import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Field, PageTitle } from '../components/ui';
import { useApp } from '../context/app';
import { usePrefs } from '../context/prefs';
import { auth } from '../lib/firebase';

// Sign in only. There is deliberately no registration form.
export default function Login() {
  const { t } = usePrefs();
  const { user, isAdmin, ready } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  if (isAdmin) return <Navigate to="/admin" replace />;
  return (
    <div className="mx-auto max-w-sm">
      <PageTitle>{t('login')}</PageTitle>
      {ready && user ? (
        <div className="card space-y-3">
          <p className="text-danger">{t('notAdmin')}</p>
          <button className="btn" onClick={() => signOut(auth)}>{t('logout')}</button>
        </div>
      ) : (
        <form className="card space-y-3" onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(false);
          await signInWithEmailAndPassword(auth, email, password).catch(() => setError(true));
          setBusy(false);
        }}>
          <Field label={t('email')}><input type="email" required autoComplete="username" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label={t('password')}><input type="password" required autoComplete="current-password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {error && <p role="alert" className="text-danger">{t('loginFailed')}</p>}
          <button className="btn-primary w-full" disabled={busy}>{t('login')}</button>
        </form>
      )}
    </div>
  );
}
