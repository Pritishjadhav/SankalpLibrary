import nodemailer from 'nodemailer';
import { escapeHtml } from '../utils/sanitize';

export interface EnquiryEmailPayload {
  fullName: string;
  email: string;
  mobile: string;
  service: string;
  otherService?: string;
  message?: string;
}

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE !== 'false';
  const user = process.env.SMTP_USER?.trim();
  const pass = (process.env.SMTP_PASSWORD || process.env.SMTP_PASS)?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;
  const to =
    process.env.ENQUIRY_TO_EMAIL?.trim() || 'visionacademy510@gmail.com';

  if (!host || !user || !pass || !from) {
    throw new Error(
      'Email service is not configured. Please set SMTP_HOST, SMTP_USER, SMTP_PASSWORD (or SMTP_PASS), and SMTP_FROM in environment variables.',
    );
  }

  return { host, port, secure, user, pass, from, to };
}

export async function sendEnquiryEmail(
  payload: EnquiryEmailPayload,
): Promise<void> {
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

  const safeName = escapeHtml(payload.fullName);
  const safeEmail = escapeHtml(payload.email);
  const safeMobile = escapeHtml(payload.mobile);
  const safeService = escapeHtml(payload.service);
  const safeOther = payload.otherService
    ? escapeHtml(payload.otherService)
    : '';
  const safeMessage = payload.message ? escapeHtml(payload.message) : '';

  const textLines = [
    'New Library Enquiry | Sankalp Library',
    '----------------------------------------',
    `Full Name: ${payload.fullName}`,
    `Email Address: ${payload.email}`,
    `Mobile Number: ${payload.mobile}`,
    `Selected Service: ${payload.service}`,
    ...(payload.otherService
      ? [`Other Requirement: ${payload.otherService}`]
      : []),
    `Message: ${payload.message || 'N/A'}`,
    '',
    'Submitted via Sankalp Library Website (Rajgurunagar).',
  ];

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #29384C; background-color: #FFFFFF; padding: 24px; border: 1px solid #E3EAF2; border-radius: 12px; max-width: 600px;">
      <h2 style="margin: 0 0 8px; font-size: 20px; color: #477BC4;">New Library Enquiry | Sankalp Library</h2>
      <p style="margin: 0 0 20px; font-size: 14px; color: #64748B;">A new admission / library enquiry has been submitted from the website.</p>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        <tr>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600; width: 160px;">Full Name</td>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2;">${safeName}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600;">Email Address</td>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2;">${safeEmail}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600;">Mobile Number</td>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2;">${safeMobile}</td>
        </tr>
        <tr>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600;">Selected Service</td>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2;">${safeService}</td>
        </tr>
        ${
          safeOther
            ? `<tr>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2; font-weight: 600;">Specified Requirement</td>
          <td style="padding: 8px 12px; border-bottom: 1px solid #E3EAF2;">${safeOther}</td>
        </tr>`
            : ''
        }
        <tr>
          <td style="padding: 8px 12px; font-weight: 600; vertical-align: top;">Message</td>
          <td style="padding: 8px 12px; white-space: pre-wrap;">${safeMessage || 'No additional message provided.'}</td>
        </tr>
      </table>
    </div>
  `;

  await transporter.sendMail({
    from: config.from,
    to: config.to,
    replyTo: payload.email,
    subject: 'New Library Enquiry | Sankalp Library',
    text: textLines.join('\n'),
    html,
  });
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  fullName: string;
  resetUrl: string;
}): Promise<void> {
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

  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(params.resetUrl);

  await transporter.sendMail({
    from: config.from,
    to: params.toEmail,
    subject: 'Password Reset Request | Sankalp Library',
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
