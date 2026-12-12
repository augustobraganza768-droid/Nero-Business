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
    const fields = {sku:"TEST-1",name:"Test product",price:"12.50",cost:"5.00",currency:"ARS"};
    await request(`${x}/products`,401);
    await request(`${x}/products`,403,b.token);
    const product = await request(`${x}/products`,201,a.token,"POST",fields);
    assert.equal((await request(`${y}/products`,200,b.token)).total,0);
    await request(`${y}/products/${product.id}`,404,b.token,"PATCH",{name:"Denied"});
    const adjustment = `${x}/products/${product.id}/adjustments`;
    await request(adjustment,201,a.token,"POST",{quantity:10,reason:"Initial stock"});
    await request(adjustment,201,a.token,"POST",{quantity:-2,reason:"Adjustment"});
    await request(adjustment,409,a.token,"POST",{quantity:-9,reason:"Insufficient"});
    await request(`${y}/products/${product.id}/adjustments`,409,b.token,"POST",{quantity:1,reason:"Denied"});
    const sale = {currency:"ARS",lines:[{productId:product.id,quantity:3}]};
    await request(`${y}/sales`,409,b.token,"POST",sale);
    await request(`${x}/sales`,409,a.token,"POST",{...sale,currency:"USD"});
    await request(`${x}/sales`,409,a.token,"POST",{...sale,lines:[{productId:product.id,quantity:9}]});
    const result = await request(`${x}/sales`,201,a.token,"POST",sale);
    assert.equal(Number(result.total),37.5);
    assert.equal((await request(`${x}/products`,200,a.token)).items[0].stock,5);
    assert.equal((await request(`${x}/sales`,200,a.token)).total,1);
    assert.equal((await request(`${y}/sales`,200,b.token)).total,0);
    assert.equal((await request(`${x}/products/${product.id}/movements`,200,a.token)).total,3);
    await request(`${x}/finance`,403,b.token);
    for (const entry of [{kind:"INCOME",currency:"ARS",amount:"100.25"},{kind:"EXPENSE",currency:"ARS",amount:"20.10"},{kind:"EXPENSE",currency:"USD",amount:"5.50"}]) {
      await request(`${x}/finance`,201,a.token,"POST",{...entry,description:"Test entry"});
    }
    await request(`${x}/finance`,400,a.token,"POST",{kind:"INCOME",currency:"ARS",amount:"0",description:"Invalid"});
    const balance = await request(`${x}/finance/balance`,200,a.token);
    assert.deepEqual(balance.items,[{currency:"ARS",income:"100.25",expense:"20.10",balance:"80.15"},{currency:"USD",income:"0.00",expense:"5.50",balance:"-5.50"}]);
    assert.equal((await request(`${y}/finance`,200,b.token)).total,0);
    assert.equal(passed,26);
  } finally {
    try {
      const orgs = await prisma.organization.findMany({where: {slug: {startsWith: `${prefix}-`}}, select: {id: true}});
      const ids = orgs.map(o => o.id);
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
  console.log(`${passed}/26 COMMERCIAL AND FINANCIAL CHECKS PASSED; CLEANUP COMPLETE`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
