
import { z } from "zod";

import { prisma } from "../../config/database.js";

import { Prisma } from "../../generated/prisma/client.js";

import {
  hashPassword,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_BYTES,
} from "./password.service.js";

export const registrationSchema = z.object({
  email: z.string()
    .trim()
    .toLowerCase()
    .email()
    .max(254),

  firstName: z.string()
    .trim()
    .min(1)
    .max(80),

  lastName: z.string()
    .trim()
    .min(1)
    .max(80),

  password: z.string()
    .refine(
      (value) =>
        Array.from(value).length >= PASSWORD_MIN_LENGTH,
      {
        message: "Password is too short",
      },
    )
    .refine(
      (value) =>
        Buffer.byteLength(value, "utf8") <= PASSWORD_MAX_BYTES,
      {
        message: "Password is too long",
      },
    ),
}).strict();

export type RegistrationInput = z.infer<
  typeof registrationSchema
>;

export class RegistrationConflictError extends Error {
  constructor() {
    super("Unable to register user");
    this.name = "RegistrationConflictError";
  }
}

export async function registerUser(input: unknown) {
  // Validate and normalize registration data

  const data = registrationSchema.parse(input);

  // Protect the password

  const passwordHash = await hashPassword(
    data.password,
  );

  try {
    // Create the user in PostgreSQL

    const user = await prisma.user.create({
      data: {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        passwordHash,
        isActive: true,
      },

      // Return only public account information

      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarUrl: true,
        isActive: true,
        createdAt: true,
      },
    });

    return user;

  } catch (error) {
    // Handle duplicate accounts safely

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new RegistrationConflictError();
    }

    throw error;
  }
}
