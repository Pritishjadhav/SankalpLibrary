import nodemailer from 'nodemailer';
import { escapeHtml } from '../utils/sanitize';

export interface EnquiryEmailPayload {
  enquiryId?: string;
  fullName: string;
  email: string;
  mobile: string;
  service: string;
  otherService?: string;
  message?: string;
  submittedDateIst?: string;
  submittedTimeIst?: string;
}

function getSmtpConfig() {
  const user = process.env.SMTP_USER?.trim();
  const host =
    process.env.SMTP_HOST?.trim() ||
    (user?.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '');
  const port = Number(process.env.SMTP_PORT || 465);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE !== 'false'
      : port === 465;
  const pass = (process.env.SMTP_PASSWORD || process.env.SMTP_PASS)?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;
  const to =
    process.env.ENQUIRY_RECIPIENT_EMAIL?.trim() ||
    process.env.ENQUIRY_TO_EMAIL?.trim() ||
    'sankalpabhyasika25@gmail.com';

  if (!host || !user || !pass || !from) {
    throw new Error(
      'Email service is not configured. Please set SMTP_HOST, SMTP_USER, SMTP_PASSWORD (or SMTP_PASS), and SMTP_FROM in environment variables.',
    );
  }

  return { host, port, secure, user, pass, from, to };
}

function getEmailSenderAndRecipient() {
  const from =
    process.env.SMTP_FROM?.trim() ||
    process.env.RESEND_FROM_EMAIL?.trim() ||
    process.env.EMAIL_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    'Sankalp Abhyasika <onboarding@resend.dev>';
  const to =
    process.env.ENQUIRY_RECIPIENT_EMAIL?.trim() ||
    process.env.ENQUIRY_TO_EMAIL?.trim() ||
    'sankalpabhyasika25@gmail.com';
  return { from, to };
}

