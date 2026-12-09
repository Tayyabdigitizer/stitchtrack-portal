import { getSupabaseAdmin } from '@/lib/supabase-server';

interface EmailConfig {
  apiKey: string;
  adminEmail: string;
  senderEmail: string;
  appUrl: string;
}

export function getEmailConfig(): EmailConfig | null {
  const apiKey = process.env.RESEND_API_KEY;
  const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL;
  const senderEmail = process.env.SENDER_EMAIL;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!apiKey || !adminEmail || !senderEmail) return null;
  return {
    apiKey,
    adminEmail,
    senderEmail,
    appUrl: appUrl || 'http://localhost:3000',
  };
}

function trackingUrl(config: EmailConfig, orderNumber: string): string {
  return `${config.appUrl.replace(/\/$/, '')}/track?order=${encodeURIComponent(orderNumber)}`;
}

async function sendEmail(
  config: EmailConfig,
  to: string,
  subject: string,
  html: string
): Promise<void> {
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.senderEmail,
        to: [to],
        subject,
        html,
      }),
    });
    if (!response.ok) {
      const body = await response.text();
      console.error(`Email send failed (${response.status}): ${body}`);
    }
  } catch (err) {
    console.error('Email send error:', err);
  }
}

function wrapLayout(title: string, bodyHtml: string, config: EmailConfig, orderNumber?: string) {
  const trackLink = orderNumber
    ? `<a href="${trackingUrl(config, orderNumber)}" style="display:inline-block;background:#0F3D2E;color:#ffffff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;">Track Your Order</a>`
    : '';
  return `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background-color:#F8FAFC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="max-width:560px;margin:0 auto;padding:32px 16px;">
    <div style="background:#0F3D2E;padding:20px 24px;border-radius:12px 12px 0 0;">
      <span style="color:#ffffff;font-size:18px;font-weight:700;">StitchTrack</span>
      <span style="color:#9AC8B3;font-size:12px;font-weight:500;display:block;margin-top:2px;letter-spacing:1px;">EMBROIDERY &amp; VECTOR STUDIO</span>
    </div>
    <div style="background:#ffffff;padding:28px 24px;border-radius:0 0 12px 12px;border:1px solid #E5E7EB;border-top:none;">
      <h2 style="color:#0F3D2E;font-size:20px;margin:0 0 16px;">${title}</h2>
      <div style="color:#374151;font-size:14px;line-height:1.6;">${bodyHtml}</div>
      ${trackLink ? `<div style="margin-top:24px;">${trackLink}</div>` : ''}
    </div>
    <p style="color:#9CA3AF;font-size:12px;text-align:center;margin-top:16px;">
      StitchTrack — Embroidery Digitizing &amp; Vector Tracing
    </p>
  </div>
</body>
</html>`;
}

function formatUsd(amount: number): string {
  return `$${amount.toFixed(2)}`;
}

function orderRow(label: string, value: string): string {
  return `<tr><td style="padding:6px 0;color:#6B7280;font-size:13px;">${label}</td><td style="padding:6px 0;text-align:right;color:#0F3D2E;font-size:13px;font-weight:600;">${value}</td></tr>`;
}

function detailsTable(rows: string[]): string {
  return `<table style="width:100%;border-collapse:collapse;margin:12px 0;">${rows.join('')}</table>`;
}

export interface NewOrderEmailInput {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  serviceType: 'embroidery' | 'vector';
}

export async function sendNewOrderEmails(input: NewOrderEmailInput): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;
  const serviceLabel = input.serviceType === 'embroidery' ? 'Embroidery Digitizing' : 'Vector Tracing & Artwork';

  await Promise.all([
    sendEmail(
      config,
      input.customerEmail,
      `Order ${input.orderNumber} received — StitchTrack`,
      wrapLayout(
        'Thank you for your order!',
        `<p>Hi ${input.customerName},</p><p>We've received your <strong>${serviceLabel}</strong> order and our team is reviewing it. You'll receive a quote by email shortly.</p>${detailsTable([orderRow('Order ID', input.orderNumber), orderRow('Service', serviceLabel)])}<p>Keep your Order ID safe — you'll need it together with your email address to track your order.</p>`,
        config,
        input.orderNumber
      )
    ),
    sendEmail(
      config,
      config.adminEmail,
      `New order: ${input.orderNumber} (${serviceLabel})`,
      wrapLayout(
        'New Order Submitted',
        `<p>A new order has been submitted and is waiting in the queue.</p>${detailsTable([orderRow('Order ID', input.orderNumber), orderRow('Service', serviceLabel), orderRow('Customer', `${input.customerName} (${input.customerEmail})`)])}`,
        config
      )
    ),
  ]);
}

