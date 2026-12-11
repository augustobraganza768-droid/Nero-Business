import { intelligenceRouter } from "../intelligence/intelligence.routes.js";
import { enterpriseRouter } from "../enterprise/enterprise.routes.js";
import { reportsRouter } from "../reports/reports.routes.js";
import { inventoryRouter } from "../inventory/inventory.routes.js";
import { salesRouter } from "../sales/sales.routes.js";
import { financeRouter } from "../finance/finance.routes.js";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { authenticate } from "../../middleware/authentication.middleware.js";
import { requireVerifiedEmail } from "../../middleware/email-verification.middleware.js";
import { csrfProtection } from "../../middleware/csrf.middleware.js";
import { requirePermission } from "../../middleware/authorization.middleware.js";
import { sendSuccess } from "../../shared/http/response.js";
import { AppError } from "../../shared/http/app-error.js";
import { createOrganization } from "./organizations.service.js";
import { customersRouter } from "../customers/customers.routes.js";
import { suppliersRouter } from "../suppliers/suppliers.routes.js";
export const organizationsRouter = Router();
const fields = z.object({name: z.string().trim().min(1).max(160), description: z.string().trim().max(2000).optional()}).strict();
organizationsRouter.use((_req,res,next) => {res.setHeader("Cache-Control","no-store"); next();}, csrfProtection, authenticate, requireVerifiedEmail);
organizationsRouter.get("/", async (_req,res) => {
  const userId = z.string().uuid().parse(res.locals.userId);
  const memberships = await prisma.membership.findMany({where: {userId, status: "ACTIVE", organization: {status: "ACTIVE"}}, select: {organization: true}, orderBy: {createdAt: "asc"}});
  sendSuccess(res, {items: memberships.map(m => m.organization)});
});
organizationsRouter.post("/", async (req,res) => {
  const input = fields.extend({slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)}).parse(req.body);
  const result = await createOrganization({...input, ownerId: z.string().uuid().parse(res.locals.userId)});
  sendSuccess(res, result.organization, "Organization created", 201);
});
organizationsRouter.use("/:organizationId", (req,res,next) => {
  res.locals.organizationId = z.string().uuid().parse(req.params.organizationId);
  next();
});
organizationsRouter.get("/:organizationId", requirePermission("organizations.read"), async (_req,res) => {
  const item = await prisma.organization.findUnique({where: {id: z.string().uuid().parse(res.locals.organizationId)}});
  if (!item) throw new AppError(404,"NOT_FOUND","Organization not found");
  sendSuccess(res,item);
});
organizationsRouter.patch("/:organizationId", requirePermission("organizations.update"), async (req,res) => {
  const data = fields.partial().refine(v => Object.keys(v).length > 0).parse(req.body);
  const result = await prisma.organization.updateMany({where: {id: z.string().uuid().parse(res.locals.organizationId), status: "ACTIVE"}, data});
  if (!result.count) throw new AppError(404,"NOT_FOUND","Organization not found");
  sendSuccess(res,{updated:true});
});
organizationsRouter.use("/:organizationId/customers", customersRouter);
organizationsRouter.use("/:organizationId/suppliers", suppliersRouter);

organizationsRouter.use("/:organizationId/products", inventoryRouter);
organizationsRouter.use("/:organizationId/sales", salesRouter);
organizationsRouter.use("/:organizationId/finance", financeRouter);

organizationsRouter.use("/:organizationId/reports", reportsRouter);
organizationsRouter.use("/:organizationId/intelligence", intelligenceRouter);
organizationsRouter.use("/:organizationId", enterpriseRouter);
