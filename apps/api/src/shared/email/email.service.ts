import nodemailer from "nodemailer";
import { env } from "../../config/env.js";


const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,

  requireTLS:
    env.NODE_ENV === "production" &&
    !env.SMTP_SECURE,

  auth: env.SMTP_USER
    ? {
        user: env.SMTP_USER,
        pass: env.SMTP_PASSWORD,
      }
    : undefined,

  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 30000,
});

export interface SendEmailInput {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function verifyEmailConnection():
  Promise<void> {

  if (env.NODE_ENV === "production") {
    const response = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.BREVO_API_KEY! }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Brevo verification failed (${response.status})`);
    return;
  }
  await transporter.verify();

  console.log("SMTP connection established");
}

export async function sendEmail(
  input: SendEmailInput,
): Promise<{ messageId: string }> {

  if (env.NODE_ENV === "production") {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { name: env.EMAIL_FROM_NAME, email: env.EMAIL_FROM_ADDRESS }, to: [{ email: input.to }], subject: input.subject, textContent: input.text, htmlContent: input.html }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Brevo delivery failed (${response.status})`);
    const result = await response.json() as { messageId?: string };
    if (!result.messageId) throw new Error("Brevo response missing message ID");
    return { messageId: result.messageId };
  }
  const result = await transporter.sendMail({
    from: {
      name: env.EMAIL_FROM_NAME,
      address: env.EMAIL_FROM_ADDRESS,
    },

    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,

    disableFileAccess: true,
    disableUrlAccess: true,
  });

  if (result.accepted.length === 0) {
    throw new Error("Email recipient rejected");
  }

  return {
    messageId: result.messageId,
  };
}
