import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database.js';
import { requireAllPermissions } from '../../middleware/authorization.middleware.js';
import { sendSuccess } from '../../shared/http/response.js';
export const intelligenceRouter = Router({mergeParams:true});
intelligenceRouter.get('/',requireAllPermissions(['intelligence.read','inventory.read','sales.read','finance.read']),async(_req,res)=>{
 const organizationId=z.string().uuid().parse(res.locals.organizationId);
 const now=new Date(); const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-29));
 const end=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
 const forecastStart=new Date(end.getTime()-30*86400000);
 const [lowStock,lowStockCount,sales,finance,daily,recent]=await prisma.$transaction([
 prisma.product.findMany({where:{organizationId,archivedAt:null,stock:{lte:5}},select:{id:true,name:true,sku:true,stock:true},orderBy:[{stock:'asc'},{id:'asc'}],take:50}),
 prisma.product.count({where:{organizationId,archivedAt:null,stock:{lte:5}}}),
 prisma.sale.groupBy({by:['currency'],where:{organizationId,createdAt:{gte:start,lte:now}},_sum:{total:true},_count:true}),
 prisma.financialEntry.groupBy({by:['currency','kind'],where:{organizationId},_sum:{amount:true}}),
 prisma.$queryRaw<{day:string;currency:string;total:string}[]>`SELECT to_char("createdAt", 'YYYY-MM-DD') AS day, currency::text AS currency, SUM(total)::text AS total FROM sales WHERE "organizationId" = ${organizationId} AND "createdAt" >= ${start} AND "createdAt" <= ${now} GROUP BY 1,2 ORDER BY 1,2`,
 prisma.financialEntry.groupBy({by:['currency','kind'],where:{organizationId,createdAt:{gte:forecastStart,lt:end}},_sum:{amount:true},_count:true})
 ]);
 const balances=(['ARS','USD'] as const).map(currency=>{
 const cents=(kind:'INCOME'|'EXPENSE')=>BigInt((finance.find(x=>x.currency===currency&&x.kind===kind)?._sum.amount?.toFixed(2)??'0.00').replace('.',''));
 const income=cents('INCOME'),expense=cents('EXPENSE'),balance=income-expense;
 const format=(n:bigint)=>{const a=n<0n?-n:n;return `${n<0n?'-':''}${a/100n}.${(a%100n).toString().padStart(2,'0')}`;};
 return {currency,income:format(income),expense:format(expense),balance:format(balance),negative:balance<0n,sales30:sales.find(x=>x.currency===currency)?._sum.total?.toFixed(2)??'0.00',saleCount30:sales.find(x=>x.currency===currency)?._count??0};
 });
 const history=Array.from({length:30},(_,i)=>new Date(start.getTime()+i*86400000).toISOString().slice(0,10)).flatMap(day=>['ARS','USD'].map(currency=>({day,currency,total:daily.find(d=>d.day===day&&d.currency===currency)?.total??'0'})));
 const projections=balances.map(b=>{const rows=recent.filter(r=>r.currency===b.currency);const count=rows.reduce((n,r)=>n+r._count,0);const amount=(kind:string)=>Number(rows.find(r=>r.kind===kind)?._sum.amount??0);return {currency:b.currency,count,days:count<5?[]:[30,60,90].map(days=>{const income=amount('INCOME')*days/30,expense=amount('EXPENSE')*days/30;return {days,income:income.toFixed(2),expense:expense.toFixed(2),balance:(Number(b.balance)+income-expense).toFixed(2)};})};});
 sendSuccess(res,{projections,history,lowStock,lowStockCount,threshold:5,balances,periodStart:start.toISOString(),asOf:now.toISOString()});
});
