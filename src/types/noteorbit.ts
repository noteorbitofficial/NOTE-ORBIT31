export type EbookStatus = 'published' | 'draft';

export type OrderPaymentStatus =
  | 'pending_verification'
  | 'verified'
  | 'failed'
  | 'refunded';

export type OrderDeliveryStatus =
  | 'awaiting_payment'
  | 'queued'
  | 'delivered'
  | 'revoked';

export type GatewayProviderType =
  | 'cashfree'
  | 'razorpay'
  | 'phonepe'
  | 'payu'
  | 'custom';

export type AuthMethodType =
  | 'bearer_token'
  | 'api_key_header'
  | 'basic_auth'
  | 'hmac_signature'
  | 'custom_headers';

export type EmailProviderType = 'resend' | 'smtp' | 'gmail_smtp' | 'custom_smtp';

export interface Category {
  id: string;
  name: string;
  shortName: string;
  slug: string;
  description: string;
  thumbnail: string;
  displayOrder: number;
  coverVariant: 'linen' | 'obsidian' | 'bauhaus' | 'midnight' | 'terracotta' | 'emerald' | 'indigo' | 'ochre';
  status?: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
}

export interface BookChapter {
  number: string;
  title: string;
  pages: string;
}

export interface BookReview {
  id: string;
  author: string;
  role: string;
  rating: number;
  date: string;
  comment: string;
}

export interface Ebook {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  slug: string;
  categoryId: string;
  priceInr: number;
  discountPriceInr: number | null;
  coverImage?: string;
  coverVariant: 'linen' | 'obsidian' | 'bauhaus' | 'midnight' | 'terracotta' | 'emerald' | 'indigo' | 'ochre';
  coverLabel?: string;
  pdfFileName: string;
  pdfStorageKey?: string;
  pdfSizeMb: number;
  hasDeliveryLink?: boolean;
  pageCount: number;
  editionYear: number;
  format: string;
  language: string;
  description: string;
  tableOfContents: BookChapter[];
  previewExcerpt: string[];
  reviews: BookReview[];
  rating: number;
  reviewCount: number;
  salesCount: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isRecommended: boolean;
  status: EbookStatus;
  createdAt: string;
}

export interface CartItem {
  ebookId: string;
  quantity: number;
}

export interface CustomerUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  status: 'active' | 'suspended';
  joinedAt: string;
  purchasedEbookIds: string[];
  totalSpentInr: number;
  ordersCount: number;
}

export interface DownloadRecord {
  id: string;
  userId: string;
  ebookId: string;
  ebookTitle: string;
  orderId: string;
  downloadedAt: string;
  format: string;
  deviceLabel: string;
}

export interface OrderItem {
  ebookId: string;
  title: string;
  author: string;
  priceInr: number;
  quantity: number;
}

export interface Order {
  id: string;
  orderRef: string;
  userId?: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  billingAddress: string;
  billingCity: string;
  billingState: string;
  billingPincode: string;
  items: OrderItem[];
  subtotalInr: number;
  discountInr: number;
  totalInr: number;
  currency: 'INR';
  couponCode?: string;
  gatewayId: string;
  gatewayName: string;
  paymentMethodType: 'gateway' | 'upi_qr';
  transactionRef: string;
  paymentStatus: OrderPaymentStatus;
  deliveryStatus: OrderDeliveryStatus;
  refundStatus: 'none' | 'requested' | 'refunded';
  emailDeliveryStatus?: 'not_sent' | 'sent' | 'failed' | 'pending';
  confirmationEmailSent?: boolean;
  confirmationEmailSentAt?: string;
  notes?: string;
  createdAt: string;
  verifiedAt?: string;
}

export interface KeyValuePair {
  key: string;
  value: string;
}

export interface PaymentGateway {
  id: string;
  name: string;
  displayName: string;
  providerType: GatewayProviderType;
  description: string;
  enabled: boolean;
  isConfigured: boolean;
  isDefault: boolean;
  displayOrder: number;
  mode: 'sandbox' | 'production';
  apiBaseUrl: string;
  apiEndpoint: string;
  requestMethod: 'POST' | 'PUT' | 'GET';
  authMethod: AuthMethodType;
  merchantId: string;
  apiKeyHint: string;
  hasSecretStored: boolean;
  webhookUrl: string;
  callbackUrl: string;
  headers: KeyValuePair[];
  parameters: KeyValuePair[];
  responseOrderIdPath: string;
  responsePaymentUrlPath: string;
  successStatusMapping: string;
  failureStatusMapping: string;
  supportedCurrencies: string[];
  paymentMethods: string[];
  logoBadge: string;
  transactionCount: number;
  successfulCount: number;
  failedCount: number;
  lastTransactionAt: string;
}

