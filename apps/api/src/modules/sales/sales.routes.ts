import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { requirePermission } from "../../middleware/authorization.middleware.js";
import { sendSuccess } from "../../shared/http/response.js";
import { AppError } from "../../shared/http/app-error.js";
const id = z.string().uuid();
const currency = z.enum(["ARS", "USD"]);
const page = z.object({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).strict();
export const salesRouter=Router({mergeParams:true});
salesRouter.get("/",requirePermission("sales.read"),async(req,res)=>{
 const organizationId=id.parse(res.locals.organizationId);const p=page.parse(req.query);const where={organizationId};
 const [items,total]=await prisma.$transaction([prisma.sale.findMany({where,include:{lines:true},orderBy:{createdAt:"desc"},skip:(p.page-1)*p.limit,take:p.limit}),prisma.sale.count({where})]);sendSuccess(res,{items,total,...p});
});
salesRouter.post("/",requirePermission("sales.create"),async(req,res)=>{
 const organizationId=id.parse(res.locals.organizationId);
 const input=z.object({currency,lines:z.array(z.object({productId:id,quantity:z.number().int().min(1).max(10000)}).strict()).min(1).max(50)}).strict().parse(req.body);
 if(new Set(input.lines.map(l=>l.productId)).size!==input.lines.length) throw new AppError(400,"DUPLICATE_PRODUCT","Duplicate product");
 const sale=await prisma.$transaction(async tx=>{
 const record=await tx.sale.create({data:{organizationId,currency:input.currency,total:"0"}});
 let total=0n;
 for(const line of [...input.lines].sort((a,b)=>a.productId.localeCompare(b.productId))){
 const result=await tx.product.updateMany({where:{id:line.productId,organizationId,archivedAt:null,currency:input.currency,stock:{gte:line.quantity}},data:{stock:{decrement:line.quantity}}});
 if(!result.count) throw new AppError(409,"STOCK_CONFLICT","Product unavailable, currency mismatch or insufficient stock");
 const product=await tx.product.findUniqueOrThrow({where:{organizationId_id:{organizationId,id:line.productId}}});
 const cents=BigInt(product.price.toFixed(2).replace(".",""));total+=cents*BigInt(line.quantity);
 await tx.saleLine.create({data:{organizationId,saleId:record.id,productId:product.id,quantity:line.quantity,unitPrice:product.price}});
 await tx.stockMovement.create({data:{organizationId,productId:product.id,quantity:-line.quantity,reason:`Sale ${record.id}`}});
 }
 const amount=`${total/100n}.${(total%100n).toString().padStart(2,"0")}`;
 return tx.sale.update({where:{id:record.id},data:{total:amount},include:{lines:true}});
 });sendSuccess(res,sale,"Sale recorded",201);
});