export async function sendQuotationEmail(input: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  quotedPrice: number;
}): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;

  await sendEmail(
    config,
    input.customerEmail,
    `Your quote for ${input.orderNumber} — StitchTrack`,
    wrapLayout(
      'Your quote is ready',
      `<p>Hi ${input.customerName},</p><p>Our team has reviewed your order and prepared a quotation.</p>${detailsTable([orderRow('Order ID', input.orderNumber), orderRow('Quoted Price', formatUsd(input.quotedPrice))])}<p>To proceed, complete payment via the Payoneer payment link we send separately by email. After paying, upload your payment screenshot on the tracking page so we can confirm and start work.</p>`,
      config,
      input.orderNumber
    )
  );
}

export async function sendPaymentProofAlert(input: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  proofFileName: string;
}): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;

  await sendEmail(
    config,
    config.adminEmail,
    `Payment proof uploaded: ${input.orderNumber}`,
    wrapLayout(
      'Payment Proof Uploaded',
      `<p>A customer has uploaded a Payoneer payment screenshot and it is waiting for verification.</p>${detailsTable([orderRow('Order ID', input.orderNumber), orderRow('Customer', `${input.customerName} (${input.customerEmail})`), orderRow('File', input.proofFileName)])}<p>Verify it in the admin console, then mark the payment as received.</p>`,
      config
    )
  );
}

export async function sendPaymentReceivedEmail(input: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  amount: number;
}): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;

  await sendEmail(
    config,
    input.customerEmail,
    `Payment confirmed for ${input.orderNumber} — StitchTrack`,
    wrapLayout(
      'Payment received',
      `<p>Hi ${input.customerName},</p><p>We've confirmed your payment. Thank you!</p>${detailsTable([orderRow('Order ID', input.orderNumber), orderRow('Amount', formatUsd(input.amount))])}<p>Our team is getting your order ready. You can follow its progress on the tracking page at any time.</p>`,
      config,
      input.orderNumber
    )
  );
}

export async function sendOrderInProcessEmail(input: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
}): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;

  await sendEmail(
    config,
    input.customerEmail,
    `Work has started on ${input.orderNumber} — StitchTrack`,
    wrapLayout(
      'Your order is in process',
      `<p>Hi ${input.customerName},</p><p>Good news — our team has started working on your order <strong>${input.orderNumber}</strong>. We'll notify you as soon as the files are delivered.</p>`,
      config,
      input.orderNumber
    )
  );
}

export async function sendOrderDeliveredEmail(input: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
}): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;

  await sendEmail(
    config,
    input.customerEmail,
    `Your files are ready: ${input.orderNumber} — StitchTrack`,
    wrapLayout(
      'Your order has been delivered',
      `<p>Hi ${input.customerName},</p><p>Your completed files are ready! Sign in to the tracking page to preview, download your files, and review the delivery.</p>${detailsTable([orderRow('Order ID', input.orderNumber)])}<p><strong>You have 24 hours to request a free revision.</strong> After that, the order automatically completes — or approve it earlier if you're happy.</p>`,
      config,
      input.orderNumber
    )
  );
}

export async function sendRevisionAlert(input: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  roundNumber: number;
  reason: string;
}): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;

  await sendEmail(
    config,
    config.adminEmail,
    `Revision requested: ${input.orderNumber}`,
    wrapLayout(
      'Revision Requested',
      `<p>A customer has requested a revision on a delivered order.</p>${detailsTable([orderRow('Order ID', input.orderNumber), orderRow('Revision Round', String(input.roundNumber)), orderRow('Customer', `${input.customerName} (${input.customerEmail})`)])}<p><strong>Reason:</strong></p><p style="background:#F8FAFC;border-left:3px solid #0F3D2E;padding:10px 14px;margin:8px 0;">${input.reason.replace(/</g, '&lt;')}</p>`,
      config
    )
  );
}

export async function sendOrderCompletedEmails(input: {
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  amount: number | null;
}): Promise<void> {
  const config = getEmailConfig();
  if (!config) return;

  const priceRow = input.amount != null ? orderRow('Final Price', formatUsd(input.amount)) : '';
  const body = `<p>Hi ${input.customerName},</p><p>Your order <strong>${input.orderNumber}</strong> is now complete. Thank you for working with us — we look forward to your next project!</p>${detailsTable([orderRow('Order ID', input.orderNumber), priceRow])}`;

  await Promise.all([
    sendEmail(
      config,
      input.customerEmail,
      `Order ${input.orderNumber} completed — StitchTrack`,
      wrapLayout('Order complete', body, config, input.orderNumber)
    ),
    sendEmail(
      config,
      config.adminEmail,
      `Order completed: ${input.orderNumber}`,
      wrapLayout(
        'Order Completed',
        `<p>An order has been completed and moved to the archive.</p>${detailsTable([orderRow('Order ID', input.orderNumber), orderRow('Customer', `${input.customerName} (${input.customerEmail})`)])}`,
        config
      )
    ),
  ]);
}
