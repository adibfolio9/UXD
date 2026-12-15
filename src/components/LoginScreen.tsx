import { useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID, auth, signInWithGoogleAndWorkspace } from '../firebase';

export type AuthMode = 'signin' | 'signup' | 'reset';

interface LoginScreenProps {
  unverifiedUser: User | null;
  isDark: boolean;
  initialMode?: AuthMode;
  onBackToLanding?: () => void;
  onToggleTheme: () => void;
  onRefreshVerification: () => Promise<boolean>;
}

function mapAuthError(code: string): string {
  switch (code) {
    case 'auth/operation-not-allowed':
      return `This sign-in method is not enabled on Firebase project "${FIREBASE_PROJECT_ID}". Check Authentication → Sign-in method in Firebase Console.`;
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup is already open. Please finish signing in or try again.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return `This domain is not authorized for Firebase project "${FIREBASE_PROJECT_ID}". Add it under Authentication → Settings → Authorized domains.`;
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your connection and try again.';
    default:
      return code
        ? `Authentication failed (${code}). Please verify your credentials and try again.`
        : 'Authentication failed. Please verify your credentials and try again.';
  }
}

export function LoginScreen({
  unverifiedUser,
  isDark,
  initialMode = 'signin',
  onBackToLanding,
  onToggleTheme,
  onRefreshVerification,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg(null);
    setInfoMsg(null);
  }, [initialMode]);

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogleAndWorkspace();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setErrorMsg(mapAuthError(code));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg('Please enter your email address.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfoMsg(`Password reset email sent to ${trimmedEmail}. Check your inbox.`);
        setMode('signin');
      } else if (mode === 'signup') {
        if (password.length < 6) {
          setErrorMsg('Password must be at least 6 characters long.');
          setSubmitting(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim() });
        }
        await sendEmailVerification(cred.user);
        setInfoMsg('Verification email sent. Please check your inbox to activate your workspace.');
      } else {
        await signInWithEmailAndPassword(auth, trimmedEmail, password);
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setErrorMsg(mapAuthError(code));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await sendEmailVerification(unverifiedUser);
      setInfoMsg(`Verification link resent to ${unverifiedUser.email}.`);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setErrorMsg(mapAuthError(code));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F5] dark:bg-[#141312] text-[#191819] dark:text-[#F5F4F2] flex flex-col justify-between p-6 relative">
      {/* Top Bar */}
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/image_9e6b3606.png"
              alt="UXD Vault official logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-cover bg-[#191819] shrink-0"
            />
            <span className="font-semibold text-[15px] tracking-[-0.01em]">
              UXD Vault
            </span>
          </div>

          {onBackToLanding && !unverifiedUser && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="h-9 px-3 rounded-[8px] text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:bg-[#EEECE9] dark:hover:bg-[#282623] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Overview</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          <span>{isDark ? 'Light' : 'Dark'}</span>
        </button>
      </div>

      {/* Main Credential Card */}
      <div className="w-full max-w-[420px] mx-auto my-8">
        <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-6 sm:p-8 space-y-6">
          {unverifiedUser ? (
            <div className="space-y-5">
              <div className="space-y-1.5 text-center">
                <div className="w-11 h-11 rounded-xl bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29] dark:text-[#F26D3D] flex items-center justify-center mx-auto mb-3">
                  <Mail className="w-5 h-5" />
                </div>
                <h1 className="text-[20px] font-bold tracking-[-0.02em]">
                  Verify Your Email
                </h1>
                <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] leading-relaxed">
                  We sent a verification link to{' '}
                  <span className="font-semibold text-[#191819] dark:text-[#F5F4F2]">
                    {unverifiedUser.email}
                  </span>
                  . Verify your email before accessing workspace records.
                </p>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#DC2626]/20 flex items-start gap-2 text-xs text-[#DC2626] dark:text-[#F87171]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="p-3 rounded-xl bg-[#F0FDF4] dark:bg-[#16A34A]/15 border border-[#16A34A]/25 flex items-start gap-2 text-xs text-[#15803D] dark:text-[#4ADE80]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    setErrorMsg(null);
                    setInfoMsg(null);
                    try {
                      const verified = await onRefreshVerification();
                      if (!verified) {
                        setErrorMsg(
                          'Your email is not verified yet. Please click the verification link sent to your inbox, then try again.'
                        );
                      }
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="w-full h-10 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>I&apos;ve Verified — Continue</span>
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleResendVerification()}
                  className="w-full h-10 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F4F2EF] dark:bg-[#282623] text-xs font-semibold hover:bg-[#EEECE9] dark:hover:bg-[#32302C] transition-colors disabled:opacity-50"
                >
                  Resend Verification Email
                </button>

                <button
                  type="button"
                  onClick={() => void signOut(auth)}
                  className="w-full h-9 px-3 rounded-[8px] text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Use a Different Account</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2 text-center">
                <img
                  src="/assets/aistudio/image_9e6b3606.png"
                  alt="UXD Vault official logo"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover bg-[#191819] mx-auto mb-3"
                />
                <h1 className="text-[22px] font-bold tracking-[-0.02em]">
                  {mode === 'signin'
                    ? 'Sign in to UXD Vault'
                    : mode === 'signup'
                      ? 'Create Workspace Account'
                      : 'Reset Password'}
                </h1>
                <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                  {mode === 'signin'
                    ? 'Access your 633+ candidate records, Kanban board, and workflow statuses.'
                    : mode === 'signup'
                      ? 'Set up your credentials to open your dashboard, import sheets, and manage candidates.'
                      : 'Enter your email address to receive a password reset link.'}
                </p>
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleSignIn()}
                className="w-full h-10 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50"
              >
                <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                </span>
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-[#E7E5E2] dark:border-[#2E2C29]" />
                <span className="px-3 text-[11px] font-medium text-[#A09E9B]">
                  or continue with email
                </span>
                <div className="flex-1 border-t border-[#E7E5E2] dark:border-[#2E2C29]" />
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] dark:bg-[#DC2626]/15 border border-[#DC2626]/20 flex items-start gap-2 text-xs text-[#DC2626] dark:text-[#F87171]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="p-3 rounded-xl bg-[#F0FDF4] dark:bg-[#16A34A]/15 border border-[#16A34A]/25 flex items-start gap-2 text-xs text-[#15803D] dark:text-[#4ADE80]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5">
                {mode === 'signup' && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-fullname"
                      className="block text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]"
                    >
                      Full Name
                    </label>
                    <input
                      id="login-fullname"
                      type="text"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Rivera"
                      className="w-full h-10 px-3 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full h-10 px-3 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
                  />
                </div>

                {mode !== 'reset' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]"
                      >
                        Password
                      </label>
                      {mode === 'signin' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrorMsg(null);
                            setInfoMsg(null);
                          }}
                          className="text-[11px] font-medium text-[#EA5A29] hover:underline"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full h-10 pl-3 pr-10 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A09E9B] hover:text-[#191819] dark:hover:text-[#F5F4F2]"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 px-4 rounded-[8px] bg-[#191819] hover:bg-[#2C2A2B] dark:bg-[#282623] dark:hover:bg-[#32302C] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? 'Please wait...'
                      : mode === 'signin'
                        ? 'Sign In'
                        : mode === 'signup'
                          ? 'Create Account'
                          : 'Send Reset Link'}
                  </span>
                </button>
              </form>

              <div className="pt-2 border-t border-[#E7E5E2] dark:border-[#2E2C29] text-center text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                {mode === 'signin' ? (
                  <>
                    Don&apos;t have credentials?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="font-semibold text-[#EA5A29] hover:underline"
                    >
                      Create account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signin');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="font-semibold text-[#EA5A29] hover:underline"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="text-center text-[11px] text-[#A09E9B]">
        Protected by Firebase Authentication &amp; private user-scoped rules
      </div>
    </div>
  );
}
