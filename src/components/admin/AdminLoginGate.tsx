import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import {
  INITIAL_ADMIN_EMAIL,
  sendAdminPasswordReset,
  signInWithEmailPassword,
} from '../../lib/firebase';

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled in your Firebase Console yet. Enable it under Authentication → Sign-in method → Email/Password.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password') || raw.includes('auth/user-not-found')) {
    return 'Invalid email address or password.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many failed attempts. Please wait a moment and try again.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  return raw;
}

export const AdminLoginGate: React.FC = () => {
  const {
    authReady,
    firebaseUser,
    signInWithGoogleAccount,
    logoutAdmin,
    navigateCustomer,
    pushToast,
  } = useNoteOrbit();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setSigningInGoogle(true);
    try {
      await signInWithGoogleAccount();
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    if (!email.trim()) {
      setErrorMsg('Please enter your administrator email address.');
      return;
    }

    setSubmittingEmail(true);
    try {
      if (forgotMode) {
        await sendAdminPasswordReset(email.trim());
        setSuccessMsg(`Password reset email sent to ${email.trim()}. Check your inbox.`);
        pushToast('Reset link sent', email.trim(), 'success');
        setForgotMode(false);
      } else {
        const cred = await signInWithEmailPassword(email.trim(), password);
        setPassword('');
        const signedInEmail = (cred.user.email || '').toLowerCase();
        if (signedInEmail !== INITIAL_ADMIN_EMAIL.toLowerCase()) {
          setErrorMsg('This account does not have administrator access.');
        } else {
          pushToast('Signed in to Admin', cred.user.email || undefined, 'success');
        }
      }
    } catch (err) {
      setErrorMsg(formatAuthError(err));
    } finally {
      setSubmittingEmail(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5E8D9] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#E5D4C2] bg-white p-8 shadow-md">
        <div className="flex items-center gap-2.5">
          <BookOpen className="h-6 w-6 text-[#5D4B8A]" strokeWidth={2.2} />
          <span className="text-lg font-extrabold tracking-tight text-[#1C172B]">
            NoteOrbit
          </span>
        </div>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-[#1C172B]">
          Admin Login
        </h1>
        <p className="mt-1.5 text-sm text-[#554E63]">
          Sign in to access the NoteOrbit operations dashboard for catalog management, payment gateways, orders, email delivery, and settings.
        </p>

        {!authReady ? (
          <div className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] py-6 text-sm text-[#554E63]">
            <Loader2 className="h-4 w-4 animate-spin text-[#5D4B8A]" />
            <span>Verifying session…</span>
          </div>
        ) : firebaseUser ? (
          <div className="mt-6 space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
              <div className="space-y-1">
                <p className="font-bold">Administrator access required</p>
                <p>
                  You are signed in as{' '}
                  <span className="font-mono font-semibold">{firebaseUser.email || 'unknown account'}</span>
                  {!firebaseUser.emailVerified ? ' (email not verified)' : ''}.
                </p>
                <p>
                  Sign in with the verified admin account{' '}
                  <span className="font-mono font-semibold">{INITIAL_ADMIN_EMAIL}</span> to open the dashboard.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={logoutAdmin}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-5 py-3 text-sm font-semibold text-[#1C172B] transition-colors hover:border-[#5D4B8A]"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out &amp; Switch Account</span>
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-2 rounded-xl border border-[#9CDAC3] bg-[#E2F6EF]/60 p-3 text-xs text-[#1C172B]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#18916C]" />
              <p>
                Protected by Firebase Authentication and backend role verification. Authorized admin:{' '}
                <span className="font-mono font-semibold">{INITIAL_ADMIN_EMAIL}</span>.
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                {errorMsg}
              </div>
            )}
            {successMsg && (
              <div className="rounded-xl border border-[#9CDAC3] bg-[#E2F6EF]/70 px-3.5 py-2.5 text-xs text-[#156E52]">
                {successMsg}
              </div>
            )}

            {/* Existing Google Sign-In (unchanged & independent) */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={signingInGoogle || submittingEmail}
              className="inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-[#5D4B8A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#4E3D7A] disabled:opacity-60"
            >
              {signingInGoogle ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Opening Google Sign-In…</span>
                </>
              ) : (
                <span>Continue with Google</span>
              )}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#E5D4C2]" />
              <span className="mx-3 shrink-0 text-[11px] font-semibold tracking-wider text-[#787085] uppercase">
                Or sign in with email
              </span>
              <div className="flex-grow border-t border-[#E5D4C2]" />
            </div>

            {/* Additional Email & Password Admin Login */}
            <form onSubmit={handleEmailLogin} className="space-y-3.5">
              <label className="block text-xs font-semibold text-[#554E63]">
                Email Address
                <div className="relative mt-1">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#787085]" />
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="noteorbit.official@gmail.com"
                    className="h-11 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] pr-3 pl-9 text-sm font-normal text-[#1C172B] focus:border-[#5D4B8A] focus:bg-white focus:outline-none"
                  />
                </div>
              </label>

              {!forgotMode && (
                <label className="block text-xs font-semibold text-[#554E63]">
                  Password
                  <div className="relative mt-1">
                    <input
                      required
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="h-11 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] pr-10 pl-3 text-sm font-normal text-[#1C172B] focus:border-[#5D4B8A] focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#787085] hover:text-[#5D4B8A]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={submittingEmail || signingInGoogle}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#5D4B8A] bg-white px-5 py-2.5 text-sm font-semibold text-[#5D4B8A] transition-colors hover:bg-[#EDE9F6] disabled:opacity-60"
              >
                {submittingEmail && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{forgotMode ? 'Send Password Reset Email' : 'Login'}</span>
              </button>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setSuccessMsg('');
                    setForgotMode((prev) => !prev);
                  }}
                  className="text-xs font-semibold text-[#5D4B8A] hover:underline"
                >
                  {forgotMode ? 'Back to Login' : 'Forgot Password?'}
                </button>
              </div>
            </form>
          </div>
        )}

        <button
          type="button"
          onClick={() => navigateCustomer('home')}
          className="mt-6 inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold text-[#5D4B8A] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Return to Customer Storefront</span>
        </button>
      </div>
    </div>
  );
};
