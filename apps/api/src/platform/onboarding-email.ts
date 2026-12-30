import nodemailer from 'nodemailer';
import { Logger } from '@nestjs/common';

type OnboardingEmail = { to: string; subject: string; text: string };
const logger = new Logger('OnboardingEmail');

export async function sendOnboardingEmail(email: OnboardingEmail): Promise<boolean> {
  const provider = process.env.ONBOARDING_EMAIL_PROVIDER?.trim().toLowerCase() || 'resend';
  try {
    switch (provider) {
      case 'gmail': {
        const user = process.env.GMAIL_SMTP_USER?.trim();
        const pass = process.env.GMAIL_SMTP_APP_PASSWORD?.replace(/\s+/g, '');
        if (!user || !pass) {
          logger.warn('Gmail SMTP settings are incomplete.');
          return false;
        }
        const smtp = nodemailer.createTransport({
          host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
          connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
        });
        const result = await smtp.sendMail({ ...email, from: { name: 'Turno', address: user } });
        return result.accepted.length > 0 && result.rejected.length === 0;
      }
      case 'resend': {
        const key = process.env.RESEND_API_KEY;
        const from = process.env.INVITATION_FROM;
        if (!key || !from) {
          logger.warn('Resend requires RESEND_API_KEY and INVITATION_FROM on the API service.');
          return false;
        }
        const result = await fetch('https://api.resend.com/emails', {
          method: 'POST', signal: AbortSignal.timeout(8000),
          headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
          body: JSON.stringify({ ...email, from, to: [email.to] }),
        });
        if (!result.ok) logger.warn(`Resend rejected an onboarding email (HTTP ${result.status}).`);
        return result.ok;
      }
      default:
        logger.warn('ONBOARDING_EMAIL_PROVIDER must be gmail or resend.');
        return false;
    }
  } catch {
    logger.warn('Onboarding email failed before provider acceptance. Check API service connectivity and sender credentials.');
    return false;
  }
}
