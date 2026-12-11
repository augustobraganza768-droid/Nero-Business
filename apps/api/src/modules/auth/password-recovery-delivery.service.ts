
import {
  createPasswordRecoveryToken,
} from "./password-recovery.service.js";

import {
  createPasswordRecoveryEmail,
} from "./password-recovery.template.js";

import {
  sendEmail,
} from "../../shared/email/email.service.js";

export async function sendPasswordRecoveryEmail(
  email: string,
): Promise<void> {
  const recovery =
    await createPasswordRecoveryToken(email);

  if (!recovery) {
    return;
  }

  const template = createPasswordRecoveryEmail(
    recovery.firstName,
    recovery.token,
  );

  await sendEmail({
    to: recovery.email,
    subject: template.subject,
    text: template.text,
    html: template.html,
  });
}
