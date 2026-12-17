/**
 * Ověřuje přístupová práva (RLS) na skutečném Postgresu běžícím v paměti (PGlite).
 * Spuštění: npm test
 */
import { PGlite } from '@electric-sql/pglite'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

const U1 = '11111111-1111-1111-1111-111111111111' // majitel firmy A
const U2 = '22222222-2222-2222-2222-222222222222' // majitel firmy B
const U3 = '33333333-3333-3333-3333-333333333333' // zaměstnanec firmy A
const db = new PGlite()
let orgA = '', empOwn = '', empOther = '', proj = ''

async function as<T = Record<string, unknown>>(user: string, sql: string): Promise<T[]> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${user}',false);`)
  try { return (await db.query<T>(sql)).rows } finally { await db.exec('reset role') }
}

beforeAll(async () => {
  await db.exec(`
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
    create role authenticated; create role anon;
    grant usage on schema public to authenticated;`)
  const dir = join(__dirname, '..', 'migrations')
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'))
  await db.exec(`grant all on all tables in schema public to authenticated; insert into auth.users values ('${U1}'),('${U2}'),('${U3}');`)
  orgA = (await as<{ id: string }>(U1, `select public.create_org('Firma A') as id`))[0].id
  await as(U2, `select public.create_org('Firma B')`)
  empOwn = (await as<{ id: string }>(U1, `insert into employees(org_id,name,salary) values ('${orgA}','Pepa',50000) returning id`))[0].id
  empOther = (await as<{ id: string }>(U1, `insert into employees(org_id,name,salary) values ('${orgA}','Jana',60000) returning id`))[0].id
  await as(U1, `insert into memberships(org_id,user_id,role,employee_id) values ('${orgA}','${U3}','employee','${empOwn}')`)
  proj = (await as<{ id: string }>(U1, `select id from projects where org_id='${orgA}' limit 1`))[0].id
  await as(U1, `insert into time_entries(org_id,employee_id,project_id,work_date,hours) values ('${orgA}','${empOther}','${proj}','2026-12-01',8)`)
}, 60000)

describe('oddělení firem', () => {
  it('založení firmy vytvoří výchozí číselníky', async () => {
    expect(Number((await as<{ c: number }>(U1, 'select count(*) c from disciplines'))[0].c)).toBe(7)
    expect(Number((await as<{ c: number }>(U1, 'select count(*) c from projects'))[0].c)).toBe(6)
  })
  it('cizí firma nevidí nic', async () => {
    expect(Number((await as<{ c: number }>(U2, `select count(*) c from projects where org_id='${orgA}'`))[0].c)).toBe(0)
    expect(Number((await as<{ c: number }>(U2, `select count(*) c from employees where org_id='${orgA}'`))[0].c)).toBe(0)
    expect(Number((await as<{ c: number }>(U2, `select count(*) c from timesheet_projects('${orgA}')`))[0].c)).toBe(0)
  })
})

describe('role zaměstnanec', () => {
  it('nevidí mzdy ani ceny zakázek', async () => {
    expect(Number((await as<{ c: number }>(U3, 'select count(*) c from employees'))[0].c)).toBe(0)
    expect(Number((await as<{ c: number }>(U3, 'select count(*) c from projects'))[0].c)).toBe(0)
  })
  it('vidí seznam projektů pro výkaz bez cen', async () => {
    const rows = await as(U3, `select * from timesheet_projects('${orgA}')`)
    expect(rows.length).toBe(6)
    expect(Object.keys(rows[0])).toEqual(['id', 'code', 'name', 'type'])
  })
  it('zapisuje a vidí jen své hodiny', async () => {
    await as(U3, `insert into time_entries(org_id,employee_id,project_id,work_date,hours) values ('${orgA}','${empOwn}','${proj}','2026-12-02',6)`)
    const rows = await as<{ employee_id: string }>(U3, 'select employee_id from time_entries')
    expect(rows.map((r) => r.employee_id)).toEqual([empOwn])
    await expect(as(U3, `insert into time_entries(org_id,employee_id,project_id,work_date,hours) values ('${orgA}','${empOther}','${proj}','2026-12-02',6)`)).rejects.toThrow(/row-level security/)
  })
  it('nemůže měnit firmu ani členy', async () => {
    await as(U3, `update orgs set name='x'`)
    expect((await as<{ name: string }>(U1, 'select name from orgs'))[0].name).toBe('Firma A')
    await expect(as(U3, `insert into memberships(org_id,user_id,role) values ('${orgA}','${U2}','owner')`)).rejects.toThrow(/row-level security/)
  })
})
