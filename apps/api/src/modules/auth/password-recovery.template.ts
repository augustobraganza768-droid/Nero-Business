
import { env } from "../../config/env.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createPasswordRecoveryEmail(
  firstName: string,
  token: string,
) {
  const safeName = escapeHtml(firstName);

  const resetUrl = new URL(
    "/reset-password",
    env.FRONTEND_URL,
  );

  resetUrl.hash = new URLSearchParams({
    token,
  }).toString();

  const url = resetUrl.toString();
  const safeUrl = escapeHtml(url);

  return {
    subject: "Reset your Nero Business password",

    text: `
NERO BUSINESS

Hello ${firstName},

We received a request to reset your password.

Reset your password using the following link:

${url}

This link expires in 15 minutes and can only be used once.

If you did not request a password reset,
you can safely ignore this email.

Nero Business
Enterprise Management System
    `.trim(),

    html: `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport"
        content="width=device-width, initial-scale=1.0">
</head>

<body style="
  margin:0;
  padding:32px 12px;
  background:#080A09;
  font-family:Arial,Helvetica,sans-serif;
  color:#D9DEDA;
">

  <div style="
    max-width:560px;
    margin:auto;
    background:#171B18;
    border:1px solid #53664A;
    border-radius:18px;
    overflow:hidden;
  ">

    <div style="
      padding:36px 24px;
      text-align:center;
      background:#080A09;
      border-bottom:1px solid #53664A;
    ">

      <h1 style="
        margin:0;
        color:#D9DEDA;
        font-size:30px;
        letter-spacing:6px;
      ">
        NERO
      </h1>

      <p style="
        color:#9BAE8C;
        letter-spacing:4px;
        font-size:12px;
      ">
        BUSINESS
      </p>

    </div>

    <div style="padding:32px 24px;">

      <p style="
        color:#9BAE8C;
        font-size:11px;
        letter-spacing:3px;
      ">
        ACCOUNT SECURITY
      </p>

      <h2 style="
        color:#FFFFFF;
        font-size:26px;
        margin-bottom:24px;
      ">
        Reset your password
      </h2>

      <p>Hello ${safeName},</p>

      <p style="line-height:1.8;">
        We received a request to reset the password
        associated with your Nero Business account.
      </p>

      <div style="
        text-align:center;
        margin:36px 0;
      ">

        <a href="${safeUrl}" style="
          display:inline-block;
          padding:16px 30px;
          background:#53664A;
          color:#FFFFFF;
          text-decoration:none;
          border:1px solid #9BAE8C;
          border-radius:8px;
          font-weight:bold;
        ">
          Reset Password
        </a>

      </div>

      <div style="
        background:#080A09;
        border-left:3px solid #9BAE8C;
        padding:18px;
        border-radius:6px;
        line-height:1.7;
      ">

        <strong style="color:#9BAE8C;">
          Security notice
        </strong>

        <p style="margin-bottom:0;">
          This link expires in 15 minutes and
          can only be used once.
        </p>

      </div>

      <p style="
        font-size:13px;
        line-height:1.7;
        color:#A7AEA8;
      ">
        If you did not request a password reset,
        you can safely ignore this email.
        Your password will remain unchanged.
      </p>

    </div>

    <div style="
      background:#080A09;
      padding:24px;
      text-align:center;
      border-top:1px solid #53664A;
    ">

      <p style="
        color:#9BAE8C;
        font-size:12px;
        letter-spacing:2px;
      ">
        NERO BUSINESS
      </p>

      <p style="
        color:#929A93;
        font-size:11px;
      ">
        Enterprise Management System
        · Account Security
      </p>

    </div>

  </div>

</body>
</html>
    `.trim(),
  };
}
