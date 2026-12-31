import { onIdTokenChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { emptyBranding, loadBranding } from '../lib/data';
import { auth, db } from '../lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import type { Branding } from '../lib/types';

interface AppValue {
  user: User | null;
  isAdmin: boolean;
  ready: boolean;
  branding: Branding;
  reloadBranding: () => Promise<void>;
}
const Context = createContext<AppValue>(null!);
export const useApp = () => useContext(Context);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ user: User | null; isAdmin: boolean; ready: boolean }>({ user: null, isAdmin: false, ready: false });
  const [branding, setBranding] = useState(emptyBranding);
  const reloadBranding = async () => setBranding(await loadBranding());

  useEffect(() => {
    reloadBranding().catch(console.error);
    return onIdTokenChanged(auth, async (user) => {
      // UI hint only; the Worker and Firestore rules enforce the claim themselves.
      const isAdmin = !!user && (await user.getIdTokenResult()).claims.admin === true;
      setState({ user, isAdmin, ready: true });
      if (user && isAdmin) {
        setDoc(doc(db, 'users', user.uid), { email: user.email, lastSeenAt: Date.now() }).catch(() => undefined);
      }
    });
  }, []);

  useEffect(() => { document.title = branding.appName || 'ISO'; }, [branding.appName]);

  return <Context.Provider value={{ ...state, branding, reloadBranding }}>{children}</Context.Provider>;
}
