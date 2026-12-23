import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, KeyRound, MailCheck } from "lucide-react";
import { Link } from "react-router-dom";
import authService from "../service/authService";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resendAvailableAt, setResendAvailableAt] = useState(0);
  const [secondsUntilResend, setSecondsUntilResend] = useState(0);

  useEffect(() => {
    if (!resendAvailableAt) return undefined;
    const updateCountdown = () => setSecondsUntilResend(Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000)));
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [resendAvailableAt]);

  async function requestCode(event) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await authService.requestPasswordReset(email.trim());
      setMessage(result.message);
      setStep("code");
      setResendAvailableAt(Date.now() + 60_000);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (password !== confirmPassword) {
      setError("The passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      const result = await authService.resetPassword({ email: email.trim(), code: code.trim(), newPassword: password });
      setMessage(result.message);
      setStep("complete");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="account-shell layout-main">
      <section className="auth-card forgot-password-card">
        <Link className="auth-back" to="/login"><ArrowLeft size={15} /> Back to sign in</Link>
        <div className="auth-card__icon">{step === "complete" ? <MailCheck size={22} /> : <KeyRound size={22} />}</div>
        <p className="eyebrow typography-body">ACCOUNT RECOVERY</p>
        <h1 className="typography-h1">{step === "complete" ? "Password updated." : step === "code" ? "Check your email." : "Forgot your password?"}</h1>
        <p className="auth-card__intro typography-body">
          {step === "email" && "Enter the email address for your account and we'll send you a one-time reset code."}
          {step === "code" && `Enter the 6-digit code sent to ${email.trim()}, then choose a new password.`}
          {step === "complete" && "Your password has been changed. Sign in with your new password."}
        </p>

        {step === "email" && <form className="form-stack" onSubmit={requestCode}>
          <label className="typography-label"><span>Email address</span><input type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)}  className="typography-field"/></label>
          {error && <p className="form-error typography-body" role="alert">{error}</p>}
          <button className="button button--primary button--full auth-submit typography-button" type="submit" disabled={busy}>
            {busy ? "Sending code…" : "Send reset code"}{!busy && <ArrowRight size={16} />}
          </button>
        </form>}

        {step === "code" && <form className="form-stack" onSubmit={resetPassword}>
          {message && <p className="forgot-password-message typography-body" role="status">{message}</p>}
          <label className="typography-label"><span>6-digit email code</span><input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}  className="typography-field"/></label>
          <label className="typography-label"><span>New password</span><input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)}  className="typography-field"/></label>
          <label className="typography-label"><span>Confirm new password</span><input type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}  className="typography-field"/></label>
          {error && <p className="form-error typography-body" role="alert">{error}</p>}
          <button className="button button--primary button--full auth-submit typography-button" type="submit" disabled={busy}>
            {busy ? "Updating password…" : "Reset password"}{!busy && <ArrowRight size={16} />}
          </button>
          <button className="forgot-password-resend typography-button" type="button" disabled={busy || secondsUntilResend > 0} onClick={() => requestCode()}>
            {secondsUntilResend > 0 ? `Resend code in ${secondsUntilResend}s` : "Send a new code"}
          </button>
        </form>}

        {step === "complete" && <div className="form-stack">
          {message && <p className="forgot-password-message typography-body" role="status">{message}</p>}
          <Link className="button button--primary button--full auth-submit" to="/login">Go to sign in <ArrowRight size={16} /></Link>
        </div>}
      </section>
    </main>
  );
}
