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
    const unverified = await account(false);
    const limited = await account(true);
    const membership = await prisma.membership.create({data:{organizationId:orgA.id,userId:limited.id,status:"ACTIVE"}});
    const role = await prisma.role.findFirstOrThrow({where:{organizationId:orgA.id,name:"Manager"}});
    await prisma.membershipRole.create({data:{organizationId:orgA.id,membershipId:membership.id,roleId:role.id}});
    await request(`${x}/intelligence`,401);
    await request(`${x}/intelligence`,403,unverified.token);
    await request(`${x}/intelligence`,403,b.token);
    await request(`${x}/intelligence`,403,limited.token);
    const empty = await request(`${x}/intelligence`,200,a.token);
    assert.equal(empty.lowStockCount,0);
    assert.equal(empty.history.length,60);
    const product = await request(`${x}/products`,201,a.token,"POST",{sku:"TEST-1",name:"Test product",price:"12.50",cost:"5.00",currency:"ARS"});
    await request(`${x}/products/${product.id}/adjustments`,201,a.token,"POST",{quantity:7,reason:"Test stock"});
    await request(`${x}/sales`,201,a.token,"POST",{currency:"ARS",lines:[{productId:product.id,quantity:2}]});
    await request(`${x}/finance`,201,a.token,"POST",{kind:"INCOME",currency:"ARS",amount:"100.25",description:"Test income"});
    await request(`${x}/finance`,201,a.token,"POST",{kind:"EXPENSE",currency:"USD",amount:"5.50",description:"Test expense"});
    const result = await request(`${x}/intelligence`,200,a.token);
    assert.equal(result.lowStockCount,1);
    assert.equal(result.lowStock[0].id,product.id);
    assert.equal(result.lowStock[0].stock,5);
    assert.equal(result.balances.find((v:{currency:string})=>v.currency==="ARS").balance,"100.25");
    assert.equal(result.balances.find((v:{currency:string})=>v.currency==="ARS").sales30,"25.00");
    assert.equal(result.balances.find((v:{currency:string})=>v.currency==="USD").negative,true);
    assert.equal(result.balances.find((v:{currency:string})=>v.currency==="USD").balance,"-5.50");
    assert.equal(result.history.reduce((sum:number,v:{total:string})=>sum+Number(v.total),0),25);
    const isolated = await request(`${y}/intelligence`,200,b.token);
    assert.equal(isolated.lowStockCount,0);
    assert.ok(isolated.balances.every((v:{balance:string;sales30:string})=>v.balance==="0.00"&&v.sales30==="0.00"));
    await request(`${x}/products/${product.id}/adjustments`,201,a.token,"POST",{quantity:1,reason:"Resolve alert"});
    assert.equal((await request(`${x}/intelligence`,200,a.token)).lowStockCount,0);
    assert.equal(passed,16);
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
  console.log(`${passed}/16 INTELLIGENCE CHECKS PASSED; CLEANUP COMPLETE`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
