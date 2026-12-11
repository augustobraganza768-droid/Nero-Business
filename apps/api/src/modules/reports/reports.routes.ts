import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database.js";
import { requirePermission } from "../../middleware/authorization.middleware.js";
import { sendSuccess } from "../../shared/http/response.js";
export const reportsRouter=Router({mergeParams:true});
async function summary(organizationId:string){
 const [employees,customers,products,sales,finance]=await prisma.$transaction([prisma.employee.count({where:{organizationId,active:true}}),prisma.customer.count({where:{organizationId,archivedAt:null}}),prisma.product.count({where:{organizationId,archivedAt:null}}),prisma.sale.groupBy({by:["currency"],where:{organizationId},_sum:{total:true},_count:true}),prisma.financialEntry.groupBy({by:["currency","kind"],where:{organizationId},_sum:{amount:true}})]);
 return {employees,customers,products,sales,finance};
}
function pdf(lines:string[]):Buffer{
 const stream="BT /F1 12 Tf 50 790 Td 18 TL "+lines.map((line,i)=>(i?"T* ":"")+"("+line.replace(/[\\()]/g,"\\$&")+") Tj").join(" ")+" ET";
 const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Kids [3 0 R] /Count 1 >>","<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`];
 let out="%PDF-1.4\n";const offsets=[0];for(const [i,obj] of objects.entries()){offsets.push(Buffer.byteLength(out));out+=`${i+1} 0 obj\n${obj}\nendobj\n`;}const xref=Buffer.byteLength(out);out+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n`+offsets.slice(1).map(n=>`${String(n).padStart(10,"0")} 00000 n \n`).join("")+`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;return Buffer.from(out);
}
reportsRouter.get("/",requirePermission("reports.read"),requirePermission("employees.read"),requirePermission("customers.read"),requirePermission("inventory.read"),requirePermission("sales.read"),requirePermission("finance.read"),async(_req,res)=>{sendSuccess(res,await summary(z.string().uuid().parse(res.locals.organizationId)));});
reportsRouter.get("/export",requirePermission("reports.export"),requirePermission("employees.read"),requirePermission("customers.read"),requirePermission("inventory.read"),requirePermission("sales.read"),requirePermission("finance.read"),async(req,res)=>{
 const {format}=z.object({format:z.enum(["csv","pdf"])}).strict().parse(req.query);const s=await summary(z.string().uuid().parse(res.locals.organizationId));const rows=[ ["Active employees","",String(s.employees)],["Customers","",String(s.customers)],["Products","",String(s.products)],...s.sales.map(v=>["Sales total",v.currency,v._sum.total?.toFixed(2)??"0.00"]),...s.finance.map(v=>[v.kind,v.currency,v._sum.amount?.toFixed(2)??"0.00"]) ];
 res.setHeader("Content-Disposition",`attachment; filename="nero-summary.${format}"`);if(format==="csv"){res.type("text/csv").send(["metric,currency,value",...rows.map(r=>r.join(","))].join("\r\n"));}else{res.type("application/pdf").send(pdf(["NERO BUSINESS - Summary",...rows.map(r=>r.join("  "))]));}
});
