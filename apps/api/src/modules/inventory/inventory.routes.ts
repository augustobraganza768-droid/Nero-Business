import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { requirePermission } from "../../middleware/authorization.middleware.js";
import { sendSuccess } from "../../shared/http/response.js";
import { AppError } from "../../shared/http/app-error.js";
const id = z.string().uuid();
const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const currency = z.enum(["ARS", "USD"]);
const page = z.object({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).strict();
export const inventoryRouter = Router({mergeParams:true});
const fields = z.object({sku:z.string().trim().min(1).max(80),name:z.string().trim().min(1).max(160),price:money,cost:money,currency}).strict();
inventoryRouter.get("/",requirePermission("inventory.read"),async(req,res)=>{
 const organizationId=id.parse(res.locals.organizationId); const p=page.parse(req.query);
 const where={organizationId,archivedAt:null};
 const [items,total]=await prisma.$transaction([prisma.product.findMany({where,orderBy:{id:"asc"},skip:(p.page-1)*p.limit,take:p.limit}),prisma.product.count({where})]);
 sendSuccess(res,{items,total,...p});
});
inventoryRouter.post("/",requirePermission("inventory.create"),async(req,res)=>{
 sendSuccess(res,await prisma.product.create({data:{...fields.parse(req.body),organizationId:id.parse(res.locals.organizationId)}}),"Product created",201);
});
inventoryRouter.patch("/:id",requirePermission("inventory.update"),async(req,res)=>{
 const data=fields.omit({currency:true}).partial().refine(v=>Object.keys(v).length>0).parse(req.body);
 const result=await prisma.product.updateMany({where:{id:id.parse(req.params.id),organizationId:id.parse(res.locals.organizationId),archivedAt:null},data});
 if(!result.count) throw new AppError(404,"NOT_FOUND","Product not found"); sendSuccess(res,{updated:true});
});
inventoryRouter.post("/:id/adjustments",requirePermission("inventory.adjust"),async(req,res)=>{
 const organizationId=id.parse(res.locals.organizationId); const productId=id.parse(req.params.id);
 const {quantity,reason}=z.object({quantity:z.number().int().min(-1000000).max(1000000).refine(v=>v!==0),reason:z.string().trim().min(1).max(200)}).strict().parse(req.body);
 const item=await prisma.$transaction(async tx=>{
 const result=await tx.product.updateMany({where:{id:productId,organizationId,archivedAt:null,stock:{gte:Math.max(0,-quantity),lte:1000000000-Math.max(0,quantity)}},data:{stock:{increment:quantity}}});
 if(!result.count) throw new AppError(409,"STOCK_CONFLICT","Product unavailable or invalid stock adjustment");
 return tx.stockMovement.create({data:{organizationId,productId,quantity,reason}});
 }); sendSuccess(res,item,"Stock adjusted",201);
});
inventoryRouter.get("/:id/movements",requirePermission("inventory.read"),async(req,res)=>{
 const organizationId=id.parse(res.locals.organizationId);const productId=id.parse(req.params.id);const p=page.parse(req.query);
 const where={organizationId,productId}; const [items,total]=await prisma.$transaction([prisma.stockMovement.findMany({where,orderBy:{createdAt:"desc"},skip:(p.page-1)*p.limit,take:p.limit}),prisma.stockMovement.count({where})]);sendSuccess(res,{items,total,...p});
});
