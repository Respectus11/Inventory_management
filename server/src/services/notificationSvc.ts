import nodemailer from 'nodemailer';

export interface NotificationMessage {
  to: string;
  subject: string;
  text: string;
  queuedAt: string;
  deliveryMode: 'smtp' | 'outbox';
}

const outboxLog: NotificationMessage[] = [];

function createTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT || 587);

  if (!host || !user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function sendNotification(to: string, subject: string, text: string): Promise<NotificationMessage> {
  const transporter = createTransporter();
  const from = process.env.SMTP_FROM || 'alerts@localshop.local';

  if (!transporter) {
    const msg: NotificationMessage = {
      to,
      subject,
      text,
      queuedAt: new Date().toISOString(),
      deliveryMode: 'outbox',
    };
    outboxLog.push(msg);
    console.info(`[notificationSvc:outbox] Queued "${subject}" -> ${to}`);
    return msg;
  }

  try {
    await transporter.sendMail({ from, to, subject, text });
    return {
      to,
      subject,
      text,
      queuedAt: new Date().toISOString(),
      deliveryMode: 'smtp',
    };
  } catch (err) {
    // UC05 alt 3a: never fail business transaction if SMTP is offline; keep dashboard alert & log retry
    const msg: NotificationMessage = {
      to,
      subject,
      text,
      queuedAt: new Date().toISOString(),
      deliveryMode: 'outbox',
    };
    outboxLog.push(msg);
    console.warn(`[notificationSvc] SMTP delivery failed, queued in outbox for retry:`, (err as Error).message);
    return msg;
  }
}

export function getOutboxLog(): readonly NotificationMessage[] {
  return outboxLog;
}
