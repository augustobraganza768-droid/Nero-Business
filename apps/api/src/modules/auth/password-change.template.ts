
import { env } from "../../config/env.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createPasswordChangedEmail(
  firstName: string,
) {
  const safeName = escapeHtml(firstName);

  const recoveryUrl = new URL(
    "/forgot-password",
    env.FRONTEND_URL,
  ).toString();

  const safeUrl = escapeHtml(recoveryUrl);

  const subject =
    "Security alert: Your Nero Business password was changed";

  const text = [
    `Hello ${firstName},`,
    "",
    "Your Nero Business password has been changed.",
    "",
    "All previous sessions have been signed out.",
    "",
    "If you made this change, no further action is required.",
    "",
    "If you did not make this change, recover your account immediately:",
    recoveryUrl,
    "",
    "Nero Business Security Team",
  ].join("\n");

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport"
        content="width=device-width, initial-scale=1">
    </head>
    <body style="
      margin:0;
      padding:32px 12px;
      background:#080A09;
      color:#D9DEDA;
      font-family:Arial,sans-serif;
    ">
      <div style="
        max-width:560px;
        margin:auto;
        background:#171B18;
        border:1px solid #53664A;
        border-radius:18px;
        padding:32px;
      ">
        <h1 style="
          color:#D9DEDA;
          letter-spacing:4px;
          font-size:24px;
        ">
          NERO BUSINESS
        </h1>

        <p style="
          color:#9BAE8C;
          letter-spacing:2px;
          font-size:12px;
        ">
          ACCOUNT SECURITY
        </p>

        <hr style="border:0;border-top:1px solid #53664A;">

        <h2>Password changed successfully</h2>

        <p>Hello ${safeName},</p>

        <p>
          Your Nero Business password has been changed.
          All previous sessions have been signed out
          to protect your account.
        </p>

        <div style="
          background:#222A20;
          border:1px solid #53664A;
          padding:18px;
          border-radius:10px;
          margin:24px 0;
        ">
          If you made this change, no further action
          is required.
        </div>

        <p>
          If you did not authorize this change,
          recover your account immediately.
        </p>

        <a href="${safeUrl}" style="
          display:inline-block;
          background:#53664A;
          color:#FFFFFF;
          padding:14px 24px;
          border-radius:8px;
          text-decoration:none;
          font-weight:bold;
        ">
          Recover my account
        </a>

        <hr style="
          border:0;
          border-top:1px solid #53664A;
          margin-top:32px;
        ">

        <p style="font-size:12px;color:#9BAE8C;">
          Nero Business — Security Team
        </p>

        <p style="font-size:11px;color:#9BAE8C;">
          This is an automated security notification.
          Please do not reply.
        </p>
      </div>
    </body>
    </html>
  `;

  return {
    subject,
    text,
    html,
  };
}
