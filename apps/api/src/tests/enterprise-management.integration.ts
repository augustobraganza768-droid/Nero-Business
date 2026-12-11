import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { app } from "../app.js";
import { env } from "../config/env.js";
import { prisma, connectDatabase, disconnectDatabase } from "../config/database.js";
import { createSession } from "../modules/auth/session.service.js";

async function main() {
  assert.equal(env.NODE_ENV, "development");
  const prefix = `test-${randomUUID()}`;
  const users: string[] = [];
  const server = app.listen(0, "127.0.0.1");
  let passed = 0;
  try {
    await new Promise<void>((resolve, reject) => { server.once("listening", resolve); server.once("error", reject); });
    await connectDatabase();
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/organizations`;
    async function account(verified: boolean) {
      const user = await prisma.user.create({data: {email: `${prefix}-${users.length}@example.test`, firstName: "Test", lastName: "Business", emailVerifiedAt: verified ? new Date() : null}});
      users.push(user.id);
      return {id: user.id, token: (await createSession({userId: user.id})).accessToken};
    }
    async function request(path: string, status: number, token?: string, method = "GET", body?: unknown) {
      const response = await fetch(base + path, {method, headers: {Origin: "http://localhost:5173", "X-Nero-CSRF": "1", "Content-Type": "application/json", ...(token ? {Authorization: `Bearer ${token}`} : {})}, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000)});
      const payload = response.status === 204 ? null : await response.json();
      assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(payload)}`);
      console.log(`PASS ${++passed}: ${method} ${path} -> ${status}`);
      return payload?.data;
    }
    const a = await account(true), b = await account(true);
    const orgA = await request("", 201, a.token, "POST", {name:"Commercial A",slug:`${prefix}-a`});
    const orgB = await request("", 201, b.token, "POST", {name:"Commercial B",slug:`${prefix}-b`});
    const x = `/${orgA.id}`, y = `/${orgB.id}`;
    const fields = {name:"Test employee",department:"Operations",position:"Analyst"};
    await request(`${x}/employees`,401);
    await request(`${x}/employees`,403,b.token);
    const employee = await request(`${x}/employees`,201,a.token,"POST",fields);
    assert.equal((await request(`${x}/employees`,200,a.token)).total,1);
    assert.equal((await request(`${y}/employees`,200,b.token)).total,0);
    await request(`${y}/employees/${employee.id}`,404,b.token,"PATCH",{name:"Denied"});
    await request(`${x}/employees/${employee.id}`,200,a.token,"PATCH",{position:"Manager"});
    await request(`${x}/employees/${employee.id}/deactivate`,200,a.token,"POST");
    assert.equal((await request(`${x}/employees`,200,a.token)).items[0].active,false);
    await request(`${x}/employees/${employee.id}/deactivate`,404,a.token,"POST");
    await request(`${x}/employees`,400,a.token,"POST",{name:"Invalid"});
    const n = await request(`${x}/notifications`,201,a.token,"POST",{title:"Test",message:"Test message"});
    assert.equal((await request(`${x}/notifications`,200,a.token)).total,1);
    assert.equal((await request(`${y}/notifications`,200,b.token)).total,0);
    await request(`${y}/notifications/${n.id}/read`,404,b.token,"POST");
    await request(`${x}/notifications/${n.id}/read`,200,a.token,"POST");
    assert.ok((await request(`${x}/notifications`,200,a.token)).items[0].readAt);
    assert.equal((await request(`${x}/settings`,200,a.token)).currency,"ARS");
    await request(`${x}/settings`,200,a.token,"PATCH",{currency:"USD",language:"en"});
    assert.equal((await request(`${x}/settings`,200,a.token)).currency,"USD");
    assert.equal((await request(`${y}/settings`,200,b.token)).currency,"ARS");
    await request(`${x}/settings`,400,a.token,"PATCH",{timezone:"Invalid/Zone"});
    const audit = await request(`${x}/audit`,200,a.token);
    assert.equal(audit.total,6);
    assert.equal((await request(`${y}/audit`,200,b.token)).total,0);
    await request(`${x}/audit`,403,b.token);
    assert.equal((await request(`${x}/reports`,200,a.token)).employees,0);
    await request(`${x}/reports`,403,b.token);
    for (const format of ["csv","pdf"]) {
      const response = await fetch(`${base}${x}/reports/export?format=${format}`,{headers:{Authorization:`Bearer ${a.token}`},signal:AbortSignal.timeout(15000)});
      assert.equal(response.status,200);
      assert.ok(response.headers.get("content-type")?.includes(format === "csv" ? "text/csv" : "application/pdf"));
      const content = await response.text();
      assert.ok(content.startsWith(format === "csv" ? "metric,currency,value" : "%PDF-1.4"));
      console.log(`PASS ${++passed}: export ${format}`);
    }
    await request(`${x}/reports/export?format=invalid`,400,a.token);
    assert.equal(passed,32);
  } finally {
    try {
      const orgs = await prisma.organization.findMany({where: {slug: {startsWith: `${prefix}-`}}, select: {id: true}});
      const ids = orgs.map(o => o.id);
      await prisma.auditEvent.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.businessNotification.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.businessSettings.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.employee.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.saleLine.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.stockMovement.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.sale.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.product.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.financialEntry.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.membershipRole.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.membership.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.role.deleteMany({where:{organizationId:{in:ids}}});
      await prisma.customer.deleteMany({where: {organizationId: {in: ids}}});
      await prisma.supplier.deleteMany({where: {organizationId: {in: ids}}});
      await prisma.organization.deleteMany({where: {id: {in: ids}}});
      await prisma.user.deleteMany({where: {id: {in: users}}});
    } finally {
      server.close();
      await disconnectDatabase();
    }
  }
  console.log(`${passed}/32 ENTERPRISE MANAGEMENT CHECKS PASSED; CLEANUP COMPLETE`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
