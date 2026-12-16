-- 0006: transactional order functions
--
-- All functions here are SECURITY DEFINER and executable ONLY by the service role (i.e. our Next.js server).
-- Prices, discounts, shipping and stock are computed from the database inside one transaction, so a
-- tampered client request cannot change what is charged and stock cannot be oversold.
--
-- Errors are raised as: <CODE>[:detail]  e.g. OUT_OF_STOCK:<variant uuid>. The server maps codes to messages.

-- ------------------------------------------------------------------ coupon computation
create or replace function public.compute_coupon(
  p_code text,
  p_subtotal numeric,
  p_email text,
  p_lock boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.coupons;
  v_discount numeric(12,2);
  v_used_by_customer int;
begin
  if p_code is null or length(trim(p_code)) = 0 then
    return jsonb_build_object('valid', false, 'error', 'COUPON_REQUIRED');
  end if;

  if p_lock then
    select * into c from public.coupons where code = upper(trim(p_code)) for update;
  else
    select * into c from public.coupons where code = upper(trim(p_code));
  end if;

  if not found or not c.is_active then
    return jsonb_build_object('valid', false, 'error', 'COUPON_INVALID');
  end if;
  if c.starts_at is not null and c.starts_at > now() then
    return jsonb_build_object('valid', false, 'error', 'COUPON_NOT_STARTED');
  end if;
  if c.expires_at is not null and c.expires_at < now() then
    return jsonb_build_object('valid', false, 'error', 'COUPON_EXPIRED');
  end if;
  if c.usage_limit is not null and c.used_count >= c.usage_limit then
    return jsonb_build_object('valid', false, 'error', 'COUPON_EXHAUSTED');
  end if;
  if p_subtotal < c.min_order_amount then
    return jsonb_build_object('valid', false, 'error', 'COUPON_MIN_ORDER', 'min_order_amount', c.min_order_amount);
  end if;
  if p_email is not null then
    select count(*) into v_used_by_customer from public.coupon_usages cu
     where cu.coupon_id = c.id and lower(cu.email) = lower(p_email);
    if v_used_by_customer >= c.per_customer_limit then
      return jsonb_build_object('valid', false, 'error', 'COUPON_ALREADY_USED');
    end if;
  end if;

  if c.discount_type = 'percentage' then
    v_discount := round(p_subtotal * c.discount_value / 100, 2);
    if c.max_discount_amount is not null then
      v_discount := least(v_discount, c.max_discount_amount);
    end if;
  else
    v_discount := least(c.discount_value, p_subtotal);
  end if;

  return jsonb_build_object('valid', true, 'coupon_id', c.id, 'code', c.code, 'discount', v_discount,
                            'discount_type', c.discount_type, 'discount_value', c.discount_value);
end;
$$;

-- ------------------------------------------------------------------ shipping
create or replace function public.compute_shipping(p_discounted_subtotal numeric)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s jsonb;
  v_default numeric;
  v_threshold numeric;
begin
  select store into s from public.business_settings where id;
  v_default := coalesce((s ->> 'default_shipping')::numeric, 0);
  v_threshold := nullif(s ->> 'free_shipping_threshold', '')::numeric;
  if v_threshold is not null and p_discounted_subtotal >= v_threshold then
    return 0;
  end if;
  return v_default;
end;
$$;

-- ------------------------------------------------------------------ place_order
create or replace function public.place_order(p_input jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s jsonb;
  v_method text := p_input ->> 'payment_method';
  v_email text := lower(trim(p_input ->> 'email'));
  v_user uuid := nullif(p_input ->> 'user_id', '')::uuid;
  v_items jsonb;
  r record;
  v_variant public.product_variants;
  v_product public.products;
  v_unit numeric(12,2);
  v_subtotal numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_shipping numeric(12,2) := 0;
  v_total numeric(12,2);
  v_coupon jsonb;
  v_coupon_id uuid;
  v_coupon_code text;
  v_customer public.customers;
  v_order public.orders;
  v_image text;
  v_currency text;
  v_status text := 'pending';
begin
  select store into s from public.business_settings where id;
  if coalesce((s ->> 'maintenance_mode')::boolean, false) or not coalesce((s ->> 'store_available')::boolean, true) then
    raise exception 'STORE_UNAVAILABLE';
  end if;
  v_currency := coalesce(s ->> 'currency', 'PKR');

  if v_method = 'cod' and not coalesce((s ->> 'cod_enabled')::boolean, true) then
    raise exception 'PAYMENT_METHOD_DISABLED';
  elsif v_method = 'online' and not coalesce((s ->> 'online_payment_enabled')::boolean, false) then
    raise exception 'PAYMENT_METHOD_DISABLED';
  elsif v_method not in ('cod', 'online') then
    raise exception 'PAYMENT_METHOD_INVALID';
  end if;

  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'EMAIL_INVALID';
  end if;

  -- merge duplicate variants and validate quantities
  select coalesce(jsonb_agg(jsonb_build_object('variant_id', variant_id, 'quantity', qty) order by variant_id), '[]'::jsonb)
    into v_items
  from (
    select (e ->> 'variant_id')::uuid as variant_id, sum((e ->> 'quantity')::int) as qty
    from jsonb_array_elements(p_input -> 'items') e
    group by 1
  ) t;

  if jsonb_array_length(v_items) = 0 or jsonb_array_length(v_items) > 50 then
    raise exception 'CART_INVALID';
  end if;

  select * into v_customer from public.customers where lower(email) = v_email;
  if found and v_customer.status = 'blocked' then
    raise exception 'CUSTOMER_BLOCKED';
  end if;

  -- 1) lock variants in a stable order and price them from the database
  for r in select (e ->> 'variant_id')::uuid as variant_id, (e ->> 'quantity')::int as qty
           from jsonb_array_elements(v_items) e order by 1
  loop
    if r.qty < 1 or r.qty > 20 then raise exception 'QUANTITY_INVALID'; end if;
    select * into v_variant from public.product_variants where id = r.variant_id for update;
    if not found or not v_variant.is_active then
      raise exception 'VARIANT_UNAVAILABLE:%', r.variant_id;
    end if;
    select * into v_product from public.products where id = v_variant.product_id;
    if v_product.status <> 'published' then
      raise exception 'VARIANT_UNAVAILABLE:%', r.variant_id;
    end if;
    if v_variant.stock_quantity < r.qty then
      raise exception 'OUT_OF_STOCK:%', r.variant_id;
    end if;
    v_unit := coalesce(v_variant.price_override, v_product.sale_price, v_product.base_price);
    v_subtotal := v_subtotal + v_unit * r.qty;
  end loop;

  -- 2) coupon (re-validated here; never trust the preview)
  if nullif(trim(coalesce(p_input ->> 'coupon_code', '')), '') is not null then
    v_coupon := public.compute_coupon(p_input ->> 'coupon_code', v_subtotal, v_email, true);
    if not (v_coupon ->> 'valid')::boolean then
      raise exception '%', v_coupon ->> 'error';
    end if;
    v_discount := (v_coupon ->> 'discount')::numeric;
    v_coupon_id := (v_coupon ->> 'coupon_id')::uuid;
    v_coupon_code := v_coupon ->> 'code';
  end if;

  v_shipping := public.compute_shipping(v_subtotal - v_discount);
  v_total := v_subtotal - v_discount + v_shipping;

  -- 3) customer record
  insert into public.customers (user_id, email, full_name, phone)
  values (v_user, v_email, p_input ->> 'name', p_input ->> 'phone')
  on conflict (lower(email)) do update
    set user_id = coalesce(public.customers.user_id, excluded.user_id),
        full_name = coalesce(nullif(public.customers.full_name, ''), excluded.full_name),
        phone = coalesce(nullif(public.customers.phone, ''), excluded.phone)
  returning * into v_customer;

  if v_method = 'cod' and coalesce((s ->> 'auto_confirm_cod')::boolean, false) then
    v_status := 'confirmed';
  end if;

  -- 4) order
  insert into public.orders (
    user_id, customer_id, email, phone, shipping_name, shipping_address, shipping_city, shipping_province,
    shipping_postal, shipping_country, status, payment_status, payment_method, currency,
    subtotal, discount_total, shipping_total, total, coupon_id, coupon_code, customer_note
  ) values (
    v_user, v_customer.id, v_email, trim(p_input ->> 'phone'), trim(p_input ->> 'name'),
    trim(p_input ->> 'address'), trim(p_input ->> 'city'), trim(p_input ->> 'province'),
    nullif(trim(coalesce(p_input ->> 'postal_code', '')), ''), coalesce(nullif(p_input ->> 'country', ''), 'Pakistan'),
    v_status, 'pending', v_method, v_currency,
    v_subtotal, v_discount, v_shipping, v_total, v_coupon_id, v_coupon_code,
    nullif(trim(coalesce(p_input ->> 'note', '')), '')
  ) returning * into v_order;

  -- 5) items + stock
  for r in select (e ->> 'variant_id')::uuid as variant_id, (e ->> 'quantity')::int as qty
           from jsonb_array_elements(v_items) e order by 1
  loop
    select * into v_variant from public.product_variants where id = r.variant_id;
    select * into v_product from public.products where id = v_variant.product_id;
    v_unit := coalesce(v_variant.price_override, v_product.sale_price, v_product.base_price);
    select pi.url into v_image from public.product_images pi
      where pi.product_id = v_product.id
      order by (lower(coalesce(pi.color, '')) = lower(coalesce(v_variant.color, '~'))) desc, pi.sort_order limit 1;

    insert into public.order_items (order_id, product_id, variant_id, product_name, sku, size, color, image_url, unit_price, quantity, line_total)
    values (v_order.id, v_product.id, v_variant.id, v_product.name, v_variant.sku, v_variant.size, v_variant.color, v_image, v_unit, r.qty, v_unit * r.qty);

    perform public.adjust_stock(v_variant.id, -r.qty, 'sale', 'Order ' || v_order.order_number, v_user, 'order', v_order.id);
  end loop;

  -- 6) coupon usage
  if v_coupon_id is not null then
    insert into public.coupon_usages (coupon_id, order_id, user_id, email, discount_amount)
    values (v_coupon_id, v_order.id, v_user, v_email, v_discount);
    update public.coupons set used_count = used_count + 1 where id = v_coupon_id;
  end if;

  -- 7) payment + history
  insert into public.payments (order_id, provider, amount, currency, status)
  values (v_order.id, case when v_method = 'cod' then 'cod' else coalesce(p_input ->> 'provider', 'online') end, v_total, v_currency, 'pending');

  insert into public.order_events (order_id, event_type, to_value, note, actor_id)
  values (v_order.id, 'placed', v_status, 'Order placed (' || v_method || ')', v_user);

  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'total', v_total,
                            'currency', v_currency, 'payment_method', v_method, 'status', v_status);
