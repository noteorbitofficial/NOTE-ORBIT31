import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { generateAdminAiOutput } from './src/server/aiService.ts';
import { buildPurchaseSuccessEmailHtml, sendTransactionalEmail } from './src/server/emailService.ts';
import { verifyEbookEntitlementById, verifyPdfEntitlement } from './src/server/entitlementService.ts';
import {
  createLiveProviderOrder,
  getWebhookCapabilityMap,
  parseProviderWebhook,
  resolveWebhookSecret,
  testGatewayConnection,
} from './src/server/paymentService.ts';
import {
  createSignedDownloadToken,
  deleteEbookDriveUrl,
  getAllGatewayVaultStatuses,
  getConfirmationEmailSentAt,
  getEbookDriveUrl,
  getEmailVaultStatus,
  GoogleDriveValidationError,
  listWebhookEvents,
  markConfirmationEmailSent,
  markWebhookEventApplied,
  maskHint,
  recordVerifiedWebhookEvent,
  saveEbookDriveUrl,
  saveEmailVaultConfig,
  saveGatewayVaultConfig,
  validateGoogleDriveUrl,
  validateSafeExternalHttpsUrl,
  verifySignedDownloadToken,
} from './src/server/secretVault.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const PDF_BASE_DIR = path.resolve(process.cwd(), process.env.PDF_STORAGE_DIR || 'storage/pdfs');
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'noteorbit.official@gmail.com').toLowerCase();

// Ensure private PDF storage directory exists outside public/dist
fs.mkdirSync(PDF_BASE_DIR, { recursive: true });

function resolveSafePdfPath(storageKey: string): string | null {
  if (!/^[a-zA-Z0-9_-]+\.pdf$/.test(storageKey)) {
    return null;
  }
  const resolved = path.resolve(PDF_BASE_DIR, storageKey);
  if (!resolved.startsWith(PDF_BASE_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, PDF_BASE_DIR),
    filename: (_req, _file, cb) => {
      const key = `ebook-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.pdf`;
      cb(null, key);
    },
  }),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max PDF
  },
  fileFilter: (_req, file, cb) => {
    const isPdf =
      file.mimetype === 'application/pdf' ||
      file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      cb(new Error('Only PDF files are accepted.'));
      return;
    }
    cb(null, true);
  },
});

const SUPPORTED_WEBHOOK_PROVIDERS = new Set(['razorpay', 'cashfree', 'phonepe', 'payu', 'custom']);

const SIGNATURE_HEADER_MAP: Record<string, string> = {
  razorpay: 'x-razorpay-signature',
  cashfree: 'x-webhook-signature',
  phonepe: 'x-verify',
  payu: 'x-payu-signature',
  custom: 'x-noteorbit-signature',
};

