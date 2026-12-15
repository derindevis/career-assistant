import { useState, type FormEvent } from 'react'
import { changePassword } from '../services/api'
import WorkspaceCard from './WorkspaceCard'

type ChangePasswordCardProps = { onSessionRefreshed?: (expiresAtMs: number) => void }

export default function ChangePasswordCard({ onSessionRefreshed }: ChangePasswordCardProps) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (newPassword.length < 8) { setError('New password must be at least 8 characters long.'); return }
    if (newPassword.length > 128) { setError('New password must be 128 characters or fewer.'); return }
    if (newPassword !== confirmPassword) { setError('New password and confirmation do not match.'); return }
    if (newPassword === currentPassword) { setError('Choose a new password that differs from your current one.'); return }
    setIsSaving(true)
    try {
      const result = await changePassword(currentPassword, newPassword)
      onSessionRefreshed?.(result.expires_at * 1000)
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('')
      setMessage('Password updated. Any other signed-in sessions have been signed out.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The password could not be updated.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <WorkspaceCard
      titleId="account-title"
      title="Change your password"
      description="Account security · Updating your password signs out every other session that uses your account."
      icon={(
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <rect x="5" y="10" width="14" height="10" rx="2.5" />
          <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
          <path d="M12 14v2.5" />
        </svg>
      )}
    >
      <form className="ws-form" onSubmit={handleSubmit} noValidate>
        <div className="form-grid three">
          <div className="field-group">
            <label htmlFor="current-password">Current password</label>
            <input id="current-password" type="password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} autoComplete="current-password" />
          </div>
          <div className="field-group">
            <label htmlFor="new-password">New password</label>
            <input id="new-password" type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} autoComplete="new-password" placeholder="At least 8 characters" />
          </div>
          <div className="field-group">
            <label htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" />
          </div>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {message && <p className="form-success" role="status">{message}</p>}
        <div className="form-actions">
          <button type="submit" className="primary-button" disabled={isSaving}>{isSaving ? 'Updating password…' : 'Update password'}</button>
        </div>
      </form>
    </WorkspaceCard>
  )
}
