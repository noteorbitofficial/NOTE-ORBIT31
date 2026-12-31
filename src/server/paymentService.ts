import crypto from 'crypto';
import {
  findGatewayByProviderType,
  getGatewayVaultConfig,
  type GatewayVaultConfig,
  validateSafeExternalHttpsUrl,
} from './secretVault.ts';

const ENV_WEBHOOK_SECRETS: Record<string, string | undefined> = {
  razorpay: process.env.RAZORPAY_WEBHOOK_SECRET,
  cashfree: process.env.CASHFREE_WEBHOOK_SECRET,
  phonepe: process.env.PHONEPE_WEBHOOK_SECRET,
  payu: process.env.PAYU_WEBHOOK_SECRET,
  custom: process.env.CUSTOM_GATEWAY_WEBHOOK_SECRET,
};

export function resolveWebhookSecret(provider: string): string | undefined {
  const vaultMatch = findGatewayByProviderType(provider);
  if (vaultMatch?.webhookSecret) {
    return vaultMatch.webhookSecret;
  }
  return ENV_WEBHOOK_SECRETS[provider.toLowerCase()];
}

export function getWebhookCapabilityMap(): Record<string, boolean> {
  return {
    razorpay: Boolean(resolveWebhookSecret('razorpay')),
    cashfree: Boolean(resolveWebhookSecret('cashfree')),
    phonepe: Boolean(resolveWebhookSecret('phonepe')),
    payu: Boolean(resolveWebhookSecret('payu')),
    custom: Boolean(resolveWebhookSecret('custom')),
  };
}

export interface ParsedWebhookPayload {
  event: string;
  orderRef?: string;
  providerOrderId?: string;
  providerPaymentId?: string;
  amountInr?: number;
  currency?: string;
  status: 'verified' | 'failed' | 'refunded' | 'unknown';
}

export function parseProviderWebhook(
  provider: string,
  payload: Record<string, unknown>
): ParsedWebhookPayload {
  const event = typeof payload.event === 'string' ? payload.event : typeof payload.type === 'string' ? payload.type : 'unknown';

  if (provider === 'razorpay') {
    const p = (payload.payload as Record<string, any> | undefined)?.payment?.entity;
    const lowerEvent = event.toLowerCase();
    const status =
      lowerEvent.includes('captured') || p?.status === 'captured'
        ? 'verified'
        : lowerEvent.includes('refund')
        ? 'refunded'
        : lowerEvent.includes('failed') || p?.status === 'failed'
        ? 'failed'
        : 'unknown';
    return {
      event,
      orderRef: typeof p?.notes?.orderRef === 'string' ? p.notes.orderRef : undefined,
      providerOrderId: typeof p?.order_id === 'string' ? p.order_id : undefined,
      providerPaymentId: typeof p?.id === 'string' ? p.id : undefined,
      amountInr: typeof p?.amount === 'number' ? p.amount / 100 : undefined,
      currency: typeof p?.currency === 'string' ? p.currency : 'INR',
      status,
    };
  }

  if (provider === 'cashfree') {
    const data = (payload.data as Record<string, any> | undefined) || {};
    const order = data.order || {};
    const payment = data.payment || {};
    const payStatus = String(payment.payment_status || event).toUpperCase();
    const status =
      payStatus.includes('SUCCESS') || payStatus.includes('PAID')
        ? 'verified'
        : payStatus.includes('REFUND')
        ? 'refunded'
        : payStatus.includes('FAIL')
        ? 'failed'
        : 'unknown';
    return {
      event,
      orderRef: typeof order.order_id === 'string' ? order.order_id : undefined,
      providerOrderId: typeof order.order_id === 'string' ? order.order_id : undefined,
      providerPaymentId: payment.cf_payment_id ? String(payment.cf_payment_id) : undefined,
      amountInr: typeof order.order_amount === 'number' ? order.order_amount : undefined,
      currency: typeof order.order_currency === 'string' ? order.order_currency : 'INR',
      status,
    };
  }

  // Generic / PhonePe / PayU / Custom compatible contract
  const rawStatus = String(payload.status || event).toUpperCase();
  const status =
    rawStatus.includes('PAID') || rawStatus.includes('SUCCESS') || rawStatus.includes('VERIFIED')
      ? 'verified'
      : rawStatus.includes('REFUND')
      ? 'refunded'
      : rawStatus.includes('FAIL')
      ? 'failed'
      : 'unknown';

  return {
    event,
    orderRef:
      typeof payload.orderRef === 'string'
        ? payload.orderRef
        : typeof payload.order_id === 'string'
        ? payload.order_id
        : undefined,
    providerOrderId: typeof payload.providerOrderId === 'string' ? payload.providerOrderId : undefined,
    providerPaymentId:
      typeof payload.payment_id === 'string'
        ? payload.payment_id
        : typeof payload.transactionId === 'string'
        ? payload.transactionId
        : undefined,
    amountInr: typeof payload.amountInr === 'number' ? payload.amountInr : undefined,
    currency: typeof payload.currency === 'string' ? payload.currency : 'INR',
    status,
  };
}

