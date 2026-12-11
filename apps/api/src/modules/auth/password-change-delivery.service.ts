
import { prisma } from "../../config/database.js";

import {
  sendEmail,
} from "../../shared/email/email.service.js";

import {
  createPasswordChangedEmail,
} from "./password-change.template.js";

export async function sendPasswordChangedNotification(
  userId: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      email: true,
      firstName: true,
      emailVerifiedAt: true,
    },
  });

  if (!user || !user.emailVerifiedAt) {
    return;
  }

  const message = createPasswordChangedEmail(
    user.firstName,
  );

  await sendEmail({
    to: user.email,
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
}

