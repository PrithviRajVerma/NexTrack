import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authStore } from '@/store/authStore';

/**
 * Completes the OAuth2 redirect by exchanging the HttpOnly refresh_token cookie
 * for an access token and user profile before entering the app.
 */
export const OAuthCallback: React.FC = () => {
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const completeLogin = async () => {
      const ok = await authStore.refreshSession();
      if (!active) return;
      navigate(ok ? '/' : '/auth/login?error=oauth2_failure', { replace: true });
    };
    completeLogin();
    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
      Completing sign in...
    </div>
  );
};
