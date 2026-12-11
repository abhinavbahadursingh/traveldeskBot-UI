import { useEffect, useState } from 'react';
import { getUserSession, setSignInHandler, type UserSession } from '../../services/book';

/** The /book sign-in for the trip pages: the session, and why to ask for it (or null). */
export function useSignedIn(why: string) {
  const [session, setSession] = useState<UserSession | null>(getUserSession);
  const [signingIn, setSigningIn] = useState<string | null>(() => (getUserSession() ? null : why));
  useEffect(() => {
    setSignInHandler(() => {
      setSession(null);
      setSigningIn((r) => r ?? 'Your sign-in has expired. Sign in again.');
    });
    return () => setSignInHandler(null);
  }, []);
  const signedIn = (s: UserSession) => { setSession(s); setSigningIn(null); };
  return { session, signingIn, setSigningIn, signedIn };
}
