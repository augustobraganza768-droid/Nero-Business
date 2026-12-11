
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import {
  verifyEmailConnection,
  sendEmail,
} from "../shared/email/email.service.js";

import {
  createVerificationEmail,
} from "../shared/email/email-verification.template.js";

import { env } from "../config/env.js";

async function run(): Promise<void> {
  assert.equal(env.NODE_ENV, "development");
  assert.equal(env.SMTP_HOST, "127.0.0.1");
  assert.equal(env.SMTP_PORT, 1025);

  await verifyEmailConnection();

  console.log("PASS: SMTP connection");

  const token = randomBytes(32).toString("hex");

  const template = createVerificationEmail(
    "Augusto",
    token,
  );

  assert.ok(template.subject);
  console.log("PASS: Email subject");

  assert.ok(template.text.includes(token));
  console.log("PASS: Plain text template");

  assert.ok(template.html.includes(token));
  console.log("PASS: HTML template");

  const unsafeTemplate = createVerificationEmail(
    "<script>alert(1)</script>",
    token,
  );

  assert.ok(
    !unsafeTemplate.html.includes("<script>"),
  );

  console.log("PASS: HTML injection protection");

  const result = await sendEmail({
    to: "augusto@example.test",
    ...template,
  });

  assert.ok(result.messageId);
  console.log("PASS: Email delivery");

  console.log("--------------------------------");
  console.log("6/6 EMAIL TESTS PASSED");
  console.log("--------------------------------");
}

run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
