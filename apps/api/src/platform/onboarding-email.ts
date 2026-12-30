import nodemailer from 'nodemailer';

type OnboardingEmail = { to: string; subject: string; text: string };

export async function sendOnboardingEmail(email: OnboardingEmail): Promise<boolean> {
  try {
    switch (process.env.ONBOARDING_EMAIL_PROVIDER?.trim().toLowerCase() || 'resend') {
      case 'gmail': {
        const user = process.env.GMAIL_SMTP_USER?.trim();
        const pass = process.env.GMAIL_SMTP_APP_PASSWORD?.replace(/\s+/g, '');
        if (!user || !pass) return false;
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
        if (!key || !from) return false;
        const result = await fetch('https://api.resend.com/emails', {
          method: 'POST', signal: AbortSignal.timeout(8000),
          headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' },
          body: JSON.stringify({ ...email, from, to: [email.to] }),
        });
        return result.ok;
      }
      default:
        return false;
    }
  } catch {
    // The admin can copy the secure link if delivery cannot be initiated.
    return false;
  }
}
