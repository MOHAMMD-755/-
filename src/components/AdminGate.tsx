import { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, Loader2, Lock, ShieldCheck } from 'lucide-react';

interface AdminGateProps {
  onAuthenticated: (token: string) => void;
  onCancel: () => void;
}

interface AuthStatusResponse {
  configured: boolean;
  needsSetup: boolean;
  authenticated: boolean;
}

export function AdminGate({ onAuthenticated, onCancel }: AdminGateProps) {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch('/api/admin/status');
        if (!res.ok) throw new Error('status_failed');
        const data = (await res.json()) as AuthStatusResponse;
        if (!active) return;
        setNeedsSetup(Boolean(data.needsSetup));
      } catch {
        if (!active) return;
        setError('تعذر الاتصال بالخادم. أعد المحاولة بعد قليل.');
      } finally {
        if (active) setLoadingStatus(false);
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanPass = passcode.trim();
    if (needsSetup) {
      if (cleanPass.length < 6) {
        setError('اختر كلمة مرور من 6 أحرف أو أرقام على الأقل.');
        return;
      }
      if (cleanPass !== confirmPasscode.trim()) {
        setError('كلمتا المرور غير متطابقتين.');
        return;
      }
    } else if (!cleanPass) {
      setError('أدخل كلمة مرور المنظم.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: cleanPass }),
      });
      const data = (await res.json()) as {
        token?: string;
        error?: string;
        needsSetup?: boolean;
      };

      if (!res.ok) {
        if (data.needsSetup) setNeedsSetup(true);
        setError(data.error || 'تعذر التحقق من كلمة المرور.');
        return;
      }

      if (data.token) {
        onAuthenticated(data.token);
      } else {
        setError('حدث خطأ غير متوقع أثناء الدخول.');
      }
    } catch {
      setError('تعذر الاتصال بالخادم. أعد المحاولة.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen ambient-canvas text-slate-100 relative flex items-center justify-center p-4">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 subtle-grid z-0" />

      <div className="relative z-10 w-full max-w-sm glass-panel rounded-2xl p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal-400/15 border border-teal-400/30 text-teal-300 flex items-center justify-center shrink-0">
            {needsSetup ? <ShieldCheck className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
          </div>
          <div>
            <h1 className="font-display text-lg font-extrabold text-white">
              {needsSetup ? 'تعيين كلمة مرور المنظم' : 'دخول المنظم'}
            </h1>
            <p className="text-xs text-slate-400">
              {needsSetup
                ? 'أول مرة فقط — لحماية الكشوفات من الزوار'
                : 'مخصص للمنظم فقط لإدارة الأسماء والباصات والسكن'}
            </p>
          </div>
        </div>

        {loadingStatus ? (
          <div className="py-10 flex items-center justify-center text-slate-400 gap-2 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-teal-300" />
            <span>جاري التحقق...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label htmlFor="admin-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
                {needsSetup ? 'كلمة المرور الجديدة' : 'كلمة المرور'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-pass"
                  type="password"
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder={needsSetup ? '6 أحرف أو أرقام على الأقل' : '••••••••'}
                  className="saas-input w-full h-11 pr-9 pl-3 rounded-xl text-sm"
                  autoFocus
                />
              </div>
            </div>

            {needsSetup && (
              <div>
                <label
                  htmlFor="admin-pass-confirm"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  تأكيد كلمة المرور
                </label>
                <input
                  id="admin-pass-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPasscode}
                  onChange={(e) => {
                    setConfirmPasscode(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="أعد كتابة كلمة المرور"
                  className="saas-input w-full h-11 px-3 rounded-xl text-sm"
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-500/12 border border-rose-400/30 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 rounded-xl bg-gradient-to-l from-teal-400 to-cyan-400 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:from-teal-300 hover:to-cyan-300 disabled:opacity-50 cursor-pointer transition-all"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{needsSetup ? 'حفظ والدخول للوحة' : 'دخول'}</span>
            </button>

            <button
              type="button"
              onClick={onCancel}
              className="w-full h-9 rounded-xl text-xs font-medium text-slate-400 hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>العودة لصفحة تسجيل الزوار</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
