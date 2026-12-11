
import { prisma } from "../../config/database.js";

import {
  sendEmail,
} from "../../shared/email/email.service.js";

import {
  createVerificationEmail,
} from "../../shared/email/email-verification.template.js";

import {
  createEmailVerificationToken,
  EmailVerificationError,
} from "./email-verification.service.js";

export async function sendVerificationEmail(
  userId: string,
): Promise<void> {

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      id: true,
      firstName: true,
      isActive: true,
      emailVerifiedAt: true,
    },
  });

  if (
    !user ||
    !user.isActive ||
    user.emailVerifiedAt
  ) {
    return;
  }

  try {
    const verification =
      await createEmailVerificationToken(user.id);

    const template = createVerificationEmail(
      user.firstName,
      verification.token,
    );

    await sendEmail({
      to: verification.email,
      ...template,
    });

  } catch (error: unknown) {

    if (error instanceof EmailVerificationError) {
      return;
    }

    throw error;
  }
}
