-- 0008: analytics functions (real aggregates over real records; no fake data)
--
-- Definitions
--   booked sales = total of every non-cancelled order placed in the range
--   revenue      = total of orders whose payment_status is 'paid' (COD becomes paid on delivery)
-- Executable by the service role only; the Next.js server checks the view_analytics / view_dashboard permission first.

create or replace function public.analytics_overview(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'revenue',          coalesce((select sum(total) from public.orders where placed_at >= p_from and placed_at < p_to and payment_status = 'paid'), 0),
    'booked_sales',     coalesce((select sum(total) from public.orders where placed_at >= p_from and placed_at < p_to and status <> 'cancelled'), 0),
    'orders',           (select count(*) from public.orders where placed_at >= p_from and placed_at < p_to),
    'pending_orders',   (select count(*) from public.orders where placed_at >= p_from and placed_at < p_to and status = 'pending'),
    'completed_orders', (select count(*) from public.orders where placed_at >= p_from and placed_at < p_to and status = 'delivered'),
    'cancelled_orders', (select count(*) from public.orders where placed_at >= p_from and placed_at < p_to and status = 'cancelled'),
    'new_customers',    (select count(*) from public.customers where created_at >= p_from and created_at < p_to),
    'total_customers',  (select count(*) from public.customers),
    'total_products',   (select count(*) from public.products where status <> 'archived'),
    'low_stock_variants', (select count(*) from public.product_variants v join public.products p on p.id = v.product_id
                            where v.is_active and p.status = 'published' and v.stock_quantity > 0 and v.stock_quantity <= v.low_stock_threshold),
    'out_of_stock_variants', (select count(*) from public.product_variants v join public.products p on p.id = v.product_id
                            where v.is_active and p.status = 'published' and v.stock_quantity = 0)
  );
$$;

create or replace function public.analytics_timeseries(p_from timestamptz, p_to timestamptz, p_bucket text default 'day', p_tz text default 'UTC')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bucket text := case when p_bucket = 'month' then 'month' else 'day' end;
  v_step interval := case when p_bucket = 'month' then interval '1 month' else interval '1 day' end;
  v_result jsonb;
begin
  with series as (
    select generate_series(
      date_trunc(v_bucket, p_from at time zone p_tz),
      date_trunc(v_bucket, (p_to - interval '1 second') at time zone p_tz),
      v_step
    ) as bucket
  ), agg as (
    select date_trunc(v_bucket, placed_at at time zone p_tz) as bucket,
           count(*) as orders,
           coalesce(sum(total) filter (where status <> 'cancelled'), 0) as booked_sales,
           coalesce(sum(total) filter (where payment_status = 'paid'), 0) as revenue
    from public.orders
    where placed_at >= p_from and placed_at < p_to
    group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'bucket', to_char(s.bucket, case when v_bucket = 'month' then 'YYYY-MM' else 'YYYY-MM-DD' end),
      'orders', coalesce(a.orders, 0),
      'booked_sales', coalesce(a.booked_sales, 0),
      'revenue', coalesce(a.revenue, 0)
    ) order by s.bucket), '[]'::jsonb)
  into v_result
  from series s left join agg a on a.bucket = s.bucket;
  return v_result;
end;
$$;

create or replace function public.analytics_sales_by_category(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_to_json(t) order by t.sales desc), '[]'::jsonb)
  from (
    select coalesce(c.name, 'Uncategorised') as category,
           sum(oi.line_total) as sales,
           sum(oi.quantity) as units
    from public.order_items oi
    join public.orders o on o.id = oi.order_id and o.status <> 'cancelled'
    left join public.products p on p.id = oi.product_id
    left join public.categories c on c.id = p.category_id
    where o.placed_at >= p_from and o.placed_at < p_to
    group by 1
  ) t;
$$;

create or replace function public.analytics_top_products(p_from timestamptz, p_to timestamptz, p_limit int default 10)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(row_to_json(t) order by t.units desc), '[]'::jsonb)
  from (
    select oi.product_name as name,
           sum(oi.quantity) as units,
           sum(oi.line_total) as sales
    from public.order_items oi
    join public.orders o on o.id = oi.order_id and o.status <> 'cancelled'
    where o.placed_at >= p_from and o.placed_at < p_to
    group by oi.product_name
    order by sum(oi.quantity) desc
    limit greatest(p_limit, 1)
  ) t;
$$;

create or replace function public.analytics_status_distribution(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('status', status, 'count', n) order by n desc), '[]'::jsonb)
  from (
    select status, count(*) as n from public.orders
    where placed_at >= p_from and placed_at < p_to group by status
  ) t;
$$;

create or replace function public.analytics_customer_growth(p_from timestamptz, p_to timestamptz, p_bucket text default 'day', p_tz text default 'UTC')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_bucket text := case when p_bucket = 'month' then 'month' else 'day' end;
  v_step interval := case when p_bucket = 'month' then interval '1 month' else interval '1 day' end;
  v_result jsonb;
begin
  with series as (
    select generate_series(
      date_trunc(v_bucket, p_from at time zone p_tz),
      date_trunc(v_bucket, (p_to - interval '1 second') at time zone p_tz),
      v_step
    ) as bucket
  ), agg as (
    select date_trunc(v_bucket, created_at at time zone p_tz) as bucket, count(*) as n
    from public.customers where created_at >= p_from and created_at < p_to group by 1
  ), base as (
    select count(*) as n from public.customers where created_at < p_from
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'bucket', to_char(s.bucket, case when v_bucket = 'month' then 'YYYY-MM' else 'YYYY-MM-DD' end),
      'new_customers', coalesce(a.n, 0),
      'total_customers', (select n from base) + sum(coalesce(a.n, 0)) over (order by s.bucket)
    ) order by s.bucket), '[]'::jsonb)
  into v_result
  from series s left join agg a on a.bucket = s.bucket;
  return v_result;
end;
$$;

-- Aggregated customer stats for the admin customer list
create or replace view public.customer_overview
with (security_invoker = true) as
select c.id, c.user_id, c.email, c.full_name, c.phone, c.status, c.notes, c.created_at,
       coalesce(s.orders_count, 0) as orders_count,
       coalesce(s.total_spent, 0) as total_spent,
       s.last_order_at
from public.customers c
left join lateral (
  select count(*) filter (where o.status <> 'cancelled') as orders_count,
         sum(o.total) filter (where o.status <> 'cancelled') as total_spent,
         max(o.placed_at) as last_order_at
  from public.orders o where o.customer_id = c.id
) s on true;

do $$
declare f text;
begin
  foreach f in array array[
    'public.analytics_overview(timestamptz, timestamptz)',
    'public.analytics_timeseries(timestamptz, timestamptz, text, text)',
    'public.analytics_sales_by_category(timestamptz, timestamptz)',
    'public.analytics_top_products(timestamptz, timestamptz, int)',
    'public.analytics_status_distribution(timestamptz, timestamptz)',
    'public.analytics_customer_growth(timestamptz, timestamptz, text, text)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
