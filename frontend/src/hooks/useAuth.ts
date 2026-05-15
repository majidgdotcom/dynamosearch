import { useEffect, useState } from 'react';
import { fetchAuthSession, getCurrentUser, signOut } from 'aws-amplify/auth';

interface AuthState {
  isLoading:       boolean;
  isAuthenticated: boolean;
  isAdmin:         boolean;
  email:           string | null;
  signOut:         () => Promise<void>;
}

export function useAuth(): AuthState {
  const [state, setState] = useState<Omit<AuthState, 'signOut'>>({
    isLoading:       true,
    isAuthenticated: false,
    isAdmin:         false,
    email:           null,
  });

  useEffect(() => {
    (async () => {
      try {
        const [user, session] = await Promise.all([getCurrentUser(), fetchAuthSession()]);
        const claims   = session.tokens?.idToken?.payload ?? {};
        const rawGroups = (claims['cognito:groups'] ?? []) as string[];
        const groups    = Array.isArray(rawGroups) ? rawGroups : [rawGroups];
        setState({
          isLoading:       false,
          isAuthenticated: true,
          isAdmin:         groups.includes('admin'),
          email:           user.signInDetails?.loginId ?? null,
        });
      } catch {
        setState({ isLoading: false, isAuthenticated: false, isAdmin: false, email: null });
      }
    })();
  }, []);

  return {
    ...state,
    signOut: async () => {
      await signOut();
      setState({ isLoading: false, isAuthenticated: false, isAdmin: false, email: null });
    },
  };
}
