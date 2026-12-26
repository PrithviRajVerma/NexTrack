import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Link2, Unlink, FolderGit2, ExternalLink, AlertCircle } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { apiClient } from '@/lib/axios';
import { formatDate } from '@/utils/formatDate';

interface OAuthIdentity {
  id: string;
  provider: string;
  providerUserId: string;
  providerEmail: string;
  createdAt: string;
}

interface LinkedIdentitiesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Modal for managing the authenticated user's linked external OAuth2 SSO identities (GitHub & Google).
 */
export const LinkedIdentitiesModal: React.FC<LinkedIdentitiesModalProps> = ({ isOpen, onClose }) => {
  const queryClient = useQueryClient();
  const [unlinkingProvider, setUnlinkingProvider] = useState<string | null>(null);
  const [unlinkError, setUnlinkError] = useState<string | null>(null);

  const { data: oauthIdentities = [], isLoading, refetch } = useQuery<OAuthIdentity[]>({
    queryKey: ['oauth-identities'],
    enabled: isOpen,
    queryFn: async () => {
      try {
        const res = await apiClient.get<OAuthIdentity[]>('/auth/oauth2/identities');
        return res.data;
      } catch {
        return [];
      }
    },
  });

  const handleUnlinkOAuth = async (provider: string) => {
    try {
      setUnlinkError(null);
      setUnlinkingProvider(provider);
      await apiClient.delete(`/auth/oauth2/identities/${provider.toLowerCase()}`);
      refetch();
      queryClient.invalidateQueries({ queryKey: ['oauth-identities'] });
    } catch (err: any) {
      setUnlinkError(
        err?.response?.data?.message ||
          err?.message ||
          `Failed to unlink ${provider}.`
      );
    } finally {
      setUnlinkingProvider(null);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setUnlinkError(null);
        onClose();
      }}
      maxWidth="lg"
      title={
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          <span>Linked OAuth2 Single Sign-On Identities</span>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Secure OAuth2 authentication via GitHub and Google for your personal NexTrack account.
        </p>

        {unlinkError && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{unlinkError}</span>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          {isLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading linked identities...</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {oauthIdentities.length > 0 ? (
                oauthIdentities.map((ident) => (
                  <div
                    key={ident.id}
                    className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <Link2 className="w-4 h-4 text-brand-500" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{ident.provider} Account</span>
                          <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-1.5 py-0.2 rounded border border-emerald-500/20">
                            LINKED
                          </span>
                        </div>
                        <div className="text-slate-400 font-mono text-[11px] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                          <span>User ID: {ident.providerUserId}</span>
                          {ident.providerEmail && (
                            <>
                              <span>•</span>
                              <span className="truncate">{ident.providerEmail}</span>
                            </>
                          )}
                          <span>•</span>
                          <span>Linked {formatDate(ident.createdAt)}</span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={unlinkingProvider === ident.provider}
                      onClick={() => handleUnlinkOAuth(ident.provider)}
                      className="px-2.5 py-1 rounded border border-rose-200 dark:border-rose-900/50 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                      <span>{unlinkingProvider === ident.provider ? 'Unlinking...' : 'Unlink'}</span>
                    </button>
                  </div>
                ))
              ) : (
                <div className="p-6 text-center text-slate-400">
                  No external OAuth2 identities linked to this profile.
                </div>
              )}

              <div className="p-3.5 bg-slate-50/70 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Link additional external identity provider:
                </span>
                <div className="flex items-center gap-2">
                  <a
                    href="/oauth2/authorization/github"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
                  >
                    <FolderGit2 className="w-3.5 h-3.5" />
                    <span>Connect GitHub</span>
                  </a>
                  <a
                    href="/oauth2/authorization/google"
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Connect Google</span>
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
