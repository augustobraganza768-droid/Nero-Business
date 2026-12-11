
import { env } from "../../config/env.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createVerificationEmail(
  firstName: string,
  token: string,
) {
  const verificationUrl = new URL(
    "/verify-email",
    env.FRONTEND_URL,
  );

  verificationUrl.hash =
    new URLSearchParams({ token }).toString();

  const url = verificationUrl.toString();
  const safeUrl = escapeHtml(url);
  const safeName = escapeHtml(firstName);

  return {
    subject: "Verify your Nero Business account",

    text: `
Hello ${firstName},

Welcome to Nero Business.

Verify your email address using this link:

${url}

This link expires in 30 minutes.

If you did not create this account,
you can ignore this message.

Nero Business — Enterprise Edition
    `.trim(),

    html: `
<!DOCTYPE html>
<html lang="en">
<body style="
  margin:0;
  padding:32px 12px;
  background:#080A09;
  font-family:Arial,sans-serif;
  color:#D9DEDA;
">

  <div style="
    max-width:560px;
    margin:auto;
    background:#171B18;
    border:1px solid #53664A;
    border-radius:16px;
    overflow:hidden;
  ">

    <div style="
      padding:36px;
      text-align:center;
      background:#080A09;
      border-bottom:1px solid #53664A;
    ">

      <h1 style="
        color:#D9DEDA;
        letter-spacing:5px;
        font-size:26px;
        margin:0;
      ">
        NERO BUSINESS
      </h1>

      <p style="
        color:#9BAE8C;
        font-size:11px;
        letter-spacing:3px;
      ">
        ENTERPRISE EDITION
      </p>

    </div>

    <div style="padding:36px;">

      <h2 style="color:#D9DEDA;">
        Verify your email
      </h2>

      <p>Hello ${safeName},</p>

      <p style="line-height:1.7;">
        Welcome to Nero Business.
        Please verify your email address
        to complete your account setup.
      </p>

      <div style="
        text-align:center;
        margin:32px 0;
      ">

        <a href="${safeUrl}" style="
          display:inline-block;
          padding:16px 28px;
          background:#53664A;
          color:#FFFFFF;
          text-decoration:none;
          border-radius:8px;
          font-weight:bold;
        ">
          Verify email address
        </a>

      </div>

      <p style="
        color:#9BAE8C;
        font-size:13px;
      ">
        This link expires in 30 minutes.
      </p>

      <p style="
        color:#9BAE8C;
        font-size:13px;
        line-height:1.6;
      ">
        If you did not create this account,
        you can safely ignore this message.
      </p>

    </div>

    <div style="
      padding:24px;
      text-align:center;
      background:#080A09;
      border-top:1px solid #53664A;
      color:#9BAE8C;
      font-size:11px;
    ">
      Nero Business — Enterprise Edition
      <br><br>
      Security · Intelligence · Excellence
    </div>

  </div>

</body>
</html>
    `.trim(),
  };
}
