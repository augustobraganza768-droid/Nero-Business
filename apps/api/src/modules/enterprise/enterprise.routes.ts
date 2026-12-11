import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { requirePermission } from "../../middleware/authorization.middleware.js";
import { sendSuccess } from "../../shared/http/response.js";
import { AppError } from "../../shared/http/app-error.js";
const uuid = z.string().uuid();
const org = (res: Response) => uuid.parse(res.locals.organizationId);
const actor = (res: Response) => uuid.parse(res.locals.userId);
const event = (res: Response, action: string, resourceId?: string) => ({organizationId:org(res), actorId:actor(res), action, resourceId});
const page = z.object({page:z.coerce.number().int().min(1).max(10000).default(1),limit:z.coerce.number().int().min(1).max(100).default(25)}).strict();
const employee = z.object({name:z.string().trim().min(1).max(160),email:z.string().email().max(254).nullable().optional(),department:z.string().trim().min(1).max(100),position:z.string().trim().min(1).max(100)}).strict();
export const enterpriseRouter = Router({mergeParams:true});
enterpriseRouter.get("/employees",requirePermission("employees.read"),async(req,res)=>{
 const p=page.parse(req.query),where={organizationId:org(res)};
 const [items,total]=await prisma.$transaction([prisma.employee.findMany({where,orderBy:[{name:"asc"},{id:"asc"}],skip:(p.page-1)*p.limit,take:p.limit}),prisma.employee.count({where})]);sendSuccess(res,{items,total,...p});
});
enterpriseRouter.post("/employees",requirePermission("employees.create"),async(req,res)=>{
 const data=employee.parse(req.body);const item=await prisma.$transaction(async tx=>{const item=await tx.employee.create({data:{...data,organizationId:org(res)}});await tx.auditEvent.create({data:event(res,"employees.create",item.id)});return item;});sendSuccess(res,item,"Employee created",201);
});
enterpriseRouter.patch("/employees/:id",requirePermission("employees.update"),async(req,res)=>{
 const id=uuid.parse(req.params.id),data=employee.partial().refine(v=>Object.keys(v).length>0).parse(req.body);
 await prisma.$transaction(async tx=>{const r=await tx.employee.updateMany({where:{id,organizationId:org(res),active:true},data});if(!r.count)throw new AppError(404,"NOT_FOUND","Employee not found");await tx.auditEvent.create({data:event(res,"employees.update",id)});});sendSuccess(res,{updated:true});
});
enterpriseRouter.post("/employees/:id/deactivate",requirePermission("employees.deactivate"),async(req,res)=>{
 const id=uuid.parse(req.params.id);await prisma.$transaction(async tx=>{const r=await tx.employee.updateMany({where:{id,organizationId:org(res),active:true},data:{active:false}});if(!r.count)throw new AppError(404,"NOT_FOUND","Employee not found");await tx.auditEvent.create({data:event(res,"employees.deactivate",id)});});sendSuccess(res,{updated:true});
});
enterpriseRouter.get("/audit",requirePermission("audit.read"),async(req,res)=>{
 const p=page.parse(req.query),where={organizationId:org(res)};const [items,total]=await prisma.$transaction([prisma.auditEvent.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(p.page-1)*p.limit,take:p.limit}),prisma.auditEvent.count({where})]);sendSuccess(res,{items,total,...p});
});
enterpriseRouter.get("/notifications",requirePermission("notifications.read"),async(req,res)=>{
 const p=page.parse(req.query),where={organizationId:org(res)};const [items,total]=await prisma.$transaction([prisma.businessNotification.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(p.page-1)*p.limit,take:p.limit}),prisma.businessNotification.count({where})]);sendSuccess(res,{items,total,...p});
});
enterpriseRouter.post("/notifications",requirePermission("notifications.manage"),async(req,res)=>{
 const data=z.object({title:z.string().trim().min(1).max(160),message:z.string().trim().min(1).max(2000)}).strict().parse(req.body);const item=await prisma.$transaction(async tx=>{const n=await tx.businessNotification.create({data:{...data,organizationId:org(res)}});await tx.auditEvent.create({data:event(res,"notifications.create",n.id)});return n;});sendSuccess(res,item,"Notification created",201);
});
enterpriseRouter.post("/notifications/:id/read",requirePermission("notifications.manage"),async(req,res)=>{
 const id=uuid.parse(req.params.id);await prisma.$transaction(async tx=>{const r=await tx.businessNotification.updateMany({where:{id,organizationId:org(res),readAt:null},data:{readAt:new Date()}});if(!r.count)throw new AppError(404,"NOT_FOUND","Unread notification not found");await tx.auditEvent.create({data:event(res,"notifications.read",id)});});sendSuccess(res,{updated:true});
});
const defaults={language:"es",currency:"ARS" as const,timezone:"America/Argentina/Buenos_Aires"};
enterpriseRouter.get("/settings",requirePermission("settings.read"),async(_req,res)=>{sendSuccess(res,await prisma.businessSettings.findUnique({where:{organizationId:org(res)}})??defaults);});
enterpriseRouter.patch("/settings",requirePermission("settings.update"),async(req,res)=>{
 const data=z.object({language:z.enum(["es","en"]),currency:z.enum(["ARS","USD"]),timezone:z.string().max(100).refine(v=>{try{new Intl.DateTimeFormat("en",{timeZone:v});return true;}catch{return false;}})}).strict().partial().refine(v=>Object.keys(v).length>0).parse(req.body);const organizationId=org(res);const item=await prisma.$transaction(async tx=>{const s=await tx.businessSettings.upsert({where:{organizationId},create:{...defaults,...data,organizationId},update:data});await tx.auditEvent.create({data:event(res,"settings.update")});return s;});sendSuccess(res,item);
});
