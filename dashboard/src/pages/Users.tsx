import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, Pencil, X, Loader2, UserCog, ShieldCheck } from 'lucide-react';
import { userApi, sessionApi, type DashUser, type Session } from '../services/api';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useToast } from '../components/Toast';
import { PageHeader } from '../components/PageHeader';
import './Users.css';

const roles = ['admin', 'operator', 'viewer'] as const;

interface FormState {
  id?: string;
  username: string;
  password: string;
  role: string;
  allowedSessions: string[];
  isActive: boolean;
}

const emptyForm: FormState = { username: '', password: '', role: 'viewer', allowedSessions: [], isActive: true };

export function Users() {
  const { t } = useTranslation();
  useDocumentTitle(t('users.title'));
  const toast = useToast();

  const [users, setUsers] = useState<DashUser[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [u, s] = await Promise.all([userApi.list(), sessionApi.list()]);
      setUsers(u);
      setSessions(s);
    } catch (err) {
      toast.error(t('users.toasts.loadFailed'), err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
    }
  }, [toast, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setForm(emptyForm);
    setEditing(false);
    setShowModal(true);
  };

  const openEdit = (u: DashUser) => {
    setForm({
      id: u.id,
      username: u.username,
      password: '',
      role: u.role,
      allowedSessions: u.allowedSessions || [],
      isActive: u.isActive,
    });
    setEditing(true);
    setShowModal(true);
  };

  const toggleSession = (id: string) => {
    setForm(f => ({
      ...f,
      allowedSessions: f.allowedSessions.includes(id)
        ? f.allowedSessions.filter(s => s !== id)
        : [...f.allowedSessions, id],
    }));
  };

  const usernameValid = /^[a-z0-9._-]{3,50}$/.test(form.username);
  const canSave = editing
    ? form.role !== '' && (!form.password || form.password.length >= 6)
    : usernameValid && form.password.length >= 6;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      if (editing && form.id) {
        await userApi.update(form.id, {
          role: form.role,
          allowedSessions: form.allowedSessions,
          isActive: form.isActive,
          ...(form.password ? { password: form.password } : {}),
        });
        toast.success(t('users.toasts.updated', { name: form.username }));
      } else {
        await userApi.create({
          username: form.username,
          password: form.password,
          role: form.role,
          allowedSessions: form.allowedSessions,
        });
        toast.success(t('users.toasts.created', { name: form.username }));
      }
      setShowModal(false);
      await load();
    } catch (err) {
      toast.error(t('users.toasts.saveFailed'), err instanceof Error ? err.message : '');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const u = users.find(x => x.id === id);
    try {
      await userApi.delete(id);
      toast.success(t('users.toasts.deleted', { name: u?.username || '' }));
      await load();
    } catch (err) {
      toast.error(t('users.toasts.deleteFailed'), err instanceof Error ? err.message : '');
    } finally {
      setDeleteId(null);
    }
  };

  const sessionsLabel = (u: DashUser) =>
    !u.allowedSessions || u.allowedSessions.length === 0
      ? t('users.allSessions')
      : u.allowedSessions
          .map(id => sessions.find(s => s.id === id)?.name || id.substring(0, 8))
          .join(', ');

  if (loading) {
    return (
      <div className="users-page" style={{ display: 'flex', justifyContent: 'center', minHeight: 400, alignItems: 'center' }}>
        <Loader2 className="animate-spin" size={32} />
      </div>
    );
  }

  return (
    <div className="users-page">
      <PageHeader
        title={t('users.title')}
        subtitle={t('users.subtitle')}
        actions={
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={18} />
            {t('users.create')}
          </button>
        }
      />

      <div className="users-grid">
        {users.length === 0 ? (
          <div className="empty-state">
            <UserCog size={48} />
            <h3>{t('users.empty.title')}</h3>
          </div>
        ) : (
          users.map(u => (
            <div key={u.id} className="user-card">
              <div className="user-card-head">
                <div className="user-name">
                  <ShieldCheck size={16} className={`role-icon ${u.role}`} />
                  <strong>{u.username}</strong>
                </div>
                <span className={`status-pill ${u.isActive ? 'ready' : 'disconnected'}`}>
                  {u.isActive ? t('common.active') : t('common.inactive')}
                </span>
              </div>
              <div className="user-meta">
                <div><span>{t('common.role')}:</span> {t(`users.roles.${u.role}`)}</div>
                <div className="user-sessions"><span>{t('users.sessions')}:</span> {sessionsLabel(u)}</div>
              </div>
              <div className="user-actions">
                <button className="btn-action" onClick={() => openEdit(u)}>
                  <Pencil size={16} /> {t('common.edit')}
                </button>
                <button className="btn-action danger" onClick={() => setDeleteId(u.id)}>
                  <Trash2 size={16} /> {t('common.delete')}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editing ? t('users.editTitle') : t('users.create')}</h2>
              <button className="btn-icon" onClick={() => setShowModal(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <label>{t('login.username')}</label>
              <input
                type="text"
                value={form.username}
                disabled={editing}
                placeholder="jdoe"
                onChange={e => setForm({ ...form, username: e.target.value.toLowerCase() })}
              />
              {!editing && form.username && !usernameValid && (
                <p className="input-error">{t('users.usernameInvalid')}</p>
              )}

              <label>{editing ? t('users.newPassword') : t('login.password')}</label>
              <input
                type="password"
                value={form.password}
                autoComplete="new-password"
                placeholder={editing ? t('users.leaveBlank') : '••••••'}
                onChange={e => setForm({ ...form, password: e.target.value })}
              />
              {form.password && form.password.length < 6 && (
                <p className="input-error">{t('users.passwordShort')}</p>
              )}

              <label>{t('common.role')}</label>
              <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>
                {roles.map(r => (
                  <option key={r} value={r}>
                    {t(`users.roles.${r}`)}
                  </option>
                ))}
              </select>

              {editing && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={e => setForm({ ...form, isActive: e.target.checked })}
                  />
                  {t('users.active')}
                </label>
              )}

              <label>{t('users.allowedSessions')}</label>
              <p className="input-hint">{t('users.allowedSessionsHint')}</p>
              <div className="session-checklist">
                {sessions.length === 0 && <span className="text-muted">{t('users.noSessions')}</span>}
                {sessions.map(s => (
                  <label key={s.id} className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={form.allowedSessions.includes(s.id)}
                      onChange={() => toggleSession(s.id)}
                    />
                    {s.name} {s.phone ? <span className="text-muted">({s.phone})</span> : null}
                  </label>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setShowModal(false)}>
                {t('common.cancel')}
              </button>
              <button className="btn-primary" onClick={handleSave} disabled={saving || !canSave}>
                {saving ? <Loader2 className="animate-spin" size={16} /> : t('common.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="modal-overlay" onClick={() => setDeleteId(null)}>
          <div className="modal confirm-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{t('users.deleteTitle')}</h2>
              <button className="btn-icon" onClick={() => setDeleteId(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <p>{t('users.deleteConfirm', { name: users.find(u => u.id === deleteId)?.username })}</p>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setDeleteId(null)}>
                {t('common.cancel')}
              </button>
              <button className="btn-danger" onClick={() => handleDelete(deleteId)}>
                {t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
