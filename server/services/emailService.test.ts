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
});
