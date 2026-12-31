import { PaymentGateway, QrPaymentSettings } from '../types/noteorbit';

export interface CheckoutPaymentOption {
  id: string;
  label: string;
  description: string;
  type: 'gateway' | 'upi_qr';
  displayOrder: number;
  isDefault: boolean;
  logoBadge: string;
  methods: string[];
  mode?: 'sandbox' | 'production';
  gateway?: PaymentGateway;
}

export function getActiveCheckoutOptions(
  gateways: PaymentGateway[],
  qrSettings: QrPaymentSettings
): CheckoutPaymentOption[] {
  const activeGateways: CheckoutPaymentOption[] = gateways
    .filter((gw) => gw.enabled && gw.isConfigured)
    .map((gw) => ({
      id: gw.id,
      label: gw.displayName,
      description: gw.description,
      type: 'gateway' as const,
      displayOrder: gw.displayOrder,
      isDefault: gw.isDefault,
      logoBadge: gw.logoBadge,
      methods: gw.paymentMethods,
      mode: gw.mode,
      gateway: gw,
    }));

  if (qrSettings.enabled && qrSettings.merchantUpiId.trim()) {
    activeGateways.push({
      id: 'upi-qr',
      label: 'UPI QR Payment',
      description: 'Scan with GPay, PhonePe, Paytm, or BHIM (Manual / Webhook Verification).',
      type: 'upi_qr',
      displayOrder: qrSettings.displayOrder,
      isDefault: activeGateways.every((g) => !g.isDefault),
      logoBadge: 'QR',
      methods: ['UPI QR', 'Manual UTR'],
    });
  }

  return activeGateways.sort((a, b) => a.displayOrder - b.displayOrder);
}

export function buildUpiPaymentUri(
  upiId: string,
  payeeName: string,
  amountInr: number,
  orderRef: string
): string {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: payeeName.trim(),
    am: amountInr.toFixed(2),
    cu: 'INR',
    tn: `NoteOrbit ${orderRef}`,
  });
  return `upi://pay?${params.toString()}`;
}

export function validateGatewayDraft(gateway: Partial<PaymentGateway>): string[] {
  const errors: string[] = [];
  if (!gateway.displayName?.trim()) errors.push('Display Name is required.');
  if (!gateway.name?.trim()) errors.push('Internal Gateway Name (slug) is required.');
  if (!gateway.apiBaseUrl?.trim() || !/^https?:\/\//.test(gateway.apiBaseUrl.trim())) {
    errors.push('Valid API Base URL starting with http:// or https:// is required.');
  }
  if (!gateway.apiEndpoint?.trim()) errors.push('API Endpoint path is required.');
  if (!gateway.webhookUrl?.trim()) errors.push('Webhook URL is required for verified settlement.');
  if (!gateway.callbackUrl?.trim()) errors.push('Callback URL is required.');
  return errors;
}

export function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}
