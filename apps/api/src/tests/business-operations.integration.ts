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
    const a = await account(true), b = await account(true), unverified = await account(false);
    await request("", 401);
    await request("", 403, unverified.token);
    const orgA = await request("", 201, a.token, "POST", {name: "Test A", slug: `${prefix}-a`});
    const orgB = await request("", 201, b.token, "POST", {name: "Test B", slug: `${prefix}-b`});
    const pa = `/${orgA.id}`, pb = `/${orgB.id}`;
    const list = await request("", 200, a.token);
    assert.deepEqual(list.items.map((item: {id: string}) => item.id), [orgA.id]);
    await request(pa, 200, a.token);
    await request(pa, 403, b.token);
    await request(pa, 200, a.token, "PATCH", {name: "Updated A"});
    await prisma.membership.create({data: {organizationId: orgA.id, userId: b.id, status: "ACTIVE"}});
    for (const module of ["customers", "suppliers"]) {
      const x = `${pa}/${module}`, y = `${pb}/${module}`;
      await request(x, 403, b.token);
      await request(x, 403, b.token, "POST", {name: "Denied"});
      const record = await request(x, 201, a.token, "POST", {name: "Test record"});
      const listA = await request(x, 200, a.token);
      assert.equal(listA.total, 1);
      const listB = await request(y, 200, b.token);
      assert.equal(listB.total, 0);
      await request(`${y}/${record.id}`, 404, b.token);
      await request(`${y}/${record.id}`, 404, b.token, "PATCH", {name: "Denied"});
      await request(`${y}/${record.id}`, 404, b.token, "DELETE");
      await request(`${x}/${record.id}`, 200, a.token);
      await request(`${x}/${record.id}`, 200, a.token, "PATCH", {name: "Updated"});
      await request(`${x}/${record.id}`, 204, a.token, "DELETE");
      await request(`${x}/${record.id}`, 404, a.token);
      assert.equal((await request(x, 200, a.token)).total, 0);
    }
    console.log(`\n${passed}/34 BUSINESS OPERATIONS CHECKS PASSED`);
  } finally {
    try {
      const orgs = await prisma.organization.findMany({where: {slug: {startsWith: `${prefix}-`}}, select: {id: true}});
      const ids = orgs.map(o => o.id);
      await prisma.customer.deleteMany({where: {organizationId: {in: ids}}});

      await prisma.supplier.deleteMany({where: {organizationId: {in: ids}}});
      await prisma.membershipRole.deleteMany({
  where: { organizationId: { in: ids } },
});

await prisma.membership.deleteMany({
  where: { organizationId: { in: ids } },
});

await prisma.role.deleteMany({
  where: { organizationId: { in: ids } },
});
      await prisma.organization.deleteMany({where: {id: {in: ids}}});
      await prisma.user.deleteMany({where: {id: {in: users}}});
    } finally {
      server.close();
      await disconnectDatabase();
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