export async function testGatewayConnection(gatewayId: string): Promise<{
  ok: boolean;
  message: string;
  details?: string;
}> {
  const cfg = getGatewayVaultConfig(gatewayId);
  if (!cfg) {
    return {
      ok: false,
      message: 'No credentials saved in server vault yet. Edit this gateway and save your API key, secret, and webhook secret.',
    };
  }

  try {
    validateSafeExternalHttpsUrl(cfg.apiBaseUrl);
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Invalid Base URL.' };
  }

  if (!cfg.apiKey && !cfg.apiSecret && !cfg.webhookSecret) {
    return {
      ok: false,
      message: 'Gateway record exists, but no API key, secret, or webhook secret has been stored yet.',
    };
  }

  if (cfg.providerType === 'razorpay' && cfg.apiKey && cfg.apiSecret) {
    try {
      const basic = Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64');
      const resp = await fetch('https://api.razorpay.com/v1/orders?count=1', {
        headers: { Authorization: `Basic ${basic}` },
      });
      if (resp.ok) {
        return {
          ok: true,
          message: 'Razorpay credentials verified live against api.razorpay.com.',
        };
      }
      return {
        ok: false,
        message: `Razorpay rejected credentials (HTTP ${resp.status}). Verify Key ID and Key Secret.`,
      };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not reach Razorpay API.',
      };
    }
  }

  return {
    ok: true,
    message: `${cfg.displayName} HTTPS endpoint & encrypted vault credentials validated.`,
    details: `Mode: ${cfg.mode}. Webhook secret: ${cfg.webhookSecret ? 'configured' : 'missing'}.`,
  };
}

export async function createLiveProviderOrder(params: {
  gatewayId: string;
  orderRef: string;
  amountInr: number;
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
}): Promise<{
  ok: boolean;
  providerOrderId?: string;
  paymentSessionId?: string;
  checkoutUrl?: string;
  publicKeyId?: string;
  provider?: string;
  error?: string;
}> {
  const cfg: GatewayVaultConfig | undefined = getGatewayVaultConfig(params.gatewayId);
  if (!cfg || !cfg.apiKey || !cfg.apiSecret) {
    return {
      ok: false,
      error:
        'Live API credentials are not stored for this gateway yet. Configure them in Admin → Payment Gateways to enable live checkout sessions.',
    };
  }

  try {
    const safeBase = validateSafeExternalHttpsUrl(cfg.apiBaseUrl);

    if (cfg.providerType === 'razorpay') {
      const basic = Buffer.from(`${cfg.apiKey}:${cfg.apiSecret}`).toString('base64');
      const resp = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(params.amountInr * 100),
          currency: 'INR',
          receipt: params.orderRef.slice(0, 40),
          notes: {
            orderRef: params.orderRef,
            customerEmail: params.customerEmail,
          },
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as { id?: string; error?: { description?: string } };
      if (!resp.ok || !json.id) {
        return {
          ok: false,
          error: json.error?.description || `Razorpay order creation failed (HTTP ${resp.status}).`,
        };
      }
      return {
        ok: true,
        provider: 'razorpay',
        providerOrderId: json.id,
        publicKeyId: cfg.apiKey,
      };
    }

    if (cfg.providerType === 'cashfree') {
      const endpoint = new URL(cfg.apiEndpoint || '/pg/orders', safeBase).toString();
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'x-client-id': cfg.apiKey,
          'x-client-secret': cfg.apiSecret,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: params.orderRef,
          order_amount: params.amountInr,
          order_currency: 'INR',
          customer_details: {
            customer_id: `cust_${crypto.createHash('sha1').update(params.customerEmail).digest('hex').slice(0, 12)}`,
            customer_email: params.customerEmail,
            customer_name: params.customerName,
            customer_phone: params.customerPhone || '9999999999',
          },
        }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        cf_order_id?: string | number;
        payment_session_id?: string;
        message?: string;
      };
      if (!resp.ok || !json.payment_session_id) {
        return {
          ok: false,
          error: json.message || `Cashfree order creation failed (HTTP ${resp.status}).`,
        };
      }
      return {
        ok: true,
        provider: 'cashfree',
        providerOrderId: String(json.cf_order_id || params.orderRef),
        paymentSessionId: json.payment_session_id,
      };
    }

    return {
      ok: false,
      error: `Live server-side order creation for ${cfg.displayName} (${cfg.providerType}) uses the signed webhook endpoint /api/webhooks/${cfg.providerType}.`,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Payment provider request failed.',
    };
  }
}
