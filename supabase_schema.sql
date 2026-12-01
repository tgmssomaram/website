-- ==============================================================
-- TGMS Somaram | Comprehensive Supabase Database Schema
-- Production-Ready Schema for School Administration & Real-Time Sync
-- Run this script in your Supabase SQL Editor:
-- https://app.supabase.com/project/_/sql
-- ==============================================================

-- 1. Enable pgcrypto extension for UUID generation
create extension if not exists "pgcrypto";

-- Helper function for auto-updating timestamps
create or replace function public.handle_updated_at()
returns trigger as $$
begin
    new.updated_at = timezone('utc'::text, now());
    return new;
end;
$$ language plpgsql;

-- --------------------------------------------------------------
-- 2. School Profile / Master Configuration Table
-- --------------------------------------------------------------
create table if not exists public.school_profiles (
    id text primary key,
    profile_key text unique not null,
    values jsonb not null default '{}'::jsonb,
    revision integer not null default 1,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 3. Principal's Message & Press Notes Table
-- --------------------------------------------------------------
create table if not exists public.principal_messages (
    id uuid default gen_random_uuid() primary key,
    title text not null default 'Principal’s Message',
    telugu_title text default 'ప్రిన్సిపాల్ సందేశం',
    message text not null,
    telugu_message text,
    important_title text default 'Principal Important Message',
    important_text text,
    image_url text,
    image_caption text,
    links jsonb default '[]'::jsonb,
    is_active boolean not null default true,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 4. Student Enrolment & School Strength Table
-- --------------------------------------------------------------
create table if not exists public.student_strength (
    id uuid default gen_random_uuid() primary key,
    academic_year text not null default '2026–27',
    group_type text not null, -- 'high_school', 'intermediate_1', 'intermediate_2', 'sections'
    class_name text not null, -- 'VI', 'VII', 'VIII', 'IX', 'X', 'MPC', 'BiPC', 'CEC', 'ACE'
    boys integer not null default 0 check (boys >= 0),
    girls integer not null default 0 check (girls >= 0),
    order_index integer not null default 0,
    is_active boolean not null default true,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 5. Campus & School Photo Gallery Table
-- --------------------------------------------------------------
create table if not exists public.gallery_items (
    id uuid default gen_random_uuid() primary key,
    title text not null,
    image_url text not null,
    category text not null default 'Campus Gallery', -- 'Campus Gallery', 'School Photo Gallery', 'Achievements', 'Events', 'Sports'
    gallery_type text not null default 'campus',     -- 'campus' vs 'school'
    caption text,
    order_index integer not null default 0,
    is_active boolean not null default true,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 6. Faculty Members Table
-- --------------------------------------------------------------
create table if not exists public.faculty (
    id uuid default gen_random_uuid() primary key,
    name text not null,
    category text not null default 'teaching',
    designation text,
    subject text,
    qualification text,
    photo_url text,
    order_index integer not null default 0,
    is_active boolean not null default true,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Safe idempotent column migration for existing faculty table
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'public' 
          AND table_name = 'faculty' 
          AND column_name = 'category'
    ) THEN
        ALTER TABLE public.faculty ADD COLUMN category text NOT NULL DEFAULT 'teaching';
    END IF;
END $$;

-- --------------------------------------------------------------
-- 7. Flash News & Notices Table
-- --------------------------------------------------------------
create table if not exists public.notices (
    id uuid default gen_random_uuid() primary key,
    title text not null,
    detail text,
    date text not null default to_char(current_date, 'YYYY-MM-DD'),
    is_active boolean not null default true,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 8. Alumni Records Table
-- --------------------------------------------------------------
create table if not exists public.alumni (
    id uuid default gen_random_uuid() primary key,
    name text not null,
    batch text,
    achievement text,
    photo_url text,
    approved boolean not null default true,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 9. Inquiries & Feedback Table
-- --------------------------------------------------------------
create table if not exists public.feedback (
    id uuid default gen_random_uuid() primary key,
    request_id text,
    name text,
    role text,
    contact text,
    message text,
    website text,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 10. Admin Users Table
-- --------------------------------------------------------------
create table if not exists public.admin_users (
    id uuid default gen_random_uuid() primary key,
    email text unique not null,
    password_hash text not null,
    role text not null default 'admin',
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- --------------------------------------------------------------
-- 11. Schema Migrations: Ensure All Columns Exist on Pre-existing Tables
-- (Guarantees backward compatibility if tables were created previously)
-- --------------------------------------------------------------
alter table public.school_profiles add column if not exists profile_key text;
alter table public.school_profiles add column if not exists "values" jsonb not null default '{}'::jsonb;
alter table public.school_profiles add column if not exists revision integer not null default 1;
alter table public.school_profiles add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;
alter table public.school_profiles add column if not exists updated_at timestamp with time zone default timezone('utc'::text, now()) not null;

alter table public.principal_messages add column if not exists title text not null default 'Principal’s Message';
alter table public.principal_messages add column if not exists telugu_title text default 'ప్రిన్సిపాల్ సందేశం';
alter table public.principal_messages add column if not exists message text default '';
alter table public.principal_messages add column if not exists telugu_message text;
alter table public.principal_messages add column if not exists important_title text default 'Principal Important Message';
alter table public.principal_messages add column if not exists important_text text;
alter table public.principal_messages add column if not exists image_url text;
alter table public.principal_messages add column if not exists image_caption text;
alter table public.principal_messages add column if not exists links jsonb default '[]'::jsonb;
alter table public.principal_messages add column if not exists is_active boolean not null default true;
alter table public.principal_messages add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;
alter table public.principal_messages add column if not exists updated_at timestamp with time zone default timezone('utc'::text, now()) not null;

alter table public.student_strength add column if not exists academic_year text not null default '2026–27';
alter table public.student_strength add column if not exists group_type text default 'high_school';
alter table public.student_strength add column if not exists class_name text default '';
alter table public.student_strength add column if not exists boys integer not null default 0;
alter table public.student_strength add column if not exists girls integer not null default 0;
alter table public.student_strength add column if not exists order_index integer not null default 0;
alter table public.student_strength add column if not exists is_active boolean not null default true;
alter table public.student_strength add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;
alter table public.student_strength add column if not exists updated_at timestamp with time zone default timezone('utc'::text, now()) not null;

alter table public.gallery_items add column if not exists title text;
alter table public.gallery_items add column if not exists image_url text;
alter table public.gallery_items add column if not exists category text not null default 'Campus Gallery';
alter table public.gallery_items add column if not exists caption text;
alter table public.gallery_items add column if not exists order_index integer not null default 0;
alter table public.gallery_items add column if not exists is_active boolean not null default true;
alter table public.gallery_items add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;
alter table public.gallery_items add column if not exists updated_at timestamp with time zone default timezone('utc'::text, now()) not null;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' 
    AND table_name = 'gallery_items' 
    AND column_name = 'gallery_type'
  ) THEN
    ALTER TABLE public.gallery_items ADD COLUMN gallery_type text NOT NULL DEFAULT 'campus';
  END IF;
  EXECUTE 'UPDATE public.gallery_items SET gallery_type = ''campus'' WHERE gallery_type IS NULL';
END $$;

alter table public.faculty add column if not exists name text;
alter table public.faculty add column if not exists designation text;
alter table public.faculty add column if not exists subject text;
alter table public.faculty add column if not exists qualification text;
alter table public.faculty add column if not exists photo_url text;
alter table public.faculty add column if not exists order_index integer not null default 0;
alter table public.faculty add column if not exists is_active boolean not null default true;
alter table public.faculty add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;
alter table public.faculty add column if not exists updated_at timestamp with time zone default timezone('utc'::text, now()) not null;

alter table public.notices add column if not exists title text;
alter table public.notices add column if not exists detail text;
alter table public.notices add column if not exists date text not null default to_char(current_date, 'YYYY-MM-DD');
alter table public.notices add column if not exists is_active boolean not null default true;
alter table public.notices add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;
alter table public.notices add column if not exists updated_at timestamp with time zone default timezone('utc'::text, now()) not null;

alter table public.alumni add column if not exists name text;
alter table public.alumni add column if not exists batch text;
alter table public.alumni add column if not exists achievement text;
alter table public.alumni add column if not exists photo_url text;
alter table public.alumni add column if not exists approved boolean not null default true;
alter table public.alumni add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;
alter table public.alumni add column if not exists updated_at timestamp with time zone default timezone('utc'::text, now()) not null;

alter table public.feedback add column if not exists request_id text;
alter table public.feedback add column if not exists name text;
alter table public.feedback add column if not exists role text;
alter table public.feedback add column if not exists contact text;
alter table public.feedback add column if not exists message text;
alter table public.feedback add column if not exists website text;
alter table public.feedback add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;

alter table public.admin_users add column if not exists email text;
alter table public.admin_users add column if not exists password_hash text;
alter table public.admin_users add column if not exists role text not null default 'admin';
alter table public.admin_users add column if not exists created_at timestamp with time zone default timezone('utc'::text, now()) not null;

-- --------------------------------------------------------------
-- 12. Automatic Updated At Triggers
-- --------------------------------------------------------------
drop trigger if exists set_school_profiles_updated_at on public.school_profiles;
create trigger set_school_profiles_updated_at before update on public.school_profiles for each row execute procedure public.handle_updated_at();

drop trigger if exists set_principal_messages_updated_at on public.principal_messages;
create trigger set_principal_messages_updated_at before update on public.principal_messages for each row execute procedure public.handle_updated_at();

drop trigger if exists set_student_strength_updated_at on public.student_strength;
create trigger set_student_strength_updated_at before update on public.student_strength for each row execute procedure public.handle_updated_at();

drop trigger if exists set_gallery_items_updated_at on public.gallery_items;
create trigger set_gallery_items_updated_at before update on public.gallery_items for each row execute procedure public.handle_updated_at();

drop trigger if exists set_faculty_updated_at on public.faculty;
create trigger set_faculty_updated_at before update on public.faculty for each row execute procedure public.handle_updated_at();

drop trigger if exists set_notices_updated_at on public.notices;
create trigger set_notices_updated_at before update on public.notices for each row execute procedure public.handle_updated_at();

drop trigger if exists set_alumni_updated_at on public.alumni;
create trigger set_alumni_updated_at before update on public.alumni for each row execute procedure public.handle_updated_at();

-- --------------------------------------------------------------
-- Row Level Security (RLS) Configuration
-- Optimized for Zero Linter Warnings (InitPlan & Single Permissive Policy)
-- --------------------------------------------------------------
alter table public.school_profiles enable row level security;
alter table public.principal_messages enable row level security;
alter table public.student_strength enable row level security;
alter table public.gallery_items enable row level security;
alter table public.faculty enable row level security;
alter table public.notices enable row level security;
alter table public.alumni enable row level security;
alter table public.feedback enable row level security;
alter table public.admin_users enable row level security;

-- Policies: after running this file, run supabase_security_fix.sql to create them.

-- --------------------------------------------------------------
-- Indexes for Performance
-- --------------------------------------------------------------
DO $$
BEGIN
  EXECUTE 'CREATE INDEX IF NOT EXISTS idx_gallery_type_active ON public.gallery_items (gallery_type, is_active)';
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
create index if not exists idx_gallery_category on public.gallery_items (category);
create index if not exists idx_student_strength_year on public.student_strength (academic_year, group_type);
create index if not exists idx_faculty_order on public.faculty (order_index);
create index if not exists idx_notices_date on public.notices (date desc);

-- --------------------------------------------------------------
-- Seed Default Data for TGMS Somaram
-- --------------------------------------------------------------

-- Seed Principal Message
insert into public.principal_messages (title, telugu_title, message, telugu_message, important_title, important_text, image_url, image_caption)
values (
    'Principal’s Message',
    'ప్రిన్సిపాల్ సందేశం',
    'Welcome to Telangana Model School & Junior College, Somaram. Our institution is dedicated to nurturing young minds with high-quality English medium education, modern scientific inquiry, and strong ethical values. With modern laboratories, digital classrooms, and 100% free education provided by the Government of Telangana, we empower every student to achieve excellence.',
    'సోమారం తెలంగాణ మోడల్ స్కూల్ & జూనియర్ కళాశాలకు స్వాగతం. నాణ్యమైన ఆంగ్ల మాధ్యమ విద్య, నైతిక విలువలు, శాస్త్రీయ దృక్పథాన్ని పెంపొందించడమే మా లక్ష్యం. అత్యాధునిక ప్రయోగశాలలు, డిజిటల్ తరగతులు మరియు రాష్ట్ర ప్రభుత్వ 100% ఉచిత విద్యా సదుపాయాలతో విద్యార్థులను భావి భారత పౌరులుగా తీర్చిదిద్దుతున్నాము.',
    'Principal FAC · Dr. Bandari Sampath Kumar',
    'Admissions for Classes VI to XII are conducted through the state CGG entrance portal. Textbooks, uniforms, and mid-day meals are 100% free.',
    'images/parents-meeting.jpg',
    'Dr. Bandari Sampath Kumar, Principal FAC addressing parents and students.'
) on conflict do nothing;

-- Seed Student Strength
insert into public.student_strength (academic_year, group_type, class_name, boys, girls, order_index) values
    ('2026–27', 'high_school', 'VI', 48, 33, 1),
    ('2026–27', 'high_school', 'VII', 55, 21, 2),
    ('2026–27', 'high_school', 'VIII', 63, 34, 3),
    ('2026–27', 'high_school', 'IX', 51, 46, 4),
    ('2026–27', 'high_school', 'X', 55, 39, 5),
    ('2026–27', 'intermediate_1', 'MPC', 18, 28, 6),
    ('2026–27', 'intermediate_1', 'BiPC', 4, 37, 7),
    ('2026–27', 'intermediate_1', 'CEC', 15, 16, 8),
    ('2026–27', 'intermediate_1', 'ACE', 7, 10, 9),
    ('2026–27', 'intermediate_2', 'MPC', 16, 33, 10),
    ('2026–27', 'intermediate_2', 'BiPC', 0, 39, 11),
    ('2026–27', 'intermediate_2', 'CEC', 15, 11, 12)
on conflict do nothing;

-- No admin account is seeded. Admin credentials come from server environment variables.
