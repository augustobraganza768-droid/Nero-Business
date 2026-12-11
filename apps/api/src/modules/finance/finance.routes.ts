import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { requirePermission } from "../../middleware/authorization.middleware.js";
import { sendSuccess } from "../../shared/http/response.js";
const id = z.string().uuid();
const money = z.string().regex(/^\d{1,10}(\.\d{1,2})?$/);
const currency = z.enum(["ARS", "USD"]);
const page = z.object({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).strict();
export const financeRouter=Router({mergeParams:true});
financeRouter.get("/",requirePermission("finance.read"),async(req,res)=>{
 const organizationId=id.parse(res.locals.organizationId);const p=page.parse(req.query);const where={organizationId};
 const [items,total]=await prisma.$transaction([prisma.financialEntry.findMany({where,orderBy:{createdAt:"desc"},skip:(p.page-1)*p.limit,take:p.limit}),prisma.financialEntry.count({where})]);sendSuccess(res,{items,total,...p});
});
financeRouter.post("/",requirePermission("finance.create"),async(req,res)=>{
 const data=z.object({kind:z.enum(["INCOME","EXPENSE"]),currency,amount:money.refine(v=>Number(v)>0),description:z.string().trim().min(1).max(200)}).strict().parse(req.body);
 sendSuccess(res,await prisma.financialEntry.create({data:{...data,organizationId:id.parse(res.locals.organizationId)}}),"Entry recorded",201);
});
financeRouter.get("/balance",requirePermission("finance.read"),async(_req,res)=>{
 const organizationId=id.parse(res.locals.organizationId);
 const groups=await prisma.financialEntry.groupBy({by:["currency","kind"],where:{organizationId},_sum:{amount:true}});
 const items=(["ARS","USD"] as const).map(currency=>{
 const cents=(kind:"INCOME"|"EXPENSE")=>BigInt((groups.find(g=>g.currency===currency&&g.kind===kind)?._sum.amount?.toFixed(2)??"0.00").replace(".",""));
 const format=(n:bigint)=>{const abs=n<0n?-n:n;return `${n<0n?"-":""}${abs/100n}.${(abs%100n).toString().padStart(2,"0")}`;};
 const income=cents("INCOME"),expense=cents("EXPENSE");return {currency,income:format(income),expense:format(expense),balance:format(income-expense)};
 });sendSuccess(res,{items});
});
