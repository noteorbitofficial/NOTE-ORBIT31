import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { authFetch } from '../../lib/firebase';
import { formatInr, validateGatewayDraft } from '../../services/paymentAdapter';
import { AuthMethodType, GatewayProviderType, PaymentGateway } from '../../types/noteorbit';

interface GatewayVaultStatus {
  hasApiKey: boolean;
  hasApiSecret: boolean;
  hasWebhookSecret: boolean;
  apiKeyHint: string;
  mode: 'sandbox' | 'production';
  updatedAt: string;
}

interface VerifiedWebhookEvent {
  id: string;
  provider: string;
  event: string;
  orderRef?: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  amountInr?: number;
  currency?: string;
  status: 'verified' | 'failed' | 'refunded' | 'unknown';
  receivedAt: string;
  applied: boolean;
}

const EMPTY_CUSTOM_GATEWAY: PaymentGateway = {
  id: '',
  name: '',
  displayName: '',
  providerType: 'custom',
  description: 'Custom payment adapter following NoteOrbit signed webhook contract.',
  enabled: false,
  isConfigured: true,
  isDefault: false,
  displayOrder: 5,
  mode: 'sandbox',
  apiBaseUrl: 'https://api.provider.example',
  apiEndpoint: '/v1/orders',
  requestMethod: 'POST',
  authMethod: 'bearer_token',
  merchantId: '',
  apiKeyHint: '',
  hasSecretStored: false,
  webhookUrl: 'https://your-project.supabase.co/functions/v1/webhook-custom',
  callbackUrl: 'https://noteorbit.in/checkout/verify',
  headers: [{ key: 'Content-Type', value: 'application/json' }],
  parameters: [{ key: 'currency', value: 'INR' }],
  responseOrderIdPath: 'data.order_id',
  responsePaymentUrlPath: 'data.checkout_url',
  successStatusMapping: 'PAID',
  failureStatusMapping: 'FAILED',
  supportedCurrencies: ['INR'],
  paymentMethods: ['UPI', 'Cards'],
  logoBadge: 'CG',
  transactionCount: 0,
  successfulCount: 0,
  failedCount: 0,
  lastTransactionAt: 'Never',
};

