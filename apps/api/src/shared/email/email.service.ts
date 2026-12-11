
import nodemailer from "nodemailer";
import { env } from "../../config/env.js";
if (
  env.NODE_ENV === "production" &&
  (!env.SMTP_USER || !env.SMTP_PASSWORD)
) {
  throw new Error(
    "Production SMTP credentials are required",
  );
}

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

  await transporter.verify();

  console.log("SMTP connection established");
}

export async function sendEmail(
  input: SendEmailInput,
): Promise<{ messageId: string }> {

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
