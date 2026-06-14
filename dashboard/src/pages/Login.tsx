import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';
import { authApi } from '../services/api';
import './Login.css';

interface LoginProps {
  onLogin: () => void;
}

type Mode = 'password' | 'apikey';

export function Login({ onLogin }: LoginProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Mode>('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const submitPassword = async () => {
    if (!username.trim() || !password) {
      setError(t('login.credentialsRequired'));
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const { token } = await authApi.login(username.trim(), password);
      sessionStorage.setItem('openwa_token', token);
      sessionStorage.removeItem('openwa_api_key');
      onLogin();
    } catch {
      setError(t('login.invalidCredentials'));
    } finally {
      setIsLoading(false);
    }
  };

  const submitApiKey = async () => {
    if (!apiKey.trim()) {
      setError(t('login.apiKeyRequired'));
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const response = await fetch('/api/auth/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': apiKey },
      });
      if (response.ok) {
        sessionStorage.setItem('openwa_api_key', apiKey);
        sessionStorage.removeItem('openwa_token');
        onLogin();
      } else {
        setError(t('login.invalidKey'));
      }
    } catch {
      setError(t('login.connectionError'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'password') void submitPassword();
    else void submitApiKey();
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-logo">
          <img src="/pronetsys-logo-color.png" alt="Pronetsys" className="logo-icon brand-logo-light" />
          <img src="/pronetsys-logo-white.png" alt="Pronetsys" className="logo-icon brand-logo-dark" />
          <span className="version-info">
            {t('login.version', {
              version: __APP_VERSION__,
              date: new Date(__BUILD_TIME__).toLocaleDateString(),
            })}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          {mode === 'password' ? (
            <>
              <div className="input-group">
                <label htmlFor="username">{t('login.username')}</label>
                <div className="input-wrapper">
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    placeholder={t('login.usernamePlaceholder')}
                    className={error ? 'error' : ''}
                  />
                </div>
              </div>
              <div className="input-group">
                <label htmlFor="password">{t('login.password')}</label>
                <div className="input-wrapper">
                  <input
                    id="password"
                    type={showSecret ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder={t('login.passwordPlaceholder')}
                    className={error ? 'error' : ''}
                  />
                  <button type="button" className="toggle-visibility" onClick={() => setShowSecret(!showSecret)}>
                    {showSecret ? <EyeOff size={20} /> : <Eye size={20} />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="input-group">
              <label htmlFor="apiKey">{t('login.apiKey')}</label>
              <div className="input-wrapper">
                <input
                  id="apiKey"
                  type={showSecret ? 'text' : 'password'}
                  value={apiKey}
                  onChange={e => setApiKey(e.target.value)}
                  placeholder={t('login.apiKeyPlaceholder')}
                  className={error ? 'error' : ''}
                />
                <button type="button" className="toggle-visibility" onClick={() => setShowSecret(!showSecret)}>
                  {showSecret ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>
          )}

          {error && <span className="error-message">{error}</span>}

          <button type="submit" className="connect-btn" disabled={isLoading}>
            {isLoading ? t('login.connecting') : mode === 'password' ? t('login.signIn') : t('login.connect')}
          </button>
        </form>

        <p className="login-help">
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setError('');
              setMode(mode === 'password' ? 'apikey' : 'password');
            }}
          >
            {mode === 'password' ? t('login.useApiKey') : t('login.useCredentials')}
          </button>
        </p>
      </div>

      <footer className="login-footer">
        <span>{t('login.footer')}</span>
      </footer>
    </div>
  );
}
