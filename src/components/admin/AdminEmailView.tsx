import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Send, ShieldCheck } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { authFetch } from '../../lib/firebase';
import { EmailProviderType, EmailTemplate } from '../../types/noteorbit';

interface ServerEmailStatus {
  configured: boolean;
  source: 'admin_vault' | 'env' | 'none';
  hasSecretStored: boolean;
  provider?: string;
}

export const AdminEmailView: React.FC = () => {
  const {
    emailSettings,
    emailTemplates,
    emailLogs,
    updateEmailSettings,
    updateEmailTemplate,
    appendEmailLog,
    setAdminSection,
    pushToast,
  } = useNoteOrbit();

  const [draftSettings, setDraftSettings] = useState(emailSettings);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [selectedTplId, setSelectedTplId] = useState(emailTemplates[0]?.id ?? '');
  const [testRecipient, setTestRecipient] = useState('noteorbit.official@gmail.com');
  const [secretInput, setSecretInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [sending, setSending] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerEmailStatus | null>(null);

  const selectedTpl = emailTemplates.find((t) => t.id === selectedTplId) ?? emailTemplates[0];
  const [tplDraft, setTplDraft] = useState<EmailTemplate | undefined>(selectedTpl);
  const [tplDirty, setTplDirty] = useState(false);

  useEffect(() => {
    if (!settingsDirty) {
      setDraftSettings(emailSettings);
    }
  }, [emailSettings, settingsDirty]);

  useEffect(() => {
    if (!selectedTplId && emailTemplates[0]?.id) {
      setSelectedTplId(emailTemplates[0].id);
      if (!tplDirty) setTplDraft(emailTemplates[0]);
      return;
    }
    const latest = emailTemplates.find((t) => t.id === selectedTplId) ?? emailTemplates[0];
    if (latest && !tplDirty) {
      setTplDraft(latest);
    }
  }, [emailTemplates, selectedTplId, tplDirty]);

  useEffect(() => {
    authFetch('/api/admin/email/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setServerStatus(data as ServerEmailStatus);
      })
      .catch(() => {});
  }, []);

  const handlePickTemplate = (tpl: EmailTemplate) => {
    setSelectedTplId(tpl.id);
    setTplDraft(tpl);
    setTplDirty(false);
  };

  const handleSaveProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const resp = await authFetch('/api/admin/email/config', {
        method: 'POST',
        body: JSON.stringify({
          provider: draftSettings.provider,
          smtpHost: draftSettings.smtpHost,
          smtpPort: draftSettings.smtpPort,
          smtpUsername: draftSettings.smtpUsername,
          senderEmail: draftSettings.senderEmail,
          senderName: draftSettings.senderName,
          encryption: draftSettings.encryption,
          secret: secretInput.trim() || undefined,
        }),
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not save email credentials to server vault.');
      }
      const status = (await resp.json()) as ServerEmailStatus;
      setServerStatus(status);
      await updateEmailSettings({
        ...draftSettings,
        hasApiKeyStored:
          draftSettings.provider === 'resend'
            ? status.hasSecretStored
            : draftSettings.hasApiKeyStored,
        hasPasswordStored:
          draftSettings.provider !== 'resend'
            ? status.hasSecretStored
            : draftSettings.hasPasswordStored,
      });
      setSettingsDirty(false);
      setSecretInput('');
      pushToast(
        'Email credentials saved securely',
        'Encrypted in server vault (never stored in browser or Firestore)',
        'success'
      );
    } catch (error) {
      pushToast(
        'Save failed',
        error instanceof Error ? error.message : 'Server error',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testRecipient.trim() || !tplDraft) return;
    setSending(true);
    const nowLabel = new Date().toISOString().replace('T', ' ').slice(0, 16);
    try {
      const resp = await authFetch('/api/admin/email/send', {
        method: 'POST',
        body: JSON.stringify({
          to: testRecipient.trim(),
          subject: tplDraft.subject,
          body: tplDraft.body,
          variables: {
            customer_name: 'NoteOrbit Admin',
            order_ref: 'NO-TEST-001',
            amount_inr: '999',
            download_url: window.location.origin,
          },
        }),
      });
      const result = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        provider?: string;
        status?: 'accepted' | 'delivered' | 'failed';
        messageId?: string;
        error?: string;
      };
      const succeeded = resp.ok && Boolean(result.ok);
      await appendEmailLog({
        id: `el-${Date.now()}`,
        recipient: testRecipient.trim(),
        templateName: tplDraft.name,
        subject: tplDraft.subject,
        emailType: 'test',
        status: succeeded ? result.status || 'accepted' : 'failed',
        provider: result.provider || draftSettings.provider.toUpperCase(),
        providerMessageId: result.messageId,
        failureReason: succeeded ? undefined : result.error || 'Provider rejected request',
        sentAt: nowLabel,
      }).catch(() => {});
      if (succeeded) {
        pushToast('Test email accepted by provider', `Queued for ${testRecipient.trim()}`, 'success');
      } else {
        pushToast('Delivery failed', result.error || 'Verify provider credentials', 'error');
      }
    } catch (error) {
      pushToast(
        'Email request failed',
        error instanceof Error ? error.message : 'Check server connection',
        'error'
      );
    } finally {
      setSending(false);
    }
  };

  const deliveredCount = emailLogs.filter(
    (l) => l.status === 'delivered' || l.status === 'accepted'
  ).length;
  const failedCount = emailLogs.filter((l) => l.status === 'failed').length;
  const pendingCount = emailLogs.filter((l) => l.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">Email Configuration</h1>
          <p className="text-sm text-[#554E63]">
            Configure Resend or SMTP credentials securely in the encrypted server vault, edit all transactional templates, and test live email sending.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdminSection('email_history')}
          className="rounded-lg border border-[#5D4B8A] px-4 py-2 text-xs font-semibold text-[#5D4B8A] hover:bg-[#EDE9F6]"
        >
          View Delivery History →
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-4">
          <p className="text-xs text-[#787085]">Total Logged</p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums">{emailLogs.length}</p>
        </div>
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-4">
          <p className="text-xs text-[#787085]">Delivered</p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-[#1FAA7F]">
            {deliveredCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-4">
          <p className="text-xs text-[#787085]">Pending</p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-amber-700">
            {pendingCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-4">
          <p className="text-xs text-[#787085]">Failed</p>
          <p className="mt-1 font-mono text-xl font-extrabold tabular-nums text-rose-700">
            {failedCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-4">
          <p className="text-xs text-[#787085]">Last Activity</p>
          <p className="mt-1 font-mono text-xs font-bold text-[#1C172B]">
            {emailSettings.lastActivityAt}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-[#9CDAC3] bg-[#E2F6EF]/60 p-4 text-xs text-[#1C172B]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#18916C]" />
        <p>
          {serverStatus?.configured ? (
            <>
              <strong>Live delivery ready</strong> — credentials are encrypted on the server ({serverStatus.source === 'admin_vault' ? 'Admin Vault' : 'Environment Variable'}). Secrets are never stored in browser storage or Firestore.
            </>
          ) : (
            <>
              Enter your <strong>Resend API key</strong> or <strong>SMTP / Gmail App Password</strong> below and save. Credentials are encrypted with AES-256-GCM on the server and never returned to the browser.
            </>
          )}
        </p>
      </div>

      {/* Provider Settings + Test Email */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSaveProvider}
          className="space-y-4 rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5D4C2] pb-3">
            <h2 className="text-base font-extrabold text-[#1C172B]">Email Provider Settings</h2>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#1C172B]">
              <input
                type="checkbox"
                checked={draftSettings.automaticEmailsEnabled}
                onChange={(e) => {
                  setDraftSettings({ ...draftSettings, automaticEmailsEnabled: e.target.checked });
                  setSettingsDirty(true);
                }}
              />
              Enable Automatic Delivery Emails
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#554E63]">
              Provider
              <select
                value={draftSettings.provider}
                onChange={(e) => {
                  setDraftSettings({
                    ...draftSettings,
                    provider: e.target.value as EmailProviderType,
                  });
                  setSettingsDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
              >
                <option value="resend">Resend</option>
                <option value="smtp">SMTP</option>
                <option value="gmail_smtp">Gmail SMTP</option>
                <option value="custom_smtp">Custom SMTP</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              Encryption
              <select
                value={draftSettings.encryption}
                onChange={(e) => {
                  setDraftSettings({
                    ...draftSettings,
                    encryption: e.target.value as 'TLS' | 'SSL' | 'NONE',
                  });
                  setSettingsDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
              >
                <option value="TLS">TLS</option>
                <option value="SSL">SSL</option>
                <option value="NONE">None</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              SMTP Host
              <input
                value={draftSettings.smtpHost}
                onChange={(e) => {
                  setDraftSettings({ ...draftSettings, smtpHost: e.target.value });
                  setSettingsDirty(true);
                }}
                placeholder="smtp.gmail.com"
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal"
              />
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              SMTP Port
              <input
                value={draftSettings.smtpPort}
                onChange={(e) => {
                  setDraftSettings({ ...draftSettings, smtpPort: e.target.value });
                  setSettingsDirty(true);
                }}
                placeholder="587"
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal"
              />
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              Sender Name
              <input
                value={draftSettings.senderName}
                onChange={(e) => {
                  setDraftSettings({ ...draftSettings, senderName: e.target.value });
                  setSettingsDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
              />
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              Sender Email
              <input
                value={draftSettings.senderEmail}
                onChange={(e) => {
                  setDraftSettings({ ...draftSettings, senderEmail: e.target.value });
                  setSettingsDirty(true);
                }}
                placeholder="orders@noteorbit.in"
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal"
              />
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              SMTP Username
              <input
                value={draftSettings.smtpUsername}
                onChange={(e) => {
                  setDraftSettings({ ...draftSettings, smtpUsername: e.target.value });
                  setSettingsDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal"
              />
            </label>
            <label className="text-xs font-semibold text-[#554E63]">
              <span className="inline-flex items-center gap-1.5">
                App Password / API Key (Write-only)
                {serverStatus?.hasSecretStored && (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#1FAA7F]" />
                )}
              </span>
              <input
                type="password"
                value={secretInput}
                onChange={(e) => setSecretInput(e.target.value)}
                placeholder={
                  serverStatus?.hasSecretStored
                    ? '•••••••• (stored — leave blank to keep)'
                    : 'Paste Resend key or SMTP password'
                }
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>{saving ? 'Encrypting & Saving…' : 'Save Provider Configuration'}</span>
          </button>
        </form>

        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-4">
          <h2 className="text-base font-extrabold text-[#1C172B]">Send Live Test Email</h2>
          <p className="mt-1 text-xs text-[#554E63]">
            Sends the currently selected template via your configured server provider and logs the real delivery outcome.
          </p>
          <label className="mt-4 block text-xs font-semibold text-[#554E63]">
            Recipient Email
            <input
              type="email"
              value={testRecipient}
              onChange={(e) => setTestRecipient(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
            />
          </label>
          <button
            type="button"
            disabled={sending}
            onClick={handleSendTest}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1FAA7F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#18916C] disabled:opacity-60"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>{sending ? 'Sending…' : 'Send Test Email'}</span>
          </button>
        </div>
      </div>

      {/* 8 Editable Email Templates */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-1.5 rounded-2xl border border-[#E5D4C2] bg-white p-4 lg:col-span-4">
          <h2 className="px-2 pb-2 text-sm font-extrabold text-[#1C172B]">
            Email Templates ({emailTemplates.length})
          </h2>
          {emailTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handlePickTemplate(tpl)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                tpl.id === selectedTplId
                  ? 'bg-[#5D4B8A] text-white'
                  : 'text-[#1C172B] hover:bg-[#EDE9F6]'
              }`}
            >
              <span className="truncate">{tpl.name}</span>
              <span className={tpl.enabled ? 'opacity-80' : 'opacity-40'}>
                {tpl.enabled ? 'On' : 'Off'}
              </span>
            </button>
          ))}
        </div>

        {tplDraft ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingTpl) return;
              setSavingTpl(true);
              try {
                await updateEmailTemplate({
                  ...tplDraft,
                  updatedAt: new Date().toISOString().slice(0, 10),
                });
                setTplDirty(false);
              } finally {
                setSavingTpl(false);
              }
            }}
            className="space-y-4 rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#1C172B]">{tplDraft.name}</h3>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={tplDraft.enabled}
                  onChange={(e) => {
                    setTplDraft({ ...tplDraft, enabled: e.target.checked });
                    setTplDirty(true);
                  }}
                />
                Enabled
              </label>
            </div>
            <label className="block text-xs font-semibold text-[#554E63]">
              Subject Line
              <input
                value={tplDraft.subject}
                onChange={(e) => {
                  setTplDraft({ ...tplDraft, subject: e.target.value });
                  setTplDirty(true);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-[#554E63]">
              Message Body (merge tags: {'{{customer_name}}'}, {'{{order_ref}}'}, {'{{amount_inr}}'}, {'{{download_url}}'})
              <textarea
                rows={7}
                value={tplDraft.body}
                onChange={(e) => {
                  setTplDraft({ ...tplDraft, body: e.target.value });
                  setTplDirty(true);
                }}
                className="mt-1 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] p-3 font-mono text-xs font-normal leading-relaxed"
              />
            </label>
            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={savingTpl}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
              >
                {savingTpl && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{savingTpl ? 'Saving…' : 'Save Template'}</span>
              </button>
              {tplDirty && (
                <span className="text-xs font-semibold text-amber-700">Unsaved template edits</span>
              )}
            </div>
          </form>
        ) : (
          <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 text-sm text-[#787085] lg:col-span-8">
            No email templates available.
          </div>
        )}
      </div>

      {/* Email Logs */}
      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <div className="border-b border-[#E5D4C2] px-6 py-4">
          <h2 className="text-base font-extrabold text-[#1C172B]">Email Delivery Logs</h2>
        </div>
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead className="bg-[#FAF6F0] font-semibold text-[#554E63]">
            <tr>
              <th className="px-5 py-3">Recipient</th>
              <th className="px-4 py-3">Template</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3">Sent At</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {emailLogs.map((log) => (
              <tr key={log.id}>
                <td className="px-5 py-3 font-mono">{log.recipient}</td>
                <td className="px-4 py-3 font-semibold text-[#1C172B]">{log.templateName}</td>
                <td className="px-4 py-3 text-[#554E63]">{log.provider}</td>
                <td
                  className={`px-4 py-3 font-semibold capitalize ${
                    log.status === 'delivered' || log.status === 'accepted'
                      ? 'text-[#1FAA7F]'
                      : log.status === 'failed'
                      ? 'text-rose-700'
                      : 'text-amber-700'
                  }`}
                >
                  {log.status.replace('_', ' ')}
                </td>
                <td className="px-5 py-3 font-mono text-[#787085]">{log.sentAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
