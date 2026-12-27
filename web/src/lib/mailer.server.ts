import nodemailer from "nodemailer";
import { z } from "zod/v4";

const config = z.object({
  SMTP_HOST: z.string().trim().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_USER: z.string().min(1),
  SMTP_PASS: z.string().min(1),
  SMTP_FROM: z.string().trim().min(1),
});

function createMailer() {
  const settings = config.safeParse(process.env);
  if (!settings.success) throw Error("Missing or invalid SMTP configuration");
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM } = settings.data;
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    requireTLS: SMTP_PORT !== 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  return { transport, from: SMTP_FROM };
}

let mailer: ReturnType<typeof createMailer> | undefined;

export async function sendEmail(message: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}) {
  const to = z.email().parse(message.to);
  mailer ??= createMailer();
  const result = await mailer.transport.sendMail({ ...message, from: mailer.from, to });
  if (!result.accepted.length) throw Error("SMTP recipient rejected");
}
