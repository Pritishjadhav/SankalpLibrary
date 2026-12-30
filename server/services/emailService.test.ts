import { beforeEach, describe, expect, it, vi } from 'vitest';

const sendMailMock = vi.fn().mockResolvedValue({ messageId: 'test-msg-id' });
const createTransportMock = vi.fn(() => ({ sendMail: sendMailMock }));

vi.mock('nodemailer', () => ({
  default: {
    createTransport: createTransportMock,
  },
}));

describe('sendEnquiryEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '465';
    process.env.SMTP_USER = 'noreply@sankalplibrary.in';
    process.env.SMTP_PASSWORD = 'test-password';
    process.env.SMTP_FROM = 'Sankalp Library <noreply@sankalplibrary.in>';
    delete process.env.ENQUIRY_RECIPIENT_EMAIL;
    delete process.env.ENQUIRY_TO_EMAIL;
  });

  it('delivers enquiry to sankalpabhyasika25@gmail.com with Reply-To and IST details', async () => {
    const { sendEnquiryEmail } = await import('./emailService');

    await sendEnquiryEmail({
      enquiryId: 'ENQ-TEST123',
      fullName: 'Aarav Kulkarni',
      email: 'aarav@example.com',
      mobile: '+91 9876543210',
      service: 'Hall 1 – Combined Study Hall',
      message: 'Looking for morning slot.',
      submittedDateIst: '30 Dec 2026',
      submittedTimeIst: '11:20:00 AM IST',
    });

    expect(createTransportMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mailArgs = sendMailMock.mock.calls[0][0];

    expect(mailArgs.to).toBe('sankalpabhyasika25@gmail.com');
    expect(mailArgs.replyTo).toBe('aarav@example.com');
    expect(mailArgs.subject).toBe('New Student Enquiry | Sankalp Abhyasika');
    expect(mailArgs.html).toContain('Sankalp Abhyasika — New Student Enquiry');
    expect(mailArgs.html).toContain('ENQ-TEST123');
    expect(mailArgs.html).toContain('30 Dec 2026');
    expect(mailArgs.html).toContain('11:20:00 AM IST');
    expect(mailArgs.html).toContain(
      'This enquiry was submitted through the official Sankalp Abhyasika website.',
    );
  });

  it('uses Resend API when RESEND_API_KEY is configured for enquiry and password reset emails', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => '{"id":"re_test_123"}',
    });
    vi.stubGlobal('fetch', fetchMock);
    process.env.RESEND_API_KEY = 're_test_dummy_key';
    process.env.SMTP_FROM = 'Sankalp Abhyasika <onboarding@resend.dev>';

    try {
      const { sendEnquiryEmail, sendPasswordResetEmail } = await import(
        './emailService'
      );

      await sendEnquiryEmail({
        enquiryId: 'ENQ-RESEND1',
        fullName: 'Riya Sharma',
        email: 'riya@example.com',
        mobile: '+91 9876543210',
        service: 'Hall 3 – Girls Study Hall',
      });

      await sendPasswordResetEmail({
        toEmail: 'riya@example.com',
        fullName: 'Riya Sharma',
        resetUrl: 'https://sankalpabhyasika.in/reset-password?token=abc',
      });

      expect(createTransportMock).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledTimes(2);

      const [firstUrl, firstInit] = fetchMock.mock.calls[0];
      expect(firstUrl).toBe('https://api.resend.com/emails');
      const firstBody = JSON.parse(firstInit.body as string);
      expect(firstBody.from).toBe('Sankalp Abhyasika <onboarding@resend.dev>');
      expect(firstBody.to).toEqual(['sankalpabhyasika25@gmail.com']);
      expect(firstBody.reply_to).toBe('riya@example.com');

      const [, secondInit] = fetchMock.mock.calls[1];
      const secondBody = JSON.parse(secondInit.body as string);
      expect(secondBody.to).toEqual(['riya@example.com']);
      expect(secondBody.subject).toBe(
        'Password Reset Request | Sankalp Abhyasika',
      );
    } finally {
      delete process.env.RESEND_API_KEY;
      vi.unstubAllGlobals();
    }
  });
});