export const AdminPaymentGatewaysView: React.FC = () => {
  const {
    gateways,
    orders,
    transactions,
    upsertGateway,
    deleteGateway,
    toggleGatewayEnabled,
    setDefaultGateway,
    moveGatewayOrder,
    reconcileOrderPayment,
    pushToast,
  } = useNoteOrbit();

  const [editing, setEditing] = useState<PaymentGateway | null>(null);
  const [apiKeyDraft, setApiKeyDraft] = useState('');
  const [secretDraft, setSecretDraft] = useState('');
  const [webhookSecretDraft, setWebhookSecretDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [applyingEventId, setApplyingEventId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PaymentGateway | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [vaultStatuses, setVaultStatuses] = useState<Record<string, GatewayVaultStatus>>({});
  const [webhooksConfigured, setWebhooksConfigured] = useState<Record<string, boolean>>({});
  const [webhookEvents, setWebhookEvents] = useState<VerifiedWebhookEvent[]>([]);
  const [viewingTxnGateway, setViewingTxnGateway] = useState<PaymentGateway | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const loadServerState = useCallback(async () => {
    try {
      const [statusResp, eventsResp] = await Promise.all([
        authFetch('/api/admin/gateways/status'),
        authFetch('/api/admin/webhooks/events'),
      ]);
      if (statusResp.ok) {
        const data = (await statusResp.json()) as {
          gateways: Record<string, GatewayVaultStatus>;
          webhooksConfigured: Record<string, boolean>;
        };
        setVaultStatuses(data.gateways || {});
        setWebhooksConfigured(data.webhooksConfigured || {});
      }
      if (eventsResp.ok) {
        const data = (await eventsResp.json()) as { events: VerifiedWebhookEvent[] };
        setWebhookEvents(data.events || []);
      }
    } catch {
      // Quietly handle initial load failure
    }
  }, []);

  useEffect(() => {
    loadServerState();
  }, [loadServerState]);

  const sortedGateways = [...gateways].sort((a, b) => a.displayOrder - b.displayOrder);

  const openAddCustom = () => {
    setFormErrors([]);
    setApiKeyDraft('');
    setSecretDraft('');
    setWebhookSecretDraft('');
    setEditing({
      ...EMPTY_CUSTOM_GATEWAY,
      id: `gw-custom-${Date.now()}`,
      webhookUrl: `${window.location.origin}/api/webhooks/custom`,
      displayOrder: gateways.length + 1,
    });
  };

  const openEdit = (gw: PaymentGateway) => {
    setFormErrors([]);
    setApiKeyDraft('');
    setSecretDraft('');
    setWebhookSecretDraft('');
    setEditing({
      ...gw,
      webhookUrl: gw.webhookUrl.includes('supabase.co')
        ? `${window.location.origin}/api/webhooks/${gw.providerType}`
        : gw.webhookUrl,
      headers: gw.headers.map((h) => ({ ...h })),
      parameters: gw.parameters.map((p) => ({ ...p })),
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const errors = validateGatewayDraft(editing);
    if (errors.length > 0) {
      setFormErrors(errors);
      return;
    }

    setSaving(true);
    try {
      let nextHint = editing.apiKeyHint;
      let hasSecret = editing.hasSecretStored;

      const resp = await authFetch(`/api/admin/gateways/${encodeURIComponent(editing.id)}/credentials`, {
        method: 'POST',
        body: JSON.stringify({
          providerType: editing.providerType,
          displayName: editing.displayName,
          mode: editing.mode,
          apiBaseUrl: editing.apiBaseUrl,
          apiEndpoint: editing.apiEndpoint,
          merchantId: editing.merchantId,
          apiKey: apiKeyDraft.trim() || undefined,
          apiSecret: secretDraft.trim() || undefined,
          webhookSecret: webhookSecretDraft.trim() || undefined,
        }),
      });
      if (!resp.ok) {
        const err = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Could not save encrypted gateway credentials.');
      }
      const savedStatus = (await resp.json()) as GatewayVaultStatus;
      if (savedStatus.apiKeyHint) nextHint = savedStatus.apiKeyHint;
      hasSecret = savedStatus.hasApiSecret || savedStatus.hasWebhookSecret;

      const updated: PaymentGateway = {
        ...editing,
        apiKeyHint: nextHint,
        isConfigured: Boolean(editing.apiBaseUrl && editing.apiEndpoint && editing.webhookUrl),
        hasSecretStored: hasSecret,
      };
      await upsertGateway(updated);
      setApiKeyDraft('');
      setSecretDraft('');
      setWebhookSecretDraft('');
      setEditing(null);
      await loadServerState();
    } catch (error) {
      pushToast(
        'Save failed',
        error instanceof Error ? error.message : 'Unable to save credentials',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async (gw: PaymentGateway) => {
    setTestingId(gw.id);
    try {
      const resp = await authFetch(`/api/admin/gateways/${encodeURIComponent(gw.id)}/test`, {
        method: 'POST',
      });
      const result = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        details?: string;
      };
      pushToast(
        resp.ok && result.ok ? `${gw.displayName} Verified` : `${gw.displayName} Check Failed`,
        [result.message, result.details].filter(Boolean).join(' · '),
        resp.ok && result.ok ? 'success' : 'warning'
      );
    } catch (error) {
      pushToast('Test failed', error instanceof Error ? error.message : 'Server unreachable', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleApplyWebhookEvent = async (ev: VerifiedWebhookEvent) => {
    if (applyingEventId) return;
    const matchedOrder = orders.find(
      (o) =>
        (ev.orderRef && o.orderRef === ev.orderRef) ||
        (ev.providerOrderId && o.transactionRef === ev.providerOrderId)
    );
    if (!matchedOrder) {
      pushToast('No matching order found', `Order ref: ${ev.orderRef || ev.providerOrderId || 'missing'}`, 'warning');
      return;
    }
    if (typeof ev.amountInr === 'number' && Math.abs(ev.amountInr - matchedOrder.totalInr) > 0.5) {
      pushToast(
        'Amount mismatch blocked',
        `Webhook ₹${ev.amountInr} ≠ Order ₹${matchedOrder.totalInr}`,
        'error'
      );
      return;
    }
    const nextStatus =
      ev.status === 'verified' ? 'verified' : ev.status === 'refunded' ? 'refunded' : 'failed';
    setApplyingEventId(ev.id);
    try {
      await reconcileOrderPayment(matchedOrder.id, nextStatus, ev.providerPaymentId || ev.providerOrderId);
      await authFetch(`/api/admin/webhooks/events/${encodeURIComponent(ev.id)}/applied`, {
        method: 'POST',
      }).catch(() => {});
      await loadServerState();
    } catch (err) {
      pushToast('Webhook reconciliation failed', err instanceof Error ? err.message : 'Try again', 'error');
    } finally {
      setApplyingEventId(null);
    }
  };

  const handleConfirmDeleteGateway = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteGateway(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      pushToast('Delete failed', err instanceof Error ? err.message : 'Try again', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const gwTxns = viewingTxnGateway
    ? transactions.filter((t) => t.gatewayId === viewingTxnGateway.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1C172B]">
            Payment Gateway Management
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[#554E63]">
            Enable, disable, reorder, or add custom payment providers. Every enabled and configured gateway automatically reflects on Customer Checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddCustom}
          className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#4E3D7A]"
        >
          <Plus className="h-4 w-4" />
          <span>Add Custom Gateway</span>
        </button>
      </div>

      {/* Security Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-[#9CDAC3] bg-[#E2F6EF]/60 p-4 text-xs text-[#1C172B]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#18916C]" />
        <div>
          <p className="font-bold">Encrypted Server Credential Vault Active</p>
          <p className="mt-0.5 leading-relaxed">
            API keys, API secrets, and webhook signing secrets saved here are encrypted with AES-256-GCM on the Express server and <strong>never written to Firestore or browser storage</strong>. Incoming webhooks verify HMAC-SHA256 signatures before appearing in the Verified Webhook Events queue below.
          </p>
        </div>
      </div>

      {/* Gateway Dashboard Table */}
      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <table className="w-full min-w-[920px] text-left text-sm">
          <thead className="border-b border-[#E5D4C2] bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Gateway</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Txns / Ok / Fail</th>
              <th className="px-4 py-3">Config</th>
              <th className="px-4 py-3">Last Activity</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5D4C2]">
            {sortedGateways.map((gw, idx) => (
              <tr key={gw.id} className="hover:bg-[#FAF6F0]/60">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <span className="w-4 font-mono text-xs font-bold tabular-nums">
                      {gw.displayOrder}
                    </span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void moveGatewayOrder(gw.id, 'up').catch(() => {})}
                      className="rounded p-1 text-[#554E63] hover:bg-[#EDE9F6] disabled:opacity-30"
                      aria-label={`Move ${gw.displayName} up`}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedGateways.length - 1}
                      onClick={() => void moveGatewayOrder(gw.id, 'down').catch(() => {})}
                      className="rounded p-1 text-[#554E63] hover:bg-[#EDE9F6] disabled:opacity-30"
                      aria-label={`Move ${gw.displayName} down`}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5D4B8A] font-mono text-[11px] font-bold text-white">
                      {gw.logoBadge}
                    </span>
                    <div>
                      <p className="font-bold text-[#1C172B]">
                        {gw.displayName}
                        {gw.isDefault && (
                          <span className="ml-2 text-[11px] font-semibold text-[#1FAA7F]">
                            · Default
                          </span>
                        )}
                      </p>
                      <p className="font-mono text-[11px] text-[#787085]">{gw.mode}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-xs capitalize text-[#554E63]">{gw.providerType}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => void toggleGatewayEnabled(gw.id).catch(() => {})}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      gw.enabled
                        ? 'bg-[#E2F6EF] text-[#156E52]'
                        : 'bg-[#F5E8D9] text-[#554E63]'
                    }`}
                  >
                    {gw.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                  <span className="font-bold text-[#1C172B]">{gw.transactionCount}</span>
                  <span className="text-[#787085]"> / </span>
                  <span className="text-[#1FAA7F]">{gw.successfulCount}</span>
                  <span className="text-[#787085]"> / </span>
                  <span className="text-rose-700">{gw.failedCount}</span>
                </td>
                <td className="px-4 py-3 text-xs font-semibold">
                  {gw.isConfigured ? (
                    <span className="inline-flex items-center gap-1 text-[#1FAA7F]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Ready
                    </span>
                  ) : (
                    <span className="text-amber-700">Needs Setup</span>
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-[#787085]">
                  {gw.lastTransactionAt}
                </td>
                <td className="px-5 py-3 text-right">
                  <div className="inline-flex items-center gap-1">
                    {!gw.isDefault && gw.enabled && (
                      <button
                        type="button"
                        onClick={() => void setDefaultGateway(gw.id).catch(() => {})}
                        className="rounded-md px-2 py-1 text-[11px] font-semibold text-[#5D4B8A] hover:bg-[#EDE9F6]"
                        title="Set as default checkout gateway"
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={testingId === gw.id}
                      onClick={() => handleTestConnection(gw)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5D4C2] px-2 py-1 text-[11px] font-semibold text-[#1C172B] hover:border-[#5D4B8A] disabled:opacity-60"
                    >
                      {testingId === gw.id && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewingTxnGateway(gw)}
                      className="rounded-md border border-[#E5D4C2] px-2 py-1 text-[11px] font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
                    >
                      Txns
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(gw)}
                      className="rounded-md p-1.5 text-[#5D4B8A] hover:bg-[#EDE9F6]"
                      aria-label={`Edit ${gw.displayName}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {gw.providerType === 'custom' && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(gw)}
                        className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50"
                        aria-label={`Delete ${gw.displayName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Verified Webhook Events Queue */}
      <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white">
        <div className="flex items-center justify-between border-b border-[#E5D4C2] px-6 py-4">
          <div>
            <h2 className="text-base font-extrabold text-[#1C172B]">
              Verified Webhook Events ({webhookEvents.length})
            </h2>
            <p className="text-xs text-[#554E63]">
              Only HMAC-SHA256 verified callbacks from your configured providers appear here.
            </p>
          </div>
          <button
            type="button"
            onClick={loadServerState}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 py-1.5 text-xs font-semibold text-[#1C172B] hover:border-[#5D4B8A]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
        </div>
        {webhookEvents.length === 0 ? (
          <p className="px-6 py-8 text-center text-xs text-[#787085]">
            No verified webhooks received yet. Active webhook listeners:{' '}
            {Object.entries(webhooksConfigured)
              .filter(([, ok]) => ok)
              .map(([name]) => name)
              .join(', ') || 'none'}
            .
          </p>
        ) : (
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-[#FAF6F0] font-semibold text-[#554E63]">
              <tr>
                <th className="px-5 py-3">Provider</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Order Ref</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5D4C2]">
              {webhookEvents.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-5 py-3 font-semibold uppercase text-[#5D4B8A]">{ev.provider}</td>
                  <td className="px-4 py-3 font-mono">{ev.event}</td>
                  <td className="px-4 py-3 font-mono">{ev.orderRef || ev.providerOrderId || '—'}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {typeof ev.amountInr === 'number' ? formatInr(ev.amountInr) : '—'}
                  </td>
                  <td className="px-4 py-3 font-semibold capitalize">{ev.status}</td>
                  <td className="px-5 py-3 text-right">
                    {ev.applied ? (
                      <span className="text-[11px] font-semibold text-[#18916C]">Applied</span>
                    ) : (
                      <button
                        type="button"
                        disabled={applyingEventId === ev.id}
                        onClick={() => handleApplyWebhookEvent(ev)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#1FAA7F] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#18916C] disabled:opacity-60"
                      >
                        {applyingEventId === ev.id && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>{applyingEventId === ev.id ? 'Applying…' : 'Apply to Order'}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add / Edit Gateway Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/60" onClick={() => setEditing(null)} />
          <form
            onSubmit={handleSave}
            className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#1C172B]">
                  {editing.providerType === 'custom' ? 'Configure Custom Payment Gateway' : `Configure ${editing.displayName}`}
                </h2>
                <p className="text-xs text-[#787085]">
                  Must conform to NoteOrbit adapter API & signed webhook verification contract.
                </p>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-[#787085]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {formErrors.length > 0 && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <ul className="list-disc space-y-1 pl-4">
                  {formErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#554E63]">
                Gateway Name (slug)
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g. stripe_in"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Display Name
                <input
                  required
                  value={editing.displayName}
                  onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                  placeholder="e.g. Acme Pay"
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Provider Type
                <select
                  value={editing.providerType}
                  onChange={(e) =>
                    setEditing({ ...editing, providerType: e.target.value as GatewayProviderType })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                >
                  <option value="razorpay">Razorpay</option>
                  <option value="cashfree">Cashfree</option>
                  <option value="phonepe">PhonePe</option>
                  <option value="payu">PayU</option>
                  <option value="custom">Custom Compatible Adapter</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-[#554E63]">
                  Mode
                  <select
                    value={editing.mode}
                    onChange={(e) =>
                      setEditing({ ...editing, mode: e.target.value as 'sandbox' | 'production' })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-sm font-normal text-[#1C172B]"
                  >
                    <option value="sandbox">Sandbox</option>
                    <option value="production">Production</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#554E63]">
                  Badge (2 letters)
                  <input
                    maxLength={2}
                    value={editing.logoBadge}
                    onChange={(e) =>
                      setEditing({ ...editing, logoBadge: e.target.value.toUpperCase() })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-sm font-normal uppercase text-[#1C172B]"
                  />
                </label>
              </div>
              <label className="text-xs font-semibold text-[#554E63]">
                API Base URL
                <input
                  required
                  value={editing.apiBaseUrl}
                  onChange={(e) => setEditing({ ...editing, apiBaseUrl: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                <label className="text-xs font-semibold text-[#554E63]">
                  Method
                  <select
                    value={editing.requestMethod}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        requestMethod: e.target.value as PaymentGateway['requestMethod'],
                      })
                    }
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-2 text-xs font-normal text-[#1C172B]"
                  >
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="GET">GET</option>
                  </select>
                </label>
                <label className="col-span-2 text-xs font-semibold text-[#554E63]">
                  API Endpoint
                  <input
                    required
                    value={editing.apiEndpoint}
                    onChange={(e) => setEditing({ ...editing, apiEndpoint: e.target.value })}
                    className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                  />
                </label>
              </div>

              <label className="text-xs font-semibold text-[#554E63]">
                Merchant ID
                <input
                  value={editing.merchantId}
                  onChange={(e) => setEditing({ ...editing, merchantId: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Authentication Method
                <select
                  value={editing.authMethod}
                  onChange={(e) =>
                    setEditing({ ...editing, authMethod: e.target.value as AuthMethodType })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs font-normal text-[#1C172B]"
                >
                  <option value="bearer_token">Bearer Token</option>
                  <option value="api_key_header">API Key Header</option>
                  <option value="basic_auth">Basic Auth (Key / Secret)</option>
                  <option value="hmac_signature">HMAC Signature</option>
                  <option value="custom_headers">Custom Headers</option>
                </select>
              </label>

              <label className="text-xs font-semibold text-[#554E63]">
                <span className="inline-flex items-center gap-1.5">
                  API Key / Client ID (Write-only)
                  {vaultStatuses[editing.id]?.hasApiKey && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#1FAA7F]" />
                  )}
                </span>
                <input
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder={vaultStatuses[editing.id]?.apiKeyHint || editing.apiKeyHint || 'Enter live or test API Key'}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                <span className="inline-flex items-center gap-1.5">
                  API Secret (Write-only → Encrypted Vault)
                  {vaultStatuses[editing.id]?.hasApiSecret && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#1FAA7F]" />
                  )}
                </span>
                <input
                  type="password"
                  value={secretDraft}
                  onChange={(e) => setSecretDraft(e.target.value)}
                  placeholder={vaultStatuses[editing.id]?.hasApiSecret ? '•••••••• (stored — leave blank to keep)' : 'Enter API Secret'}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>

              <label className="text-xs font-semibold text-[#554E63] sm:col-span-2">
                <span className="inline-flex items-center gap-1.5">
                  Webhook Signing Secret (Write-only → Encrypted Vault)
                  {vaultStatuses[editing.id]?.hasWebhookSecret && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#1FAA7F]" />
                  )}
                </span>
                <input
                  type="password"
                  value={webhookSecretDraft}
                  onChange={(e) => setWebhookSecretDraft(e.target.value)}
                  placeholder={
                    vaultStatuses[editing.id]?.hasWebhookSecret
                      ? '•••••••• (stored in vault — overrides env var)'
                      : 'Enter webhook HMAC secret from provider dashboard'
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>

              <label className="text-xs font-semibold text-[#554E63] sm:col-span-2">
                Webhook URL (Copy into your provider dashboard)
                <div className="mt-1 flex gap-2">
                  <input
                    required
                    value={editing.webhookUrl}
                    onChange={(e) => setEditing({ ...editing, webhookUrl: e.target.value })}
                    className="h-10 flex-1 rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(editing.webhookUrl);
                      pushToast('Webhook URL copied', editing.webhookUrl, 'info');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5D4C2] bg-white px-3 text-xs font-semibold text-[#5D4B8A] hover:border-[#5D4B8A]"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                </div>
              </label>
              <label className="text-xs font-semibold text-[#554E63] sm:col-span-2">
                Callback URL
                <input
                  required
                  value={editing.callbackUrl}
                  onChange={(e) => setEditing({ ...editing, callbackUrl: e.target.value })}
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>

              <label className="text-xs font-semibold text-[#554E63]">
                Response Order ID Path
                <input
                  value={editing.responseOrderIdPath}
                  onChange={(e) =>
                    setEditing({ ...editing, responseOrderIdPath: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Response Checkout URL Path
                <input
                  value={editing.responsePaymentUrlPath}
                  onChange={(e) =>
                    setEditing({ ...editing, responsePaymentUrlPath: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Success Status Mapping
                <input
                  value={editing.successStatusMapping}
                  onChange={(e) =>
                    setEditing({ ...editing, successStatusMapping: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Failure Status Mapping
                <input
                  value={editing.failureStatusMapping}
                  onChange={(e) =>
                    setEditing({ ...editing, failureStatusMapping: e.target.value })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 font-mono text-xs font-normal text-[#1C172B]"
                />
              </label>

              <label className="text-xs font-semibold text-[#554E63]">
                Supported Currencies (comma separated)
                <input
                  value={editing.supportedCurrencies.join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      supportedCurrencies: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs font-normal text-[#1C172B]"
                />
              </label>
              <label className="text-xs font-semibold text-[#554E63]">
                Payment Methods (comma separated)
                <input
                  value={editing.paymentMethods.join(', ')}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      paymentMethods: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-[#E5D4C2] bg-[#FAF6F0] px-3 text-xs font-normal text-[#1C172B]"
                />
              </label>

              {/* Dynamic Request Headers */}
              <div className="sm:col-span-2 rounded-xl border border-[#E5D4C2] bg-[#FAF6F0] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1C172B]">Required Request Headers</span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        ...editing,
                        headers: [...editing.headers, { key: '', value: '' }],
                      })
                    }
                    className="text-xs font-semibold text-[#5D4B8A] hover:underline"
                  >
                    + Add Header
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {editing.headers.map((h, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2">
                      <input
                        placeholder="Header key"
                        value={h.key}
                        onChange={(e) => {
                          const next = [...editing.headers];
                          next[idx] = { ...h, key: e.target.value };
                          setEditing({ ...editing, headers: next });
                        }}
                        className="col-span-5 h-9 rounded-lg border border-[#E5D4C2] bg-white px-2.5 font-mono text-xs"
                      />
                      <input
                        placeholder="Value"
                        value={h.value}
                        onChange={(e) => {
                          const next = [...editing.headers];
                          next[idx] = { ...h, value: e.target.value };
                          setEditing({ ...editing, headers: next });
                        }}
                        className="col-span-6 h-9 rounded-lg border border-[#E5D4C2] bg-white px-2.5 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setEditing({
                            ...editing,
                            headers: editing.headers.filter((_, i) => i !== idx),
                          })
                        }
                        className="col-span-1 text-rose-600"
                      >
                        <X className="mx-auto h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 text-xs font-semibold text-[#1C172B] sm:col-span-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.enabled}
                    onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                  />
                  Enable on Customer Checkout
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.isDefault}
                    onChange={(e) => setEditing({ ...editing, isDefault: e.target.checked })}
                  />
                  Set as Default Gateway
                </label>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-[#E5D4C2] pt-4">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-[#5D4B8A] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{saving ? 'Encrypting & Saving…' : 'Save Gateway Configuration'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transactions Modal */}
      {viewingTxnGateway && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => setViewingTxnGateway(null)} />
          <div className="relative w-full max-w-2xl rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E5D4C2] pb-3">
              <h2 className="text-lg font-extrabold text-[#1C172B]">
                {viewingTxnGateway.displayName} — Transactions
              </h2>
              <button type="button" onClick={() => setViewingTxnGateway(null)} className="p-1">
                <X className="h-5 w-5" />
              </button>
            </div>
            {gwTxns.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#787085]">
                No transactions logged for this gateway yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5D4C2] text-[#554E63]">
                    <tr>
                      <th className="py-2">Order</th>
                      <th className="py-2">Provider Ref</th>
                      <th className="py-2 text-right">Amount</th>
                      <th className="py-2">Signature</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5D4C2]">
                    {gwTxns.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 font-mono font-semibold">{t.orderRef}</td>
                        <td className="py-2.5 font-mono text-[#554E63]">{t.providerRef}</td>
                        <td className="py-2.5 text-right font-mono font-bold">
                          {formatInr(t.amountInr)}
                        </td>
                        <td className="py-2.5">
                          {t.signatureVerified ? 'Verified' : 'Unverified'}
                        </td>
                        <td className="py-2.5 capitalize">{t.status.replace('_', ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Gateway Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-[#1C172B]/55" onClick={() => !deleting && setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-2xl border border-[#E5D4C2] bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-extrabold text-[#1C172B]">Delete Gateway?</h2>
            <p className="mt-2 text-xs text-[#554E63]">
              Permanently delete custom gateway <strong>{deleteTarget.displayName}</strong>? Existing transaction logs will remain intact.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[#E5D4C2] px-4 py-2 text-xs font-semibold text-[#1C172B] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDeleteGateway}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{deleting ? 'Deleting…' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
