import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, Mail, UserRound } from 'lucide-react';
import { signIn, signUp } from '../lib/auth';
import { Logo } from '../components/Logo';
import { MentorBot } from '../components/MentorBot';

export function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'signup') await signUp(name, email, password);
      else await signIn(email, password);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login">
      <div className="login-wordmark" aria-hidden>
        AI MENTOR
      </div>

      <div className="login-window">
        <div className="window-bar" aria-hidden>
          <span className="lights">
            <i />
            <i />
            <i />
          </span>
          <span className="window-url">
            <Lock size={12} /> aimentor.app
          </span>
        </div>

        <div className="login-body">
          <aside className="login-hero">
            <div className="login-brand">
              <Logo size={30} />
              <span>AI Mentor</span>
            </div>
            <MentorBot className="login-bot" waveKey={mode} talking={busy} />
            <h1>Learn to code inside the tools real engineers use.</h1>
            <p>Your 3D mentor sits next to VS Code, shows you where to click, and explains why every line matters.</p>
          </aside>

          <form className="login-form" onSubmit={submit} noValidate>
            <h2>{mode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
            <p className="muted">
              {mode === 'signin' ? 'Sign in to pick up where you left off.' : 'Two minutes from now you will be writing real code.'}
            </p>

            {mode === 'signup' && (
              <label className="field">
                <span>Your name</span>
                <span className="input-icon">
                  <UserRound size={17} />
                  <input autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Rivera" />
                </span>
              </label>
            )}
            <label className="field">
              <span>Email</span>
              <span className="input-icon">
                <Mail size={17} />
                <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </span>
            </label>
            <label className="field">
              <span>Password</span>
              <span className="input-icon">
                <Lock size={17} />
                <input
                  type={show ? 'text' : 'password'}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
                <button type="button" className="icon-btn" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>

            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn-lg" disabled={busy}>
              {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : 'Create account'} <ArrowRight size={18} />
            </button>

            <p className="switch">
              {mode === 'signin' ? "New here?" : 'Already have an account?'}{' '}
              <button type="button" className="link-btn" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); }}>
                {mode === 'signin' ? 'Create an account' : 'Sign in'}
              </button>
            </p>
            <p className="fineprint">Accounts are stored on this device until cloud sync is ready. Your password is never saved.</p>
          </form>
        </div>
      </div>
    </div>
  );
}
