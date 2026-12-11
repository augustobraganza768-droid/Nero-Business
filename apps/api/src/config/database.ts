
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "./env.js";

const connectionString =
  `postgresql://${encodeURIComponent(env.POSTGRES_USER)}` +
  `:${encodeURIComponent(env.POSTGRES_PASSWORD)}` +
  `@127.0.0.1:${env.POSTGRES_PORT}` +
  `/${encodeURIComponent(env.POSTGRES_DB)}?schema=public`;

const adapter = new PrismaPg({
  connectionString,
});

export const prisma = new PrismaClient({
  adapter,
  log:
    env.NODE_ENV === "development"
      ? ["warn", "error"]
      : ["error"],
});

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  console.log("PostgreSQL connection established");
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
