-- Applied through the Qoder Sites reviewed migration flow (restricted DDL).
-- function_backend model keeps RLS private; the Function accesses the database directly.
create table app.inquiries (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  phone text not null,
  email text,
  service text,
  message text,
  source_page text,
  utm_source text
);

create table app.subscribers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null unique,
  source_page text
);