function verifyHmacSignature(rawBody: Buffer, signature: string, secret: string): boolean {
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const providedBuf = Buffer.from(signature.trim(), 'utf8');
  const expectedBuf = Buffer.from(expectedHex, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (no X-Frame-Options so AI Studio iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Payment Webhook endpoint uses raw body for exact HMAC verification
  app.post(
    '/api/webhooks/:provider',
    express.raw({ type: 'application/json', limit: '1mb' }),
    (req, res) => {
      const provider = String(req.params.provider || '').toLowerCase();
      if (!SUPPORTED_WEBHOOK_PROVIDERS.has(provider)) {
        res.status(404).json({ error: 'Unsupported webhook provider.' });
        return;
      }

      const secret = resolveWebhookSecret(provider);
      if (!secret) {
        res.status(503).json({
          error: `Webhook secret for ${provider} is not configured in Admin → Payment Gateways or server env vars.`,
          configured: false,
        });
        return;
      }

      const headerName = SIGNATURE_HEADER_MAP[provider];
      const signature = String(req.headers[headerName] || '');
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');

      if (!signature || !verifyHmacSignature(rawBody, signature, secret)) {
        res.status(401).json({ error: 'Invalid webhook signature.' });
        return;
      }

      let payload: Record<string, unknown> = {};
      try {
        payload = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
      } catch {
        res.status(400).json({ error: 'Invalid JSON payload.' });
        return;
      }

      const parsed = parseProviderWebhook(provider, payload);
      const dedupKey = parsed.providerPaymentId
        ? `${provider}:${parsed.event}:${parsed.providerPaymentId}`
        : undefined;
      const { entry: savedEvent, duplicate } = recordVerifiedWebhookEvent(
        {
          provider,
          event: parsed.event,
          orderRef: parsed.orderRef,
          providerOrderId: parsed.providerOrderId,
          providerPaymentId: parsed.providerPaymentId,
          amountInr: parsed.amountInr,
          currency: parsed.currency,
          status: parsed.status,
        },
        dedupKey
      );

      res.status(200).json({
        accepted: true,
        duplicate,
        provider,
        verifiedSignature: true,
        eventId: savedEvent.id,
        event: savedEvent.event,
        orderRef: savedEvent.orderRef,
        status: savedEvent.status,
      });
    }
  );

  app.use(express.json({ limit: '2mb' }));

  // Public health endpoint (reports capability presence only, never secret values)
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  app.get('/api/health', (_req, res) => {
    const emailStatus = getEmailVaultStatus();
    res.json({
      ok: true,
      service: 'noteorbit-server',
      pdfStorageReady: fs.existsSync(PDF_BASE_DIR),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      emailConfigured: emailStatus.configured,
      webhooksConfigured: getWebhookCapabilityMap(),
    });
  });

  // ---- Admin Email Configuration & Real Transactional Delivery ----
  app.get('/api/admin/email/status', requireAdmin, (_req, res) => {
    res.json(getEmailVaultStatus());
  });

  app.post('/api/admin/email/config', requireAdmin, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const provider = String(body.provider || 'smtp');
    if (!['resend', 'smtp', 'gmail_smtp', 'custom_smtp'].includes(provider)) {
      res.status(400).json({ error: 'Invalid email provider.' });
      return;
    }
    const encryption = String(body.encryption || 'TLS');
    if (!['TLS', 'SSL', 'NONE'].includes(encryption)) {
      res.status(400).json({ error: 'Invalid encryption mode.' });
      return;
    }
    saveEmailVaultConfig({
      provider: provider as 'resend' | 'smtp' | 'gmail_smtp' | 'custom_smtp',
      smtpHost: String(body.smtpHost || ''),
      smtpPort: String(body.smtpPort || '587'),
      smtpUsername: String(body.smtpUsername || ''),
      senderEmail: String(body.senderEmail || ''),
      senderName: String(body.senderName || 'NoteOrbit'),
      encryption: encryption as 'TLS' | 'SSL' | 'NONE',
      secret: typeof body.secret === 'string' ? body.secret : undefined,
    });
    res.json(getEmailVaultStatus());
  });

  app.post('/api/admin/email/send', requireAdmin, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const to = String(body.to || '');
    const subject = String(body.subject || 'NoteOrbit Message');
    const messageBody = String(body.body || '');
    const variables =
      body.variables && typeof body.variables === 'object'
        ? (body.variables as Record<string, string>)
        : {};

    const result = await sendTransactionalEmail({
      to,
      subject,
      body: messageBody,
      variables,
    });
    res.status(result.ok ? 200 : 502).json(result);
  });

  // ---- Admin Payment Gateway Encrypted Credentials & Webhook Queue ----
  app.get('/api/admin/gateways/status', requireAdmin, (_req, res) => {
    res.json({
      gateways: getAllGatewayVaultStatuses(),
      webhooksConfigured: getWebhookCapabilityMap(),
    });
  });

  app.post('/api/admin/gateways/:id/credentials', requireAdmin, (req, res) => {
    const gatewayId = String(req.params.id || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(gatewayId)) {
      res.status(400).json({ error: 'Invalid gateway identifier.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const providerType = String(body.providerType || 'custom');
    if (!['razorpay', 'cashfree', 'phonepe', 'payu', 'custom'].includes(providerType)) {
      res.status(400).json({ error: 'Invalid providerType.' });
      return;
    }
    const apiBaseUrl = String(body.apiBaseUrl || '').trim();
    if (apiBaseUrl) {
      try {
        validateSafeExternalHttpsUrl(apiBaseUrl);
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unsafe API URL.' });
        return;
      }
    }

    const saved = saveGatewayVaultConfig({
      gatewayId,
      providerType: providerType as 'razorpay' | 'cashfree' | 'phonepe' | 'payu' | 'custom',
      displayName: String(body.displayName || providerType),
      mode: body.mode === 'production' ? 'production' : 'sandbox',
      apiBaseUrl: apiBaseUrl || 'https://api.razorpay.com',
      apiEndpoint: String(body.apiEndpoint || '/v1/orders'),
      merchantId: typeof body.merchantId === 'string' ? body.merchantId : undefined,
      apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
      apiSecret: typeof body.apiSecret === 'string' ? body.apiSecret : undefined,
      webhookSecret: typeof body.webhookSecret === 'string' ? body.webhookSecret : undefined,
    });

    res.json({
      gatewayId: saved.gatewayId,
      hasApiKey: Boolean(saved.apiKey),
      hasApiSecret: Boolean(saved.apiSecret),
      hasWebhookSecret: Boolean(saved.webhookSecret),
      apiKeyHint: maskHint(saved.apiKey),
      mode: saved.mode,
      updatedAt: saved.updatedAt,
    });
  });

  app.post('/api/admin/gateways/:id/test', requireAdmin, async (req, res) => {
    const gatewayId = String(req.params.id || '').trim();
    const result = await testGatewayConnection(gatewayId);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.get('/api/admin/webhooks/events', requireAdmin, (_req, res) => {
    res.json({ events: listWebhookEvents() });
  });

  app.post('/api/admin/webhooks/events/:eventId/applied', requireAdmin, (req, res) => {
    const ok = markWebhookEventApplied(String(req.params.eventId || ''));
    if (!ok) {
      res.status(404).json({ error: 'Webhook event not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ---- Server-Side Live Payment Order Creation (Authenticated Buyers) ----
  app.post('/api/payments/create-order', requireAuth, async (req: AuthRequest, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const gatewayId = String(body.gatewayId || '').trim();
    const orderRef = String(body.orderRef || '').trim();
    const amountInr = Number(body.amountInr);
    if (!gatewayId || !orderRef || !Number.isFinite(amountInr) || amountInr <= 0) {
      res.status(400).json({ error: 'Valid gatewayId, orderRef, and positive amountInr are required.' });
      return;
    }
    const result = await createLiveProviderOrder({
      gatewayId,
      orderRef,
      amountInr,
      customerEmail: req.user?.email || String(body.customerEmail || ''),
      customerName: String(body.customerName || req.user?.name || 'Reader'),
      customerPhone: typeof body.customerPhone === 'string' ? body.customerPhone : undefined,
    });
    res.status(result.ok ? 200 : 503).json(result);
  });

  // ---- Server-Side Coupon Validation (Reads live Firestore active coupons) ----
  app.post('/api/coupons/validate', async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const code = String(body.code || '').trim().toUpperCase();
    const orderAmountInr = Number(body.orderAmountInr);
    const customerEmail = String(body.customerEmail || '').trim().toLowerCase();

    if (!code || !Number.isFinite(orderAmountInr) || orderAmountInr < 0) {
      res.status(400).json({ valid: false, error: 'Enter a valid coupon code and order amount.' });
      return;
    }

    try {
      const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId: string;
        firestoreDatabaseId?: string;
      };
      const dbId = cfg.firestoreDatabaseId || '(default)';
      const queryUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${dbId}/documents:runQuery`;
      const resp = await fetch(queryUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'coupons' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'active' },
                op: 'EQUAL',
                value: { booleanValue: true },
              },
            },
            limit: 100,
          },
        }),
      });
      if (!resp.ok) {
        res.status(503).json({ valid: false, error: 'Unable to validate coupon right now.' });
        return;
      }
      const rows = (await resp.json()) as Array<{
        document?: {
          fields?: Record<
            string,
            { stringValue?: string; integerValue?: string; doubleValue?: number; booleanValue?: boolean; nullValue?: null }
          >;
        };
      }>;

      const readStr = (f?: { stringValue?: string }) => f?.stringValue ?? '';
      const readNum = (f?: { integerValue?: string; doubleValue?: number; nullValue?: null }): number | null => {
        if (!f || 'nullValue' in f) return null;
        if (typeof f.doubleValue === 'number') return f.doubleValue;
        if (typeof f.integerValue === 'string') return Number(f.integerValue);
        return null;
      };

      const matchDoc = rows
        .map((r) => r.document)
        .find((doc) => doc && readStr(doc.fields?.code).trim().toUpperCase() === code);
      if (!matchDoc || !matchDoc.fields) {
        res.status(404).json({ valid: false, error: `Coupon "${code}" was not found or is inactive.` });
        return;
      }
      const f = matchDoc.fields;
      if (f.active?.booleanValue !== true) {
        res.status(400).json({ valid: false, error: `Coupon "${code}" is currently disabled.` });
        return;
      }

      const today = new Date().toISOString().slice(0, 10);
      const startDate = readStr(f.startDate);
      const expiryDate = readStr(f.expiryDate);
      if (startDate && today < startDate) {
        res.status(400).json({ valid: false, error: `Coupon "${code}" starts on ${startDate}.` });
        return;
      }
      if (expiryDate && today > expiryDate) {
        res.status(400).json({ valid: false, error: `Coupon "${code}" expired on ${expiryDate}.` });
        return;
      }

      const minOrderInr = readNum(f.minOrderInr) ?? 0;
      if (orderAmountInr < minOrderInr) {
        res.status(400).json({
          valid: false,
          error: `Minimum order amount for "${code}" is ₹${minOrderInr.toLocaleString('en-IN')}.`,
        });
        return;
      }

      const usageLimitTotal = readNum(f.usageLimitTotal);
      const usedCount = readNum(f.usedCount) ?? 0;
      if (usageLimitTotal !== null && usedCount >= usageLimitTotal) {
        res.status(400).json({ valid: false, error: `Coupon "${code}" has reached its total usage limit.` });
        return;
      }

      const discountType = readStr(f.discountType) === 'fixed' ? 'fixed' : 'percent';
      const discountPercent = readNum(f.discountPercent) ?? 0;
      const discountValue = readNum(f.discountValue) ?? discountPercent;
      const maxDiscountInr = readNum(f.maxDiscountInr);

      let discountInr =
        discountType === 'fixed'
          ? Math.round(discountValue)
          : Math.round((orderAmountInr * discountValue) / 100);
      if (maxDiscountInr !== null && maxDiscountInr >= 0) {
        discountInr = Math.min(discountInr, Math.round(maxDiscountInr));
      }
      discountInr = Math.max(0, Math.min(discountInr, Math.round(orderAmountInr)));

      res.json({
        valid: true,
        couponId: readStr(f.id),
        code,
        discountType,
        discountValue,
        discountInr,
        customerEmail: customerEmail || undefined,
      });
    } catch {
      res.status(500).json({ valid: false, error: 'Failed to validate coupon.' });
    }
  });

  // ---- Admin Google Drive eBook Delivery Link CRUD (never public) ----
  app.get('/api/admin/ebooks/:ebookId/delivery-link', requireAdmin, (req, res) => {
    const ebookId = String(req.params.ebookId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(ebookId)) {
      res.status(400).json({ error: 'Invalid eBook ID.' });
      return;
    }
    try {
      res.json({ ebookId, googleDriveUrl: getEbookDriveUrl(ebookId) });
    } catch (err) {
      console.error(`Failed to read Google Drive URL for ${ebookId}:`, err);
      res.status(500).json({ error: 'Server storage error while reading Google Drive URL.' });
    }
  });

  app.put('/api/admin/ebooks/:ebookId/delivery-link', requireAdmin, (req, res) => {
    const ebookId = String(req.params.ebookId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(ebookId)) {
      res.status(400).json({ error: 'Invalid eBook ID.' });
      return;
    }
    const rawUrl = String((req.body || {}).googleDriveUrl || '');
    try {
      const safeUrl = saveEbookDriveUrl(ebookId, rawUrl);
      res.json({ ebookId, googleDriveUrl: safeUrl, saved: true });
    } catch (err) {
      if (err instanceof GoogleDriveValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      console.error(`Failed to persist Google Drive URL in server vault for ${ebookId}:`, err);
      res.status(500).json({
        error:
          err instanceof Error
            ? `Server storage error: ${err.message}`
            : 'Server storage error while saving Google Drive URL.',
      });
    }
  });

  app.delete('/api/admin/ebooks/:ebookId/delivery-link', requireAdmin, (req, res) => {
    const ebookId = String(req.params.ebookId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(ebookId)) {
      res.status(400).json({ error: 'Invalid eBook ID.' });
      return;
    }
    try {
      deleteEbookDriveUrl(ebookId);
      res.json({ ebookId, deleted: true });
    } catch (err) {
      console.error(`Failed to delete Google Drive URL in server vault for ${ebookId}:`, err);
      res.status(500).json({ error: 'Server storage error while deleting Google Drive URL.' });
    }
  });

  // ---- Entitlement-Gated Buyer Google Drive Access Endpoint ----
  app.get('/api/purchases/:ebookId/access', requireAuth, async (req: AuthRequest, res) => {
    const ebookId = String(req.params.ebookId || '').trim();
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(ebookId)) {
      res.status(400).json({ error: 'Invalid eBook ID.' });
      return;
    }
    const email = (req.user?.email || '').toLowerCase();
    const isVerifiedAdmin = req.user?.email_verified === true && email === ADMIN_EMAIL;

    if (!isVerifiedAdmin) {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
      const uid = req.user?.uid || '';
      const entitlement = await verifyEbookEntitlementById({ idToken, uid, ebookId });
      if (!entitlement.allowed) {
        res.status(403).json({
          error: entitlement.reason || 'Verified purchase required before accessing this eBook.',
        });
        return;
      }
    }

    const driveUrl = getEbookDriveUrl(ebookId);
    if (!driveUrl) {
      res.status(404).json({ error: 'Google Drive link is not yet attached for this edition.' });
      return;
    }
    res.json({ ebookId, googleDriveUrl: driveUrl });
  });

  // ---- Idempotent Purchase Confirmation HTML Email Endpoint (Verified Orders Only) ----
  app.post('/api/admin/orders/:orderId/send-confirmation', requireAdmin, async (req, res) => {
    const orderId = String(req.params.orderId || '').trim();
    const body = (req.body || {}) as Record<string, unknown>;
    const paymentStatus = String(body.paymentStatus || '');
    const forceResend = Boolean(body.forceResend);

    if (paymentStatus !== 'verified') {
      res.status(400).json({
        error: 'Purchase confirmation email can only be sent after payment is verified.',
      });
      return;
    }

    const alreadySentAt = getConfirmationEmailSentAt(orderId);
    if (alreadySentAt && !forceResend) {
      res.status(200).json({
        ok: true,
        skipped: true,
        reason: 'already_sent',
        sentAt: alreadySentAt,
      });
      return;
    }

    const rawItems = Array.isArray(body.items) ? body.items : [];
    const items = rawItems.map((raw) => {
      const it = raw as { ebookId?: string; title?: string; priceInr?: number; driveUrl?: string };
      let resolvedUrl: string | null = null;
      if (it.ebookId) {
        resolvedUrl = getEbookDriveUrl(String(it.ebookId));
      }
      if (!resolvedUrl && it.driveUrl) {
        try {
          resolvedUrl = validateGoogleDriveUrl(String(it.driveUrl));
        } catch {
          resolvedUrl = null;
        }
      }
      return {
        title: String(it.title || 'NoteOrbit eBook'),
        priceInr: Number(it.priceInr || 0),
        driveUrl: resolvedUrl,
      };
    });

    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const purchasesUrl = `${baseUrl}/?page=account&tab=purchases`;
    const emailContent = buildPurchaseSuccessEmailHtml({
      orderRef: String(body.orderRef || orderId),
      transactionId: String(body.transactionRef || 'VERIFIED'),
      transactionDate: String(body.createdAt || new Date().toISOString().replace('T', ' ').slice(0, 16)),
      amountInr: Number(body.totalInr || 0),
      paymentMethod: String(body.gatewayName || 'Online Payment'),
      paymentStatus: 'Verified / Paid',
      customerName: String(body.customerName || 'Reader'),
      customerEmail: String(body.customerEmail || ''),
      items,
      purchasesUrl,
      supportEmail: String(body.supportEmail || ADMIN_EMAIL),
    });

    const result = await sendTransactionalEmail({
      to: String(body.customerEmail || ''),
      subject: emailContent.subject,
      body: emailContent.text,
      html: emailContent.html,
    });

    const sentAt = new Date().toISOString().replace('T', ' ').slice(0, 16);
    if (result.ok) {
      markConfirmationEmailSent(orderId, sentAt);
    }

    res.status(result.ok ? 200 : 502).json({
      ...result,
      subject: emailContent.subject,
      sentAt,
    });
  });

  // ---- Admin Server-Side Gemini AI Tools ----
  app.post('/api/admin/ai/generate', requireAdmin, async (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const toolKey = String(body.toolKey || '');
    const prompt = String(body.prompt || '');
    try {
      const result = await generateAdminAiOutput({ toolKey, prompt });
      res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI generation failed.';
      const status = message.includes('GEMINI_API_KEY') ? 503 : message.includes('Unsupported') || message.includes('empty') ? 400 : 502;
      res.status(status).json({ error: message });
    }
  });

  // ---- Protected Admin PDF Upload & Inventory ----
  app.post(
    '/api/admin/pdfs',
    requireAdmin,
    (req, res, next) => {
      upload.single('file')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err.message || 'Invalid PDF upload.' });
          return;
        }
        next();
      });
    },
    (req: AuthRequest, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'No PDF file provided.' });
        return;
      }
      const sizeMb = Number((req.file.size / (1024 * 1024)).toFixed(2)) || 0.01;
      res.status(201).json({
        storageKey: req.file.filename,
        originalName: path.basename(req.file.originalname),
        sizeBytes: req.file.size,
        sizeMb,
      });
    }
  );

  app.get('/api/admin/pdfs', requireAdmin, (_req, res) => {
    try {
      const files = fs
        .readdirSync(PDF_BASE_DIR)
        .filter((f) => /^[a-zA-Z0-9_-]+\.pdf$/.test(f))
        .map((storageKey) => {
          const fullPath = resolveSafePdfPath(storageKey);
          const stat = fullPath ? fs.statSync(fullPath) : null;
          return {
            storageKey,
            sizeBytes: stat?.size ?? 0,
            uploadedAt: stat?.mtime.toISOString() ?? '',
          };
        });
      res.json({ files });
    } catch (error) {
      console.error('Failed to list PDFs:', error);
      res.status(500).json({ error: 'Unable to list uploaded PDFs.' });
    }
  });

  app.post('/api/admin/downloads/sign', requireAdmin, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const storageKey = String(body.storageKey || '');
    const orderRef = String(body.orderRef || '');
    const email = String(body.email || '');
    if (!resolveSafePdfPath(storageKey)) {
      res.status(400).json({ error: 'Invalid PDF storage key.' });
      return;
    }
    const token = createSignedDownloadToken({ storageKey, orderRef, email, ttlHours: 72 });
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.json({
      token,
      url: `${baseUrl.replace(/\/$/, '')}/api/downloads/signed?token=${encodeURIComponent(token)}`,
      expiresInHours: 72,
    });
  });

  // Signed Email Download Endpoint (HMAC verified, time-limited, path-confined)
  app.get('/api/downloads/signed', (req, res) => {
    const token = String(req.query.token || '');
    const verified = verifySignedDownloadToken(token);
    if (!verified) {
      res.status(403).json({ error: 'Download link is invalid or has expired.' });
      return;
    }
    const resolved = resolveSafePdfPath(verified.storageKey);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'PDF file not found in private storage.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${verified.storageKey}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  // Authenticated PDF Download Endpoint with Purchase-Entitlement Check
  app.get('/api/downloads/:storageKey', requireAuth, async (req: AuthRequest, res) => {
    const storageKey = String(req.params.storageKey || '');
    const resolved = resolveSafePdfPath(storageKey);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'PDF file not found in private storage.' });
      return;
    }

    const email = (req.user?.email || '').toLowerCase();
    const isVerifiedAdmin = req.user?.email_verified === true && email === ADMIN_EMAIL;

    if (!isVerifiedAdmin) {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
      const uid = req.user?.uid || '';
      const entitlement = await verifyPdfEntitlement({ idToken, uid, storageKey });
      if (!entitlement.allowed) {
        res.status(403).json({
          error: entitlement.reason || 'Purchase verification required to download this PDF.',
        });
        return;
      }
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${storageKey}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(resolved);
  });

  // Return JSON 404 for unknown API endpoints instead of SPA HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Mount Vite middlewares in dev, serve dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    const sendSpaIndex = (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.status(200).sendFile(indexHtmlPath);
    };

    app.use(
      express.static(distDir, {
        index: false,
        redirect: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/version.json')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (normalized.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      })
    );
    // Explicit Admin Panel SPA routes (/admin, /admin/, /admin/*)
    app.get(['/admin', '/admin/', '/admin/*'], sendSpaIndex);
    // All remaining storefront SPA routes
    app.get('*', sendSpaIndex);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NoteOrbit server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start NoteOrbit server:', error);
  process.exit(1);
});
