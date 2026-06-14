import { useState, useEffect, useRef, useCallback } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { X, Loader2, RefreshCw, CheckCircle2, AlertTriangle, Send, Smartphone } from 'lucide-react';
import { sessionApi, type Session } from '../services/api';
import { useToast } from './Toast';
import { useWebSocket } from '../hooks/useWebSocket';
import './EnrollWizard.css';

type Phase = 'name' | 'qr' | 'connected' | 'error';

interface EnrollWizardProps {
  open: boolean;
  existingNames: string[];
  onClose: () => void;
  onCreated?: (session: Session) => void;
  onConnected?: () => void;
}

const POLL_MS = 3000;
const QR_TTL = 20; // WhatsApp rotates the QR roughly every 20s

/**
 * Guided "Link WhatsApp" wizard: creates a session, starts it, shows an
 * auto-refreshing QR with scanning instructions, and detects when the number
 * is connected — all in a single continuous flow. Falls back to polling so it
 * works even when the WebSocket is unavailable (e.g. behind the Vite dev proxy).
 */
export function EnrollWizard({ open, existingNames, onClose, onCreated, onConnected }: EnrollWizardProps) {
  const { t } = useTranslation();
  const toast = useToast();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>('name');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [connected, setConnected] = useState<{ phone?: string; pushName?: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(QR_TTL);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionIdRef = useRef<string | null>(null);

  // Keep parent callbacks in refs so the WebSocket subscription stays stable.
  const onConnectedRef = useRef(onConnected);
  onConnectedRef.current = onConnected;
  const onCreatedRef = useRef(onCreated);
  onCreatedRef.current = onCreated;

  const nameValid =
    name.trim().length > 0 &&
    /^[a-z0-9-]+$/.test(name) &&
    name.length <= 50 &&
    !existingNames.includes(name);

  const stopTimers = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    stopTimers();
    sessionIdRef.current = null;
    setPhase('name');
    setName('');
    setSubmitting(false);
    setQrCode(null);
    setConnected(null);
    setErrorMsg(null);
    setCountdown(QR_TTL);
  }, [stopTimers]);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

  const refreshQR = useCallback(async () => {
    const id = sessionIdRef.current;
    if (!id) return;
    try {
      const qr = await sessionApi.getQR(id);
      if (qr.qrCode) {
        setQrCode(qr.qrCode);
        setCountdown(QR_TTL);
      }
    } catch {
      // QR not generated yet; the next poll will pick it up.
    }
  }, []);

  const finishConnected = useCallback(async () => {
    const id = sessionIdRef.current;
    stopTimers();
    let detail: { phone?: string; pushName?: string } = {};
    if (id) {
      try {
        const s = await sessionApi.get(id);
        detail = { phone: s.phone, pushName: s.pushName };
      } catch {
        // keep empty detail
      }
    }
    setConnected(detail);
    setPhase('connected');
    toast.success(t('sessions.enroll.connectedToast'), detail.phone || '');
    onConnectedRef.current?.();
  }, [stopTimers, toast, t]);

  const pollStatus = useCallback(async () => {
    const id = sessionIdRef.current;
    if (!id) return;
    try {
      const s = await sessionApi.get(id);
      if (s.status === 'ready') {
        await finishConnected();
      } else if (s.status === 'qr_ready') {
        await refreshQR();
      }
    } catch {
      // transient error (session still initializing) — keep polling
    }
  }, [finishConnected, refreshQR]);

  const startEnrollment = useCallback(async () => {
    if (!nameValid) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await sessionApi.create(name);
      onCreatedRef.current?.(created);
      sessionIdRef.current = created.id;
      try {
        await sessionApi.start(created.id);
      } catch {
        // session may already be starting; the poll handles the real status
      }
      setPhase('qr');
      await refreshQR();
      pollRef.current = setInterval(pollStatus, POLL_MS);
      countdownRef.current = setInterval(() => {
        setCountdown(c => {
          if (c <= 1) {
            void refreshQR();
            return QR_TTL;
          }
          return c - 1;
        });
      }, 1000);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : t('sessions.create.errorDefault'));
      setPhase('error');
    } finally {
      setSubmitting(false);
    }
  }, [name, nameValid, refreshQR, pollStatus, t]);

  // Real-time updates when served same-origin (production). Harmless in dev.
  useWebSocket({
    onSessionStatus: useCallback(
      (e: { sessionId: string; status: string }) => {
        if (e.sessionId !== sessionIdRef.current) return;
        if (e.status === 'ready') void finishConnected();
      },
      [finishConnected],
    ),
    onQRCode: useCallback((e: { sessionId: string; qrCode: string }) => {
      if (e.sessionId !== sessionIdRef.current) return;
      if (e.qrCode) {
        setQrCode(e.qrCode);
        setCountdown(QR_TTL);
      }
    }, []),
  });

  // Clean up timers if the wizard unmounts mid-flow.
  useEffect(() => () => stopTimers(), [stopTimers]);

  if (!open) return null;

  const handleSendTest = () => {
    const id = sessionIdRef.current;
    handleClose();
    navigate(`/message-tester${id ? `?session=${id}` : ''}`);
  };

  return (
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal enroll-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t('sessions.enroll.title')}</h2>
          <button className="btn-icon" onClick={handleClose} aria-label={t('common.close')}>
            <X size={20} />
          </button>
        </div>

        {/* Step indicator */}
        <div className="enroll-steps">
          <span className={`enroll-step ${phase === 'name' ? 'active' : 'done'}`}>{t('sessions.enroll.stepName')}</span>
          <span className="enroll-step-sep" />
          <span
            className={`enroll-step ${phase === 'qr' ? 'active' : phase === 'connected' ? 'done' : ''}`}
          >
            {t('sessions.enroll.stepScan')}
          </span>
          <span className="enroll-step-sep" />
          <span className={`enroll-step ${phase === 'connected' ? 'active' : ''}`}>
            {t('sessions.enroll.stepDone')}
          </span>
        </div>

        <div className="modal-body enroll-body">
          {phase === 'name' && (
            <>
              <label>{t('sessions.create.label')}</label>
              <input
                autoFocus
                type="text"
                placeholder={t('sessions.create.placeholder')}
                value={name}
                onChange={e => setName(e.target.value.toLowerCase().replace(/\s+/g, '-'))}
                onKeyDown={e => e.key === 'Enter' && nameValid && startEnrollment()}
              />
              <p className="input-hint">
                <Trans i18nKey="sessions.create.hint" components={{ code: <code /> }} />
              </p>
              {name && !/^[a-z0-9-]+$/.test(name) && (
                <p className="input-error">{t('sessions.create.invalidChars')}</p>
              )}
              {name && name.length > 50 && (
                <p className="input-error">{t('sessions.create.tooLong', { length: name.length })}</p>
              )}
              {name && /^[a-z0-9-]+$/.test(name) && name.length <= 50 && existingNames.includes(name) && (
                <p className="input-error">{t('sessions.create.duplicate')}</p>
              )}
            </>
          )}

          {phase === 'qr' && (
            <div className="enroll-qr">
              {qrCode ? (
                <img src={qrCode} alt="QR" className="enroll-qr-img" />
              ) : (
                <div className="enroll-qr-loading">
                  <Loader2 className="animate-spin" size={48} />
                  <p>{t('sessions.qr.generating')}</p>
                </div>
              )}
              <div className="qr-instructions">
                <p className="qr-step">
                  <Trans i18nKey="sessions.qr.step1" components={{ strong: <strong /> }} />
                </p>
                <p className="qr-step">
                  <Trans i18nKey="sessions.qr.step2" components={{ strong: <strong /> }} />
                </p>
                <p className="qr-step">
                  <Trans i18nKey="sessions.qr.step3" components={{ strong: <strong /> }} />
                </p>
              </div>
              <div className="enroll-qr-meta">
                <span className="enroll-qr-countdown">
                  <RefreshCw size={14} className="spin-slow" /> {t('sessions.enroll.refreshIn', { count: countdown })}
                </span>
                <button className="btn-sm" onClick={refreshQR}>
                  <RefreshCw size={14} /> {t('sessions.enroll.regenerate')}
                </button>
              </div>
              <p className="enroll-status-line">{t('sessions.enroll.waiting')}</p>
            </div>
          )}

          {phase === 'connected' && (
            <div className="enroll-connected">
              <CheckCircle2 size={56} className="enroll-ok-icon" />
              <h3>{t('sessions.enroll.connectedTitle')}</h3>
              {connected?.phone && (
                <p className="enroll-phone">
                  <Smartphone size={16} /> {connected.phone}
                  {connected.pushName ? ` · ${connected.pushName}` : ''}
                </p>
              )}
              <p className="enroll-status-line">{t('sessions.enroll.connectedDesc')}</p>
            </div>
          )}

          {phase === 'error' && (
            <div className="enroll-error">
              <AlertTriangle size={48} className="enroll-error-icon" />
              <p>{errorMsg || t('sessions.create.errorDefault')}</p>
            </div>
          )}
        </div>

        <div className="modal-footer">
          {phase === 'name' && (
            <>
              <button className="btn-secondary" onClick={handleClose}>
                {t('common.cancel')}
              </button>
              <button className="btn-primary" onClick={startEnrollment} disabled={submitting || !nameValid}>
                {submitting ? <Loader2 className="animate-spin" size={16} /> : t('sessions.enroll.createAndLink')}
              </button>
            </>
          )}
          {phase === 'qr' && (
            <button className="btn-secondary" onClick={handleClose}>
              {t('common.close')}
            </button>
          )}
          {phase === 'connected' && (
            <>
              <button className="btn-secondary" onClick={handleClose}>
                {t('common.close')}
              </button>
              <button className="btn-primary" onClick={handleSendTest}>
                <Send size={16} /> {t('sessions.enroll.sendTest')}
              </button>
            </>
          )}
          {phase === 'error' && (
            <>
              <button className="btn-secondary" onClick={handleClose}>
                {t('common.close')}
              </button>
              <button className="btn-primary" onClick={() => setPhase('name')}>
                {t('sessions.enroll.retry')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
