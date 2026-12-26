import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react';
import { apiClient } from '@/lib/axios';
import { authApi } from '../services/authApi';
import { authStore, useAuth } from '@/store/authStore';
import { projectStore } from '@/store/projectStore';

interface InvitationPreview {
  id: string;
  workspaceId: string;
  workspaceName: string;
  projectId?: string | null;
  projectName?: string | null;
  email: string;
  workspaceRole: string;
  projectRole?: string | null;
  invitedByName: string;
  userExists: boolean;
  expiresAt: string;
}

export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';
  const { user, isAuthenticated, setAuth, logout } = useAuth();

  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      await authStore.initAuth();
      if (!token) {
        if (active) {
          setPreviewError('Missing invitation token.');
          setIsLoadingPreview(false);
        }
        return;
      }
      try {
        const res = await apiClient.get<InvitationPreview>(
          `/invitations/preview?token=${encodeURIComponent(token)}`
        );
        if (active) setPreview(res.data);
      } catch (err: any) {
        if (active) {
          setPreviewError(
            err?.response?.data?.message ||
              err?.response?.data?.detail ||
              err?.message ||
              'This invitation link is invalid or has expired.'
          );
        }
      } finally {
        if (active) setIsLoadingPreview(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [token]);

  const acceptAndRedirect = async () => {
    await apiClient.post('/invitations/accept', { token });
    await projectStore.fetchWorkspacesAndProjects();
    navigate('/', { replace: true });
  };

  const handleAuthenticatedAccept = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await acceptAndRedirect();
    } catch (err: any) {
      setSubmitError(
        err?.response?.data?.message ||
          err?.response?.data?.detail ||
          err?.message ||
          'Failed to accept invitation.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAuthAndAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview || !password) return;
    if (!preview.userExists && !displayName.trim()) return;

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const authRes = preview.userExists
        ? await authApi.login({ email: preview.email, password })
        : await authApi.register({
            email: preview.email,
            displayName: displayName.trim(),
            password,
          });
      setAuth(authRes.user, authRes.accessToken);
      await acceptAndRedirect();
    } catch (err: any) {
      setSubmitError(
        err?.response?.data?.message ||
          err?.response?.data?.detail ||
          err?.message ||
          'Authentication failed. Please check your credentials.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoadingPreview) {
    return (
      <div className="flex flex-col items-center gap-3 text-sm text-zinc-400">
        <Loader2 className="w-6 h-6 animate-spin" />
        <span>Verifying invitation...</span>
      </div>
    );
  }

  if (previewError || !preview) {
    return (
      <div className="w-full max-w-[400px] rounded-2xl border border-[#D0D6E0] dark:border-zinc-800 bg-white dark:bg-zinc-900/70 p-6 sm:p-8 text-center space-y-4">
        <div className="w-10 h-10 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" />
        </div>
        <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Invitation unavailable
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{previewError}</p>
        <button
          type="button"
          onClick={() => navigate('/auth/login', { replace: true })}
          className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium text-sm"
        >
          Go to sign in
        </button>
      </div>
    );
  }

  const targetName = preview.projectName
    ? `${preview.projectName} (${preview.workspaceName})`
    : preview.workspaceName;
  const roleLabel = preview.projectRole || preview.workspaceRole;
  const isMatchingSignedInUser =
    isAuthenticated && user?.email?.toLowerCase() === preview.email.toLowerCase();

  return (
    <div className="w-full max-w-[400px]">
      <div className="rounded-2xl border border-[#D0D6E0] dark:border-zinc-800/90 bg-white dark:bg-zinc-900/70 p-6 sm:p-8 shadow-xl space-y-5">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center justify-center mx-auto">
            <MailCheck className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
            Join {targetName}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            <strong>{preview.invitedByName}</strong> invited <strong>{preview.email}</strong> as{' '}
            <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
              {roleLabel}
            </span>
          </p>
        </div>

        {submitError && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        {isMatchingSignedInUser ? (
          <div className="space-y-3">
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Signed in as {user?.email}</span>
            </div>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleAuthenticatedAccept}
              className="w-full py-2.5 px-4 rounded-lg bg-[#5457CD] hover:bg-[#6366F1] text-white font-semibold text-sm disabled:opacity-50"
            >
              {isSubmitting ? 'Joining...' : 'Accept & Open Workspace'}
            </button>
          </div>
        ) : isAuthenticated ? (
          <div className="space-y-3 text-xs text-center">
            <p className="text-zinc-500 dark:text-zinc-400">
              You are currently signed in as <strong>{user?.email}</strong>. Sign out to continue as{' '}
              <strong>{preview.email}</strong>.
            </p>
            <button
              type="button"
              onClick={() => logout()}
              className="w-full py-2.5 px-4 rounded-lg border border-zinc-300 dark:border-zinc-700 font-semibold text-zinc-800 dark:text-zinc-200"
            >
              Sign out &amp; switch account
            </button>
          </div>
        ) : (
          <form onSubmit={handleAuthAndAccept} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Invited Email
              </label>
              <input
                type="email"
                value={preview.email}
                disabled
                className="w-full px-3 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-950/80 border border-zinc-200 dark:border-zinc-800 text-zinc-500 text-sm cursor-not-allowed"
              />
            </div>

            {!preview.userExists && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Jane Doe"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-400"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                {preview.userExists ? 'Password' : 'Create Password'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={preview.userExists ? 1 : 8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={preview.userExists ? 'Enter your password' : 'At least 8 characters'}
                  className="w-full pl-3 pr-10 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-zinc-400"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#5457CD] hover:bg-[#6366F1] text-white font-semibold text-sm disabled:opacity-50"
            >
              {isSubmitting
                ? 'Joining...'
                : preview.userExists
                ? 'Sign in & Accept Invitation'
                : 'Create Account & Join'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