end;
$$;

-- ------------------------------------------------------------------ cancel_order
create or replace function public.cancel_order(p_order uuid, p_actor uuid default null, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  r record;
begin
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.status = 'cancelled' then raise exception 'ORDER_ALREADY_CANCELLED'; end if;
  if o.status in ('shipped', 'delivered') then raise exception 'ORDER_NOT_CANCELLABLE'; end if;

  for r in select * from public.order_items where order_id = o.id and variant_id is not null order by variant_id loop
    perform public.adjust_stock(r.variant_id, r.quantity, 'order_cancelled', 'Order ' || o.order_number || ' cancelled', p_actor, 'order', o.id);
  end loop;

  if o.coupon_id is not null and exists (select 1 from public.coupon_usages where order_id = o.id) then
    delete from public.coupon_usages where order_id = o.id;
    update public.coupons set used_count = greatest(used_count - 1, 0) where id = o.coupon_id;
  end if;

  update public.orders
     set status = 'cancelled',
         cancelled_reason = p_reason,
         payment_status = case when payment_method = 'online' and payment_status = 'pending' then 'failed' else payment_status end
   where id = o.id;

  insert into public.order_events (order_id, event_type, from_value, to_value, note, actor_id)
  values (o.id, 'cancelled', o.status, 'cancelled', p_reason, p_actor);

  return jsonb_build_object('order_id', o.id, 'status', 'cancelled', 'payment_status', (select payment_status from public.orders where id = o.id));
end;
$$;

-- ------------------------------------------------------------------ set_order_status
create or replace function public.set_order_status(p_order uuid, p_new text, p_actor uuid default null, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  v_allowed boolean;
begin
  if p_new = 'cancelled' then
    return public.cancel_order(p_order, p_actor, p_note);
  end if;

  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  v_allowed := (o.status = 'pending'    and p_new in ('confirmed'))
            or (o.status = 'confirmed'  and p_new in ('processing'))
            or (o.status = 'processing' and p_new in ('shipped'))
            or (o.status = 'shipped'    and p_new in ('delivered'));
  if not v_allowed then
    raise exception 'STATUS_TRANSITION_INVALID:%->%', o.status, p_new;
  end if;

  update public.orders
     set status = p_new,
         -- cash on delivery is settled when the parcel is delivered
         payment_status = case when p_new = 'delivered' and payment_method = 'cod' and payment_status = 'pending' then 'paid' else payment_status end
   where id = o.id;

  insert into public.order_events (order_id, event_type, from_value, to_value, note, actor_id)
  values (o.id, 'status_changed', o.status, p_new, p_note, p_actor);

  if p_new = 'delivered' and o.payment_method = 'cod' and o.payment_status = 'pending' then
    update public.payments set status = 'paid' where order_id = o.id and provider = 'cod';
    insert into public.order_events (order_id, event_type, from_value, to_value, note, actor_id)
    values (o.id, 'payment_status_changed', 'pending', 'paid', 'Cash collected on delivery', p_actor);
  end if;

  return jsonb_build_object('order_id', o.id, 'status', p_new);
end;
$$;

-- ------------------------------------------------------------------ set_payment_status (manual, by staff)
create or replace function public.set_payment_status(p_order uuid, p_new text, p_actor uuid default null, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
begin
  if p_new not in ('pending', 'paid', 'failed', 'refunded') then raise exception 'PAYMENT_STATUS_INVALID'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.payment_status = p_new then return jsonb_build_object('order_id', o.id, 'payment_status', p_new); end if;
  if p_new = 'refunded' and o.payment_status <> 'paid' then raise exception 'REFUND_REQUIRES_PAID'; end if;

  update public.orders set payment_status = p_new where id = o.id;
  update public.payments set status = p_new where order_id = o.id and status <> p_new
     and id = (select id from public.payments where order_id = o.id order by created_at desc limit 1);

  insert into public.order_events (order_id, event_type, from_value, to_value, note, actor_id)
  values (o.id, case when p_new = 'refunded' then 'refunded' else 'payment_status_changed' end, o.payment_status, p_new, p_note, p_actor);
  return jsonb_build_object('order_id', o.id, 'payment_status', p_new);
end;
$$;

-- ------------------------------------------------------------------ apply_payment_result (gateway webhooks)
-- Idempotent: replaying the same verified webhook has no further effect.
create or replace function public.apply_payment_result(
  p_order uuid,
  p_provider text,
  p_provider_ref text,
  p_status text,
  p_amount numeric,
  p_raw jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders;
  pay public.payments;
begin
  if p_status not in ('paid', 'failed') then raise exception 'PAYMENT_STATUS_INVALID'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.payment_method <> 'online' then raise exception 'ORDER_NOT_ONLINE'; end if;

  select * into pay from public.payments where order_id = o.id and provider = p_provider order by created_at desc limit 1;
  if not found then
    insert into public.payments (order_id, provider, provider_ref, amount, currency, status, raw_event)
    values (o.id, p_provider, p_provider_ref, o.total, o.currency, 'pending', p_raw) returning * into pay;
  end if;

  if pay.status = 'paid' and p_status = 'paid' then
    return jsonb_build_object('order_id', o.id, 'idempotent', true);
  end if;
  if p_status = 'paid' and p_amount is not null and p_amount < o.total then
    raise exception 'AMOUNT_MISMATCH';
  end if;

  update public.payments set status = p_status, provider_ref = coalesce(p_provider_ref, provider_ref), raw_event = coalesce(p_raw, raw_event)
   where id = pay.id;

  if p_status = 'paid' then
    update public.orders
       set payment_status = 'paid', status = case when status = 'pending' then 'confirmed' else status end
     where id = o.id;
    insert into public.order_events (order_id, event_type, from_value, to_value, note)
    values (o.id, 'payment_status_changed', o.payment_status, 'paid', 'Verified payment from ' || p_provider);
  else
    insert into public.order_events (order_id, event_type, from_value, to_value, note)
    values (o.id, 'payment_status_changed', o.payment_status, 'failed', 'Payment failed at ' || p_provider);
    if o.status = 'pending' and o.payment_status <> 'paid' then
      perform public.cancel_order(o.id, null, 'Online payment failed');
    end if;
  end if;
  return jsonb_build_object('order_id', o.id, 'payment_status', p_status);
end;
$$;

-- ------------------------------------------------------------------ permissions: server only
do $$
declare f text;
begin
  foreach f in array array[
    'public.compute_coupon(text, numeric, text, boolean)',
    'public.compute_shipping(numeric)',
    'public.place_order(jsonb)',
    'public.cancel_order(uuid, uuid, text)',
    'public.set_order_status(uuid, text, uuid, text)',
    'public.set_payment_status(uuid, text, uuid, text)',
    'public.apply_payment_result(uuid, text, text, text, numeric, jsonb)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