export interface PaymentTransaction {
  id: string;
  userId?: string;
  orderId: string;
  orderRef: string;
  gatewayId: string;
  gatewayName: string;
  amountInr: number;
  currency: 'INR';
  status: OrderPaymentStatus;
  providerRef: string;
  signatureVerified: boolean;
  webhookReceived: boolean;
  createdAt: string;
}

export interface QrPaymentSettings {
  enabled: boolean;
  merchantUpiId: string;
  merchantDisplayName: string;
  customQrImageUrl: string;
  instructions: string;
  displayOrder: number;
  requireUtrInput: boolean;
}

export interface EmailSettings {
  provider: EmailProviderType;
  smtpHost: string;
  smtpPort: string;
  smtpUsername: string;
  hasPasswordStored: boolean;
  hasApiKeyStored: boolean;
  senderEmail: string;
  senderName: string;
  encryption: 'TLS' | 'SSL' | 'NONE';
  automaticEmailsEnabled: boolean;
  attachPdfUnderMb: number;
  lastActivityAt: string;
}

export interface EmailTemplate {
  id: string;
  key:
    | 'welcome'
    | 'verification'
    | 'password_reset'
    | 'order_confirmation'
    | 'payment_successful'
    | 'ebook_delivery'
    | 'refund_confirmation'
    | 'admin_new_order';
  name: string;
  subject: string;
  body: string;
  enabled: boolean;
  updatedAt: string;
}

export type EmailLogType =
  | 'purchase_confirmation'
  | 'account'
  | 'password_reset'
  | 'delivery'
  | 'refund'
  | 'test'
  | 'other';

export interface EmailLog {
  id: string;
  recipient: string;
  templateName: string;
  subject: string;
  emailType?: EmailLogType;
  orderId?: string;
  orderRef?: string;
  status: 'accepted' | 'delivered' | 'pending' | 'failed' | 'demo_simulated';
  provider: string;
  providerMessageId?: string;
  failureReason?: string;
  sentAt: string;
}

export interface HeroSlide {
  id: string;
  kicker: string;
  headline: string;
  subtitle: string;
  primaryCtaLabel: string;
  secondaryCtaLabel: string;
  image: string;
  imageAlt: string;
}

export interface WebsiteSettings {
  brandName: string;
  logoUrl?: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  officeAddress: string;
  currencySymbol: string;
  seoTitle: string;
  seoDescription: string;
  heroSlides: HeroSlide[];
  featuredEbookIds: string[];
  aboutHeadline: string;
  aboutStory: string;
  termsPolicy: string;
  privacyPolicy: string;
  refundPolicy: string;
  deliveryPolicy: string;
}

export interface Coupon {
  id: string;
  code: string;
  description?: string;
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
  discountPercent: number;
  minOrderInr: number;
  maxDiscountInr?: number | null;
  startDate?: string;
  expiryDate?: string;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer?: number | null;
  usedCount?: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CouponUsage {
  id: string;
  couponId: string;
  couponCode: string;
  orderId: string;
  orderRef: string;
  userId?: string;
  customerEmail: string;
  discountInr: number;
  usedAt: string;
}

export interface PopupBanner {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  ctaLabel: string;
  ctaUrl: string;
  enabled: boolean;
  startDate?: string;
  expiryDate?: string;
  frequency: 'always' | 'once_per_session' | 'once_per_day' | 'once_ever';
  targetPages: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface AiGenerationRecord {
  id: string;
  toolKey:
    | 'content'
    | 'cover'
    | 'description'
    | 'seo'
    | 'category'
    | 'chatbot'
    | 'recommendations';
  prompt: string;
  output: string;
  createdAt: string;
}

export interface Testimonial {
  id: string;
  name: string;
  role: string;
  organization: string;
  quote: string;
  ebookTitle: string;
}

export type CustomerPage =
  | 'home'
  | 'shop'
  | 'categories'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'confirmation'
  | 'account'
  | 'about'
  | 'policies';

export type AdminSection =
  | 'dashboard'
  | 'categories'
  | 'ebooks'
  | 'orders'
  | 'customers'
  | 'coupons'
  | 'popups'
  | 'gateways'
  | 'qr_payments'
  | 'email'
  | 'email_history'
  | 'website'
  | 'ai_tools';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}
