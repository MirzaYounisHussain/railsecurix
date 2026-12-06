import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ShieldAlert, Ban, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const BannedAccountModal: React.FC = () => {
  const { banAlert, clearBanAlert } = useAuth();

  if (!banAlert) return null;

  const handleClose = () => {
    clearBanAlert();
    if (window.location.pathname !== '/') {
      window.location.href = '/';
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border-2 border-rose-600 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="bg-rose-600 px-6 py-4 text-white flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <Ban className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold leading-tight">
              Login Banned — Script / Extension Detected
            </h2>
            <p className="text-xs text-rose-100">
              RailSecurix Mouse-Click Detection System
            </p>
          </div>
        </div>

        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-900 dark:text-rose-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              <span className="flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                Account: {banAlert.username}
              </span>
              {typeof banAlert.score === 'number' && (
                <span>Risk Score: {banAlert.score}/100</span>
              )}
            </div>
            <p className="font-semibold">
              Your login has been banned because you are using automated scripts or an extension.
            </p>
            {banAlert.reason && (
              <p className="text-xs text-rose-800 dark:text-rose-300">
                <strong>Detection Evidence:</strong> {banAlert.reason}
              </p>
            )}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 p-3 text-xs text-slate-700 dark:text-slate-300">
            <Lock className="w-4 h-4 mt-0.5 text-slate-500 shrink-0" />
            <span>
              Your session has been terminated. Only an Administrator can review this detection and unban your account from the Admin Dashboard.
            </span>
          </div>

          <Button
            type="button"
            onClick={handleClose}
            className="w-full bg-rose-600 hover:bg-rose-700 text-white font-bold"
          >
            Acknowledge & Return Home
          </Button>
        </div>
      </div>
    </div>
  );
};
