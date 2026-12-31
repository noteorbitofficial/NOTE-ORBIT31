import React, { useMemo, useState } from 'react';
import { Eye, Loader2, Mail, RotateCw, Search, Send, X } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { authFetch } from '../../lib/firebase';
import { EmailLog } from '../../types/noteorbit';

export const AdminEmailHistoryView: React.FC = () => {
  const {
    emailLogs,
    orders,
    appendEmailLog,
    resendOrderConfirmationEmail,
    pushToast,
  } = useNoteOrbit();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [selectedLog, setSelectedLog] = useState<EmailLog | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return emailLogs.filter((log) => {
      if (statusFilter !== 'all' && log.status !== statusFilter) return false;
      const logType = log.emailType || (log.orderRef ? 'purchase_confirmation' : 'other');
      if (typeFilter !== 'all' && logType !== typeFilter) return false;
      if (!q) return true;
      return (
        log.recipient.toLowerCase().includes(q) ||
        log.subject.toLowerCase().includes(q) ||
        (log.orderRef || '').toLowerCase().includes(q) ||
        log.templateName.toLowerCase().includes(q)
      );
    });
  }, [emailLogs, searchQuery, statusFilter, typeFilter]);

  const handleRetry = async (log: EmailLog) => {
    setRetryingId(log.id);
    try {
      const matchedOrder = orders.find(
        (o) =>
          (log.orderId && o.id === log.orderId) ||
          (log.orderRef && o.orderRef === log.orderRef)
      );
      if (matchedOrder && matchedOrder.paymentStatus === 'verified') {
        await resendOrderConfirmationEmail(matchedOrder.id);
        return;
      }

      const resp = await authFetch('/api/admin/email/send', {
        method: 'POST',
        body: JSON.stringify({
          to: log.recipient,
          subject: log.subject || log.templateName,
          body: `This is a retried message for "${log.templateName}".`,
        }),
      });
      const result = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        provider?: string;
        status?: 'accepted' | 'delivered' | 'failed';
        messageId?: string;
        error?: string;
      };
      const nextStatus = resp.ok && result.ok ? result.status || 'accepted' : 'failed';
      await appendEmailLog({
        id: `el-${Date.now()}`,
        recipient: log.recipient,
        templateName: `${log.templateName} (Retry)`,
        subject: log.subject,
        emailType: log.emailType || 'other',
        orderId: log.orderId,
        orderRef: log.orderRef,
        status: nextStatus,
        provider: result.provider || log.provider,
        providerMessageId: result.messageId,
        failureReason: nextStatus === 'failed' ? result.error : undefined,
        sentAt: new Date().toISOString().replace('T', ' ').slice(0, 16),
      });
      if (nextStatus === 'failed') {
        pushToast('Retry failed', result.error || 'Verify provider settings', 'error');
      } else {
        pushToast('Email accepted by provider', log.recipient, 'success');
      }
    } finally {
      setRetryingId(null);
    }
  };

  const renderStatusBadge = (status: EmailLog['status']) => {
    if (status === 'delivered') {
      return (
        <span className="rounded-full bg-[#E2F6EF] px-2.5 py-0.5 text-[11px] font-bold text-[#18916C]">
          Delivered
        </span>
      );
    }
    if (status === 'accepted') {
      return (
        <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800">
          Accepted by Provider
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
          Failed
        </span>
      );
    }
    if (status === 'pending') {
      return (
        <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
          Pending
        </span>
      );
    }
    return (
      <span className="rounded-full bg-[#EDE9F6] px-2.5 py-0.5 text-[11px] font-bold text-[#5D4B8A]">
        Simulated
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1C172B]">Email Delivery History</h1>
        <p className="text-sm text-[#554E63]">
          Inspect real provider acceptance and delivery logs, failure reasons, related orders, and retry or resend emails.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#787085]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search recipient, subject, order ID…"
            className="h-10 w-full rounded-lg border border-[#E5D4C2] bg-white pr-3 pl-9 text-xs text-[#1C172B]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded-lg border border-[#E5D4C2] bg-white px-3 text-xs font-semibold text-[#1C172B]"
        >
          <option value="all">All Statuses</option>
          <option value="accepted">Accepted by Provider</option>
          <option value="delivered">Delivered</option>
          <option value="failed">Failed</option>
          <option value="pending">Pending</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-10 rounded-lg border border-[#E5D4C2] bg-white px-3 text-xs font-semibold text-[#1C172B]"
        >
          <option value="all">All Email Types</option>
          <option value="purchase_confirmation">Purchase Confirmation</option>
          <option value="account">Account</option>
          <option value="password_reset">Password Reset</option>
          <option value="delivery">Delivery</option>
          <option value="test">Test Email</option>
          <option value="other">Other</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <table className="w-full min-w-[920px] text-left text-xs">
          <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] font-semibold text-[#554E63]">
            <tr>
              <th className="px-5 py-3">Recipient</th>
              <th className="px-4 py-3">Subject &amp; Type</th>
              <th className="px-4 py-3">Order ID</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Failure Reason</th>
              <th className="px-4 py-3">Sent At</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {filteredLogs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#787085]">
                  <Mail className="mx-auto mb-2 h-7 w-7 text-[#C6B5A4]" />
                  No email delivery records match your filters.
                </td>
              </tr>
            ) : (
              filteredLogs.map((log) => {
                const busy = retryingId === log.id;
                const logType = log.emailType || (log.orderRef ? 'purchase_confirmation' : 'other');
                return (
                  <tr key={log.id} className="hover:bg-[#FAF6F0]/60">
                    <td className="px-5 py-3.5 font-mono font-semibold text-[#1C172B]">
                      {log.recipient}
                    </td>
                    <td className="max-w-[240px] px-4 py-3.5">
                      <p className="truncate font-semibold text-[#1C172B]">{log.subject || log.templateName}</p>
                      <p className="capitalize text-[#787085]">{logType.replace(/_/g, ' ')} · {log.provider}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#554E63]">{log.orderRef || '—'}</td>
                    <td className="px-4 py-3.5">{renderStatusBadge(log.status)}</td>
                    <td className="max-w-[180px] truncate px-4 py-3.5 text-rose-700" title={log.failureReason}>
                      {log.failureReason || '—'}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[#787085]">{log.sentAt}</td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="rounded-lg border border-[#E5D4C2] p-1.5 text-[#554E63] hover:border-[#5D4B8A]"
                          title="Inspect details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRetry(log)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#5D4B8A]/30 bg-[#EDE9F6]/60 px-2.5 py-1 text-[11px] font-semibold text-[#5D4B8A] hover:bg-[#EDE9F6] disabled:opacity-60"
                        >
                          {busy ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : log.status === 'failed' ? (
                            <RotateCw className="h-3 w-3" />
                          ) : (
                            <Send className="h-3 w-3" />
                          )}
                          <span>{log.status === 'failed' ? 'Retry' : 'Resend'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Email Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => setSelectedLog(null)} />
          <div className="relative w-full max-w-lg rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[#E5D4C2] pb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#1C172B]">Email Delivery Detail</h2>
                <p className="font-mono text-xs text-[#787085]">{selectedLog.id}</p>
              </div>
              <button type="button" onClick={() => setSelectedLog(null)} className="p-1 text-[#787085]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex justify-between gap-4 border-b border-[#E5D4C2] pb-2">
                <dt className="text-[#787085]">Recipient</dt>
                <dd className="font-mono font-semibold text-[#1C172B]">{selectedLog.recipient}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E5D4C2] pb-2">
                <dt className="text-[#787085]">Subject</dt>
                <dd className="text-right font-semibold text-[#1C172B]">{selectedLog.subject || selectedLog.templateName}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E5D4C2] pb-2">
                <dt className="text-[#787085]">Provider</dt>
                <dd className="font-semibold text-[#1C172B]">{selectedLog.provider}</dd>
              </div>
              <div className="flex justify-between gap-4 border-b border-[#E5D4C2] pb-2">
                <dt className="text-[#787085]">Status</dt>
                <dd>{renderStatusBadge(selectedLog.status)}</dd>
              </div>
              {selectedLog.providerMessageId && (
                <div className="flex justify-between gap-4 border-b border-[#E5D4C2] pb-2">
                  <dt className="text-[#787085]">Provider Message ID</dt>
                  <dd className="font-mono text-[#1C172B]">{selectedLog.providerMessageId}</dd>
                </div>
              )}
              {selectedLog.orderRef && (
                <div className="flex justify-between gap-4 border-b border-[#E5D4C2] pb-2">
                  <dt className="text-[#787085]">Related Order</dt>
                  <dd className="font-mono font-semibold text-[#1C172B]">{selectedLog.orderRef}</dd>
                </div>
              )}
              <div className="flex justify-between gap-4 border-b border-[#E5D4C2] pb-2">
                <dt className="text-[#787085]">Timestamp</dt>
                <dd className="font-mono text-[#1C172B]">{selectedLog.sentAt}</dd>
              </div>
              {selectedLog.failureReason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
                  <p className="font-bold">Failure Reason</p>
                  <p className="mt-1">{selectedLog.failureReason}</p>
                </div>
              )}
            </dl>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => handleRetry(selectedLog)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#5D4B8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{selectedLog.status === 'failed' ? 'Retry Email' : 'Resend Email'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
