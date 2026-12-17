-- EngControlling: základní schéma
-- Každá firma (org) má svá data oddělená. Přístup hlídá Row Level Security.
-- Role: owner (majitel), manager (vidí a spravuje vše kromě členů), employee (jen vlastní výkazy).


-- ---------------------------------------------------------------- firmy a členové
create table public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  levy_pct numeric(5,2) not null default 33.8,          -- odvody zaměstnavatele
  target_util_pct numeric(5,2) not null default 75,      -- cílové vytížení výkonných
  currency text not null default 'CZK',
  created_at timestamptz not null default now()
);

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null,
  job_title text,
  kind text not null default 'billable' check (kind in ('billable','admin')),
  contract text not null default 'HPP' check (contract in ('HPP','OSVC','DPP')),
  discipline_id uuid,
  week_hours numeric(5,2) not null default 40,
  salary numeric(12,2) not null default 0,        -- hrubá mzda měsíčně (HPP)
  benefits numeric(12,2) not null default 0,      -- další měsíční náklady
  hour_cost numeric(10,2) not null default 0,     -- náklad/h (OSVČ, DPP)
  bill_rate numeric(10,2) not null default 0,     -- prodejní sazba
  start_date date,
  end_date date,
  active boolean not null default true,
  ext_id text,
  created_at timestamptz not null default now()
);
create index on public.employees(org_id);

create table public.memberships (
  org_id uuid not null references public.orgs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager','employee')),
  employee_id uuid references public.employees(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index on public.memberships(user_id);

-- ---------------------------------------------------------------- číselníky
create table public.disciplines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null,
  sort int not null default 0,
  unique (org_id, name)
);
alter table public.employees add constraint employees_discipline_fk
  foreign key (discipline_id) references public.disciplines(id) on delete set null;

create table public.cost_categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  name text not null,
  sort int not null default 0,
  unique (org_id, name)
);

-- ---------------------------------------------------------------- projekty
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  code text not null,
  name text not null,
  client_name text,
  pm_id uuid references public.employees(id) on delete set null,
  type text not null default 'fixed' check (type in ('fixed','tm','internal')),
  is_absence boolean not null default false,       -- interní: dovolená, nemoc
  value numeric(14,2) not null default 0,          -- cena zakázky bez DPH
  rate numeric(10,2) not null default 0,           -- sazba pro klienta (T&M)
  billing text not null default 'milestones' check (billing in ('milestones','monthly')),
  status text not null default 'run' check (status in ('offer','run','hold','done')),
  progress_pct numeric(5,2) not null default 0,    -- % hotovo podle PM
  start_date date,
  end_date date,
  ext_id text,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);
create index on public.projects(org_id);

create table public.project_budgets (
  project_id uuid not null references public.projects(id) on delete cascade,
  discipline_id uuid not null references public.disciplines(id) on delete cascade,
  org_id uuid not null references public.orgs(id) on delete cascade,
  hours numeric(10,2) not null default 0,
  primary key (project_id, discipline_id)
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  number text not null,
  amount numeric(14,2) not null,
  issue_date date not null,
  due_date date,
  paid_date date,
  period date,                                     -- u měsíční fakturace: první den měsíce
  created_at timestamptz not null default now()
);
create index on public.invoices(org_id);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  amount numeric(14,2) not null default 0,
  due_date date,
  invoice_id uuid references public.invoices(id) on delete set null,
  sort int not null default 0
);
create index on public.milestones(project_id);

-- ---------------------------------------------------------------- hodiny, náklady, plán
create table public.time_entries (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  discipline_id uuid references public.disciplines(id) on delete set null,
  work_date date not null,
  hours numeric(5,2) not null check (hours > 0 and hours <= 24),
  note text,
  source text not null default 'manual' check (source in ('manual','import','api')),
  ext_id text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.time_entries(org_id, work_date);
create index on public.time_entries(employee_id, work_date);
create unique index time_entries_ext on public.time_entries(org_id, ext_id) where ext_id is not null;

create table public.costs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  category_id uuid references public.cost_categories(id) on delete set null,
  supplier text,
  amount numeric(14,2) not null,                   -- bez DPH
  start_date date not null,
  recurrence text not null default 'none' check (recurrence in ('none','month','year')),
  end_date date,
  project_id uuid references public.projects(id) on delete set null,  -- null = režie
  note text,
  created_at timestamptz not null default now()
);
create index on public.costs(org_id);

create table public.allocations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  hours numeric(7,2) not null check (hours >= 0),
  unique (employee_id, project_id, month)
);
create index on public.allocations(org_id, month);

-- ---------------------------------------------------------------- pomocné funkce pro RLS
create or replace function public.org_role(p_org uuid)
returns text language sql stable security definer set search_path = public as $$
  select role from public.memberships where org_id = p_org and user_id = auth.uid()
