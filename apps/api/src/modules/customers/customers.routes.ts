import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { requirePermission } from "../../middleware/authorization.middleware.js";
import { sendSuccess, sendNoContent } from "../../shared/http/response.js";
import { AppError } from "../../shared/http/app-error.js";

export const customersRouter = Router({ mergeParams: true });
const fields = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(254).nullable().optional(),
  phone: z.string().trim().max(60).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
}).strict();
const idSchema = z.string().uuid();
const missing = () => new AppError(404, "NOT_FOUND", "Record not found");
const pagination = z.object({ page: z.coerce.number().int().min(1).max(10000).default(1), limit: z.coerce.number().int().min(1).max(100).default(25) }).strict();
customersRouter.get("/", requirePermission("customers.read"), async (req, res) => {
  const organizationId = idSchema.parse(res.locals.organizationId);
  const {page, limit} = pagination.parse(req.query);
  const where = { organizationId, archivedAt: null };
  const [items, total] = await prisma.$transaction([
    prisma.customer.findMany({ where, orderBy: [{name: "asc"}, {id: "asc"}], skip: (page-1)*limit, take: limit }),
    prisma.customer.count({ where }),
  ]);
  sendSuccess(res, {items, total, page, limit});
});
customersRouter.post("/", requirePermission("customers.create"), async (req, res) => {
  const organizationId = idSchema.parse(res.locals.organizationId);
  const item = await prisma.customer.create({data: {...fields.parse(req.body), organizationId}});
  sendSuccess(res, item, "Record created", 201);
});
customersRouter.get("/:id", requirePermission("customers.read"), async (req, res) => {
  const item = await prisma.customer.findFirst({where: {id: idSchema.parse(req.params.id), organizationId: idSchema.parse(res.locals.organizationId), archivedAt: null}});
  if (!item) throw missing();
  sendSuccess(res, item);
});
customersRouter.patch("/:id", requirePermission("customers.update"), async (req, res) => {
  const data = fields.partial().refine(v => Object.keys(v).length > 0).parse(req.body);
  const where = {id: idSchema.parse(req.params.id), organizationId: idSchema.parse(res.locals.organizationId), archivedAt: null};
  const result = await prisma.customer.updateMany({where, data});
  if (!result.count) throw missing();
  sendSuccess(res, {updated: true});
});
customersRouter.delete("/:id", requirePermission("customers.delete"), async (req, res) => {
  const result = await prisma.customer.updateMany({where: {id: idSchema.parse(req.params.id), organizationId: idSchema.parse(res.locals.organizationId), archivedAt: null}, data: {archivedAt: new Date()}});
  if (!result.count) throw missing();
  sendNoContent(res);
});
