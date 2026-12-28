# MIGRATION — ميزان الكلمة

كامل الـSQL اللي بيتشغّل على قاعدة البيانات مرة واحدة عند التجهيز.

**إضافة بحتة (additive only):** جدول جديد واحد ببادئة `mizan_`، فهارسه، وسياسات وصول خاصة بيه. مفيش أي `alter` أو `drop` على أي جدول أو policy موجود، ومفيش أي لمس لأي مشروع تاني.

```sql
create table if not exists public.mizan_promises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  person text not null check (char_length(person) between 1 and 80),
  promise text not null check (char_length(promise) between 1 and 300),
  due_on date,
  status text not null default 'open' check (status in ('open','kept','broken')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists mizan_promises_user_created_idx
  on public.mizan_promises (user_id, created_at desc);

alter table public.mizan_promises enable row level security;

create policy mizan_promises_select on public.mizan_promises
  for select to authenticated using (auth.uid() = user_id);

create policy mizan_promises_insert on public.mizan_promises
  for insert to authenticated with check (auth.uid() = user_id);

create policy mizan_promises_update on public.mizan_promises
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy mizan_promises_delete on public.mizan_promises
  for delete to authenticated using (auth.uid() = user_id);

-- صلاحيات الجدول لدور المستخدمين المسجلين (الـRLS لوحده مش كفاية)
grant select, insert, update, delete on public.mizan_promises to authenticated;
```

## إعدادات المصادقة

- رابط رجوع الموقع (redirect URL) مضاف لقائمة السماح في إعدادات المصادقة، وبدون تغيير Site URL.
- `Confirm email` مفعّل: الحساب الجديد بيتأكد من لينك الإيميل وبعدها بيدخل.

## التراجع

لو حصل تراجع مقصود، الترتيب ده بيمسح كل حاجة المشروع ضافها (اختياري، ومش متنفّذ):

```sql
drop table if exists public.mizan_promises;
```