async function deliverEmail(params: {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}): Promise<void> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const { from } = getEmailSenderAndRecipient();

  // Workers-compatible HTTPS email delivery (Resend API)
  if (resendApiKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        ...(params.replyTo ? { reply_to: params.replyTo } : {}),
        subject: params.subject,
        text: params.text,
        html: params.html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Resend API error (${res.status}): ${errText}`);
    }
    return;
  }

  // Fallback to Nodemailer SMTP (Node.js / Railway / local dev)
  const config = getSmtpConfig();
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });

  const info = await transporter.sendMail({
    from: config.from,
    to: params.to,
    ...(params.replyTo ? { replyTo: params.replyTo } : {}),
    subject: params.subject,
    text: params.text,
    html: params.html,
  });

  if (
    (Array.isArray(info.rejected) && info.rejected.length > 0) ||
    (Array.isArray(info.accepted) && info.accepted.length === 0)
  ) {
    throw new Error('SMTP server did not accept the recipient.');
  }
}

export async function sendEnquiryEmail(
  payload: EnquiryEmailPayload,
): Promise<void> {
  const { to } = getEmailSenderAndRecipient();

  const safeEnquiryId = payload.enquiryId ? escapeHtml(payload.enquiryId) : '';
  const safeName = escapeHtml(payload.fullName);
  const safeEmail = escapeHtml(payload.email);
  const safeMobile = escapeHtml(payload.mobile);
  const safeService = escapeHtml(payload.service);
  const safeOther = payload.otherService
    ? escapeHtml(payload.otherService)
    : '';
  const safeMessage = payload.message ? escapeHtml(payload.message) : '';
  const now = new Date();
  const submittedDateIst =
    payload.submittedDateIst ||
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(now);
  const submittedTimeIst =
    payload.submittedTimeIst ||
    `${new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).format(now)} IST`;
  const safeSubmittedDateIst = escapeHtml(submittedDateIst);
  const safeSubmittedTimeIst = escapeHtml(submittedTimeIst);

  const textLines = [
    'Sankalp Abhyasika — New Student Enquiry',
    'A new enquiry has been submitted through the Sankalp Abhyasika website.',
    '----------------------------------------',
    ...(payload.enquiryId ? [`Enquiry ID: ${payload.enquiryId}`] : []),
    `Submission Date: ${submittedDateIst}`,
    `Submission Time (IST): ${submittedTimeIst}`,
    `Full Name: ${payload.fullName}`,
    `Email Address: ${payload.email}`,
    `Mobile Number: ${payload.mobile}`,
    `Selected Service / Study Hall: ${payload.service}`,
    ...(payload.otherService
      ? [`Other Requirement: ${payload.otherService}`]
      : []),
    `Description / Message: ${payload.message || 'No additional message provided.'}`,
    '',
    'This enquiry was submitted through the official Sankalp Abhyasika website.',
  ];

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #29384C; background-color: #F4F8FF; padding: 20px;">
      <div style="background-color: #FFFFFF; padding: 24px; border: 1px solid #E3EAF2; border-radius: 14px; max-width: 600px; margin: 0 auto;">
        <h2 style="margin: 0 0 6px; font-size: 20px; color: #477BC4;">Sankalp Abhyasika — New Student Enquiry</h2>
        <p style="margin: 0 0 20px; font-size: 14px; color: #64748B;">A new enquiry has been submitted through the Sankalp Abhyasika website.</p>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          ${
            safeEnquiryId
              ? `<tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; width: 185px; color: #29384C;">Enquiry ID</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; color: #477BC4;">${safeEnquiryId}</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; width: 185px; color: #29384C;">Submission Date</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2;">${safeSubmittedDateIst}</td>
          </tr>
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; width: 185px; color: #29384C;">Submission Time (IST)</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2;">${safeSubmittedTimeIst}</td>
          </tr>
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; color: #29384C;">Full Name</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2;">${safeName}</td>
          </tr>
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; color: #29384C;">Email Address</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2;"><a href="mailto:${safeEmail}" style="color: #477BC4; text-decoration: none;">${safeEmail}</a></td>
          </tr>
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; color: #29384C;">Mobile Number</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2;">${safeMobile}</td>
          </tr>
          <tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; color: #29384C;">Selected Service / Hall</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2;">${safeService}</td>
          </tr>
          ${
            safeOther
              ? `<tr>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; color: #29384C;">Specified Requirement</td>
            <td style="padding: 10px 12px; border-bottom: 1px solid #E3EAF2;">${safeOther}</td>
          </tr>`
              : ''
          }
          <tr>
            <td style="padding: 10px 12px; font-weight: 600; vertical-align: top; color: #29384C;">Description / Message</td>
            <td style="padding: 10px 12px; white-space: pre-wrap;">${safeMessage || 'No additional message provided.'}</td>
          </tr>
        </table>
        <p style="margin: 20px 0 0; padding-top: 14px; border-top: 1px solid #E3EAF2; font-size: 12px; color: #64748B;">
          This enquiry was submitted through the official Sankalp Abhyasika website.
        </p>
      </div>
    </div>
  `;

  await deliverEmail({
    to,
    replyTo: payload.email,
    subject: 'New Student Enquiry | Sankalp Abhyasika',
    text: textLines.join('\n'),
    html,
  });
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  fullName: string;
  resetUrl: string;
}): Promise<void> {
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(params.resetUrl);

  await deliverEmail({
    to: params.toEmail,
    subject: 'Password Reset Request | Sankalp Abhyasika',
    text: [
      `Hello ${params.fullName},`,
      '',
      'We received a request to reset your Sankalp Library account password.',
      `Use the link below to set a new password (valid for 30 minutes):`,
      params.resetUrl,
      '',
      'If you did not request this, you can safely ignore this email.',
    ].join('\n'),
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #29384C; background-color: #FFFFFF; padding: 24px; border: 1px solid #E3EAF2; border-radius: 12px; max-width: 560px;">
        <h2 style="margin: 0 0 10px; font-size: 20px; color: #477BC4;">Reset Your Password</h2>
        <p style="margin: 0 0 16px; font-size: 14px; color: #64748B;">Hello ${safeName},</p>
        <p style="margin: 0 0 20px; font-size: 14px; color: #29384C; line-height: 1.6;">
          We received a request to reset your Sankalp Library account password. Click the button below to choose a new password. This link expires in 30 minutes.
        </p>
        <a href="${safeUrl}" style="display: inline-block; background-color: #477BC4; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 10px;">
          Reset Password
        </a>
        <p style="margin: 20px 0 0; font-size: 12px; color: #64748B;">
          If you did not request a password reset, please ignore this email.
        </p>
      </div>
    `,
  });
}
