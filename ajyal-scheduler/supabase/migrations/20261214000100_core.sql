-- =====================================================================
-- جدول أجيال المواهب — 0001: الأساس (المدارس، السنوات، المستخدمون، الأدوار)
-- =====================================================================

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create schema if not exists app;
grant usage on schema app to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- updated_at تلقائي
-- ---------------------------------------------------------------------
create or replace function app.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- المدارس
-- ---------------------------------------------------------------------
create table public.schools (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  short_name  text,
  logo_path   text,
  -- الترويسة والتذييل والتوقيع: header_logos[], footer_slogan, principal_title, principal_name ...
  branding    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- الأدوار والمستخدمون
-- ---------------------------------------------------------------------
create table public.roles (
  code        text primary key check (code in ('admin','scheduler','viewer')),
  name        text not null,
  description text
);

insert into public.roles (code, name, description) values
  ('admin',     'مدير النظام',    'تحكم كامل: المستخدمون، الإعدادات، إنشاء الجداول واعتمادها'),
  ('scheduler', 'مسؤول الجدولة', 'إدخال البيانات، القيود، إنشاء الجداول وتعديلها، التصدير'),
  ('viewer',    'مشاهد',          'عرض الجداول المعتمدة وطباعتها فقط');

create table public.user_profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  school_id   uuid not null references public.schools(id) on delete cascade,
  role_code   text not null default 'viewer' references public.roles(code),
  full_name   text not null default '',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.user_profiles (school_id);

-- صلاحيات دقيقة إضافية تتجاوز الدور (منح أو سحب)
create table public.user_permissions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.user_profiles(id) on delete cascade,
  permission  text not null check (permission in (
                 'schedule.approve','schedule.override_hard','data.import',
                 'data.write','reports.export','users.manage')),
  granted     boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (user_id, permission)
);

-- ---------------------------------------------------------------------
-- دوال الهوية والصلاحيات (security definer لتجنب تكرار RLS)
-- ---------------------------------------------------------------------
create or replace function app.current_school_id() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.user_profiles where id = auth.uid() and is_active
$$;

create or replace function app.current_role_code() returns text
language sql stable security definer set search_path = public as $$
  select role_code from public.user_profiles where id = auth.uid() and is_active
$$;

create or replace function app.has_role(variadic codes text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(app.current_role_code() = any(codes), false)
$$;

-- صلاحية = افتراض الدور، مع إمكانية منح/سحب صريح من user_permissions
create or replace function app.can(perm text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select granted from public.user_permissions
       where user_id = auth.uid() and permission = perm),
    case app.current_role_code()
      when 'admin' then true
      when 'scheduler' then perm in ('data.write','data.import','reports.export')
      else false
    end)
$$;

-- يُستخدم كقيمة افتراضية لعمود school_id في كل جدول
create or replace function app.default_school_id() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(app.current_school_id(),
                  (select id from public.schools order by created_at limit 1))
$$;

grant execute on all functions in schema app to anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- السنوات والفصول الدراسية
-- ---------------------------------------------------------------------
create table public.academic_years (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  name        text not null,                 -- مثال: 1448هـ
  starts_on   date,
  ends_on     date,
  is_current  boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (school_id, name)
);
create unique index academic_years_one_current
  on public.academic_years (school_id) where is_current;

create table public.academic_terms (
  id                uuid primary key default gen_random_uuid(),
  school_id         uuid not null default app.default_school_id() references public.schools(id) on delete cascade,
  academic_year_id  uuid not null references public.academic_years(id) on delete cascade,
  name              text not null,           -- الفصل الدراسي الأول
  sort_order        smallint not null default 1,
  starts_on         date,
  ends_on           date,
  created_at        timestamptz not null default now(),
  unique (academic_year_id, name)
);

create trigger t_touch before update on public.schools        for each row execute function app.touch_updated_at();
create trigger t_touch before update on public.user_profiles  for each row execute function app.touch_updated_at();
create trigger t_touch before update on public.academic_years for each row execute function app.touch_updated_at();

-- ---------------------------------------------------------------------
-- إنشاء ملف المستخدم تلقائيًا عند التسجيل (أول مستخدم في المدرسة = مدير)
-- ---------------------------------------------------------------------
create or replace function app.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_school uuid;
  v_role   text;
begin
  select id into v_school from public.schools order by created_at limit 1;
  if v_school is null then
    insert into public.schools (name) values ('مدارس أجيال المواهب') returning id into v_school;
  end if;
  v_role := case when exists (select 1 from public.user_profiles where school_id = v_school)
                 then 'viewer' else 'admin' end;
  insert into public.user_profiles (id, school_id, role_code, full_name)
  values (new.id, v_school, v_role,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.handle_new_user();
