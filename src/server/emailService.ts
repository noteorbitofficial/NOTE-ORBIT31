import nodemailer from 'nodemailer';
import { getEmailVaultConfig } from './secretVault.ts';

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderMergeTags(
  template: string,
  variables: Record<string, string>,
  asHtml = false
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) => {
    const val = variables[key] ?? '';
    return asHtml ? escapeHtml(val) : val;
  });
}

export interface PurchaseConfirmationEmailInput {
  orderRef: string;
  transactionId: string;
  transactionDate: string;
  amountInr: number;
  paymentMethod: string;
  paymentStatus: string;
  customerName: string;
  customerEmail: string;
  items: { title: string; priceInr: number; driveUrl?: string | null }[];
  purchasesUrl: string;
  supportEmail: string;
}

export function buildPurchaseSuccessEmailHtml(input: PurchaseConfirmationEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const bookNames = input.items.map((i) => i.title).join(', ');
  const subject = `Your NoteOrbit Purchase Was Successful! — ${input.orderRef}`;
  const safeOrderRef = escapeHtml(input.orderRef);
  const safeTxnId = escapeHtml(input.transactionId);
  const safeDate = escapeHtml(input.transactionDate);
  const safeAmount = `₹${Number(input.amountInr || 0).toLocaleString('en-IN')}`;
  const safeMethod = escapeHtml(input.paymentMethod);
  const safeStatus = escapeHtml(input.paymentStatus);
  const safeName = escapeHtml(input.customerName);
  const safeEmail = escapeHtml(input.customerEmail);
  const safeBooks = escapeHtml(bookNames);
  const safePurchasesUrl = escapeHtml(input.purchasesUrl);
  const safeSupport = escapeHtml(input.supportEmail || 'noteorbit.official@gmail.com');

  const directLinksText = input.items
    .filter((i) => i.driveUrl)
    .map((i) => `- ${i.title}: ${i.driveUrl}`)
    .join('\n');

  const text = [
    `NoteOrbit — Your Purchase Was Successful!`,
    ``,
    `Thank you for purchasing from NoteOrbit, ${input.customerName}. Your eBook is now available.`,
    ``,
    `Purchased eBook(s): ${bookNames}`,
    `Access Your Purchase: ${input.purchasesUrl}`,
    directLinksText ? `\nDirect Access Links:\n${directLinksText}` : '',
    ``,
    `Order Summary:`,
    `Order ID: ${input.orderRef}`,
    `Transaction ID: ${input.transactionId}`,
    `Date: ${input.transactionDate}`,
    `Amount: ${safeAmount} INR`,
    `Payment Method: ${input.paymentMethod}`,
    `Payment Status: ${input.paymentStatus}`,
    `Customer Email: ${input.customerEmail}`,
    ``,
    `Need help? Contact ${input.supportEmail || 'noteorbit.official@gmail.com'}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const directLinkRows = input.items
    .map((item) => {
      const safeTitle = escapeHtml(item.title);
      const safePrice = `₹${Number(item.priceInr || 0).toLocaleString('en-IN')}`;
      const actionCell = item.driveUrl
        ? `<a href="${escapeHtml(item.driveUrl)}" style="display:inline-block;padding:7px 14px;background:#1FAA7F;color:#ffffff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:700;">Access eBook</a>`
        : `<a href="${safePurchasesUrl}" style="display:inline-block;padding:7px 14px;background:#5D4B8A;color:#ffffff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:700;">Open My Purchases</a>`;
      return `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #EAEAEA;font-size:13px;color:#1C172B;font-weight:600;">${safeTitle}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #EAEAEA;font-size:13px;color:#1C172B;text-align:right;font-family:monospace;">${safePrice}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #EAEAEA;text-align:right;">${actionCell}</td>
        </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:#F4F5F7;font-family:'Plus Jakarta Sans',Arial,Helvetica,sans-serif;color:#1C172B;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E6E6EA;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px;border-bottom:1px solid #EFEFF2;background:#FAF6F0;">
              <span style="font-size:19px;font-weight:800;letter-spacing:-0.02em;color:#5D4B8A;">&#128214; NoteOrbit</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 28px 20px;text-align:center;">
              <div style="width:56px;height:56px;border-radius:999px;background:#E2F6EF;color:#1FAA7F;font-size:28px;font-weight:800;line-height:56px;margin:0 auto 16px;">&#10003;</div>
              <h1 style="margin:0;font-size:24px;font-weight:800;color:#1C172B;">Your Purchase Was Successful!</h1>
              <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#554E63;">
                Thank you for purchasing from NoteOrbit, <strong>${safeName}</strong>. Your digital edition <strong>${safeBooks}</strong> is now ready to access anytime.
              </p>
              <div style="margin:24px 0 8px;">
                <a href="${safePurchasesUrl}" style="display:inline-block;padding:13px 28px;background:#1FAA7F;color:#FFFFFF;text-decoration:none;border-radius:8px;font-size:14px;font-weight:700;">Access Your Purchase</a>
              </div>
              <p style="margin:10px 0 0;font-size:12px;color:#787085;">
                Sign in with <strong>${safeEmail}</strong> to view your My Purchases library anytime across devices.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 22px;">
              <h2 style="margin:0 0 10px;font-size:14px;font-weight:800;color:#1C172B;text-transform:uppercase;letter-spacing:0.04em;">Purchased eBook(s)</h2>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #EAEAEA;border-radius:8px;border-collapse:collapse;">
                ${directLinkRows}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 28px;">
              <h2 style="margin:0 0 10px;font-size:14px;font-weight:800;color:#1C172B;text-transform:uppercase;letter-spacing:0.04em;">Order Summary</h2>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #EAEAEA;border-radius:8px;border-collapse:collapse;font-size:13px;">
                <tr><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;color:#554E63;">Order ID</td><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;text-align:right;font-family:monospace;font-weight:700;">${safeOrderRef}</td></tr>
                <tr><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;color:#554E63;">Transaction ID</td><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;text-align:right;font-family:monospace;">${safeTxnId}</td></tr>
                <tr><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;color:#554E63;">Transaction Date</td><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;text-align:right;font-family:monospace;">${safeDate}</td></tr>
                <tr><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;color:#554E63;">Payment Method</td><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;text-align:right;">${safeMethod}</td></tr>
                <tr><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;color:#554E63;">Payment Status</td><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;text-align:right;color:#1FAA7F;font-weight:700;">${safeStatus}</td></tr>
                <tr><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;color:#554E63;">Customer Email</td><td style="padding:9px 12px;border-bottom:1px solid #EFEFF2;text-align:right;">${safeEmail}</td></tr>
                <tr><td style="padding:11px 12px;font-weight:800;color:#1C172B;background:#FAF6F0;">Total Paid</td><td style="padding:11px 12px;text-align:right;font-family:monospace;font-weight:800;color:#1C172B;background:#FAF6F0;">${safeAmount} INR</td></tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;background:#FAF6F0;border-top:1px solid #EFEFF2;text-align:center;font-size:12px;color:#554E63;">
              Need help accessing your eBook? Contact us at <a href="mailto:${safeSupport}" style="color:#5D4B8A;font-weight:700;text-decoration:none;">${safeSupport}</a>.<br/>
              <span style="display:inline-block;margin-top:6px;color:#787085;">&copy; ${new Date().getFullYear()} NoteOrbit Digital Marketplace. All rights reserved.</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

export interface SendEmailRequest {
  to: string;
  subject: string;
  body: string;
  html?: string;
  variables?: Record<string, string>;
}

export interface SendEmailResult {
  ok: boolean;
  provider: string;
  status: 'accepted' | 'delivered' | 'failed';
  messageId?: string;
  error?: string;
}

export async function sendTransactionalEmail(req: SendEmailRequest): Promise<SendEmailResult> {
  const vault = getEmailVaultConfig();
  const provider = vault?.provider || (process.env.RESEND_API_KEY ? 'resend' : 'smtp');
  const senderEmail = (vault?.senderEmail || process.env.EMAIL_FROM || '').trim();
  const senderName = (vault?.senderName || 'NoteOrbit').trim();
  const recipient = req.to.trim();

  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return { ok: false, provider, status: 'failed', error: 'Invalid recipient email address.' };
  }
  if (!senderEmail) {
    return {
      ok: false,
      provider,
      status: 'failed',
      error: 'Sender email is not configured. Save your provider settings in Admin → Email.',
    };
  }

  const vars = req.variables || {};
  const renderedSubject = renderMergeTags(req.subject, vars, false).slice(0, 240);
  const renderedText = renderMergeTags(req.body, vars, false);
  const renderedHtml =
    req.html ||
    `<div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; color: #1C172B; line-height: 1.6; max-width: 600px;">${renderMergeTags(req.body, vars, true).replace(/\n/g, '<br/>')}</div>`;

  // Resend API delivery
  if (provider === 'resend') {
    const apiKey = vault?.secret || process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      return {
        ok: false,
        provider: 'RESEND',
        status: 'failed',
        error: 'Resend API key is not stored. Enter it in Admin → Email Configuration.',
      };
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${senderName} <${senderEmail}>`,
          to: [recipient],
          subject: renderedSubject,
          text: renderedText,
          html: renderedHtml,
        }),
      });
      const json = (await response.json().catch(() => ({}))) as {
        id?: string;
        message?: string;
        error?: { message?: string };
      };
      if (!response.ok) {
        return {
          ok: false,
          provider: 'RESEND',
          status: 'failed',
          error: json.message || json.error?.message || `Resend returned HTTP ${response.status}`,
        };
      }
      return {
        ok: true,
        provider: 'RESEND',
        status: 'accepted',
        messageId: json.id,
      };
    } catch (error) {
      return {
        ok: false,
        provider: 'RESEND',
        status: 'failed',
        error: error instanceof Error ? error.message : 'Network error reaching Resend.',
      };
    }
  }

  // SMTP / Gmail SMTP / Custom SMTP delivery via Nodemailer
  const host =
    vault?.smtpHost ||
    (provider === 'gmail_smtp' ? 'smtp.gmail.com' : process.env.SMTP_HOST || '');
  const port = Number(vault?.smtpPort || (vault?.encryption === 'SSL' ? 465 : 587));
  const user = vault?.smtpUsername || process.env.SMTP_USERNAME || senderEmail;
  const pass = vault?.secret || process.env.SMTP_PASSWORD?.trim();
  const secure = vault?.encryption === 'SSL' || port === 465;

  if (!host || !pass) {
    return {
      ok: false,
      provider: provider.toUpperCase(),
      status: 'failed',
      error: 'SMTP host and password/app password must be saved in Admin → Email Configuration.',
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
      tls: vault?.encryption === 'NONE' ? { rejectUnauthorized: false } : undefined,
      connectionTimeout: 12000,
    });

    const info = await transporter.sendMail({
      from: `"${senderName}" <${senderEmail}>`,
      to: recipient,
      subject: renderedSubject,
      text: renderedText,
      html: renderedHtml,
    });

    return {
      ok: true,
      provider: provider.toUpperCase(),
      status: 'accepted',
      messageId: info.messageId,
    };
  } catch (error) {
    return {
      ok: false,
      provider: provider.toUpperCase(),
      status: 'failed',
      error: error instanceof Error ? error.message : 'SMTP delivery failed.',
    };
  }
}