$$;

create or replace function public.is_manager(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.org_role(p_org) in ('owner','manager'), false)
$$;

create or replace function public.is_member(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.org_role(p_org) is not null
$$;

create or replace function public.my_employee_id(p_org uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select employee_id from public.memberships where org_id = p_org and user_id = auth.uid()
$$;

-- ---------------------------------------------------------------- RLS
alter table public.orgs enable row level security;
alter table public.memberships enable row level security;
alter table public.employees enable row level security;
alter table public.disciplines enable row level security;
alter table public.cost_categories enable row level security;
alter table public.projects enable row level security;
alter table public.project_budgets enable row level security;
alter table public.invoices enable row level security;
alter table public.milestones enable row level security;
alter table public.time_entries enable row level security;
alter table public.costs enable row level security;
alter table public.allocations enable row level security;

create policy orgs_select on public.orgs for select using (public.is_member(id));
create policy orgs_update on public.orgs for update using (public.org_role(id) = 'owner');

create policy memb_select on public.memberships for select
  using (user_id = auth.uid() or public.is_manager(org_id));
create policy memb_write on public.memberships for all
  using (public.org_role(org_id) = 'owner') with check (public.org_role(org_id) = 'owner');

-- Číselníky disciplín vidí všichni členové, spravují manažeři.
create policy disc_select on public.disciplines for select using (public.is_member(org_id));
create policy disc_write on public.disciplines for all
  using (public.is_manager(org_id)) with check (public.is_manager(org_id));

-- Tabulky, které vidí a spravují jen majitel a manažeři (mzdy, ceny, náklady, faktury).
do $$
declare t text;
begin
  foreach t in array array['employees','cost_categories','projects','project_budgets','invoices','milestones','costs','allocations'] loop
    execute format('create policy %1$s_mgr on public.%1$s for all using (public.is_manager(org_id)) with check (public.is_manager(org_id))', t);
  end loop;
end $$;

-- Výkazy: manažeři vše, zaměstnanec jen své vlastní řádky.
create policy te_mgr on public.time_entries for all
  using (public.is_manager(org_id)) with check (public.is_manager(org_id));
create policy te_own on public.time_entries for all
  using (employee_id = public.my_employee_id(org_id))
  with check (employee_id = public.my_employee_id(org_id) and source = 'manual');

-- Zaměstnanec potřebuje seznam projektů pro výkaz, ale bez cen a sazeb.
create or replace function public.timesheet_projects(p_org uuid)
returns table (id uuid, code text, name text, type text)
language sql stable security definer set search_path = public as $$
  select p.id, p.code, p.name, p.type from public.projects p
  where p.org_id = p_org and public.is_member(p_org) and p.status in ('run','hold')
  order by (p.type = 'internal'), p.code
$$;

-- ---------------------------------------------------------------- agregace pro přehledy
create view public.monthly_hours with (security_invoker = true) as
  select org_id, date_trunc('month', work_date)::date as month,
         employee_id, project_id, discipline_id, sum(hours)::numeric as hours
  from public.time_entries
  group by 1,2,3,4,5;

-- ---------------------------------------------------------------- založení firmy
create or replace function public.create_org(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_org uuid; i int := 0; n text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into orgs(name) values (p_name) returning id into v_org;
  insert into memberships(org_id, user_id, role) values (v_org, auth.uid(), 'owner');
  foreach n in array array['Strojní','Elektro','Stavební','Procesní','Potrubí (piping)','Projektové řízení','CAD / dokumentace'] loop
    i := i + 1; insert into disciplines(org_id, name, sort) values (v_org, n, i);
  end loop;
  i := 0;
  foreach n in array array['Software a licence','Hardware a IT','Školení a certifikace','Nájem a energie','Kancelář a provoz',
    'Účetnictví a právní služby','Pojištění','Auta a cestovné','Marketing a obchod','Subdodávky','Ostatní'] loop
    i := i + 1; insert into cost_categories(org_id, name, sort) values (v_org, n, i);
  end loop;
  insert into projects(org_id, code, name, type, is_absence, billing) values
    (v_org,'INT-REZ','Režie a administrativa','internal',false,'monthly'),
    (v_org,'INT-OBCH','Obchod a nabídky','internal',false,'monthly'),
    (v_org,'INT-SKOL','Školení (interní čas)','internal',false,'monthly'),
    (v_org,'INT-VYV','Interní vývoj a standardy','internal',false,'monthly'),
    (v_org,'INT-DOV','Dovolená a svátky','internal',true,'monthly'),
    (v_org,'INT-NEM','Nemoc a lékař','internal',true,'monthly');
  return v_org;
end $$;

revoke all on function public.create_org(text) from public, anon;
grant execute on function public.create_org(text) to authenticated;
