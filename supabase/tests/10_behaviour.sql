\set ON_ERROR_STOP off
\pset pager off
create temp table results(name text, ok boolean, detail text);
grant all on results to public;
create or replace function pg_temp.check(n text, cond boolean, d text default '') returns void language sql as $$ insert into results values (n, coalesce(cond,false), d) $$;

-- users
insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','owner@x.com','{"full_name":"Owner"}'),
 ('00000000-0000-0000-0000-0000000000b1','support@x.com','{}'),
 ('00000000-0000-0000-0000-0000000000c1','cust1@x.com','{"full_name":"Cust One"}'),
 ('00000000-0000-0000-0000-0000000000c2','cust2@x.com','{"full_name":"Cust Two"}');
insert into auth.users (id,email,is_anonymous) values ('00000000-0000-0000-0000-0000000000d1',null,true),('00000000-0000-0000-0000-0000000000d2',null,true);
select public.bootstrap_owner('owner@x.com');
-- second bootstrap must fail
do $$ begin perform public.bootstrap_owner('cust1@x.com'); perform pg_temp.check('bootstrap_owner refuses second owner', false); exception when others then perform pg_temp.check('bootstrap_owner refuses second owner', true, sqlerrm); end $$;
insert into public.user_roles (user_id, role, staff_role_id) select '00000000-0000-0000-0000-0000000000b1','staff', id from public.staff_roles where name='Customer Support';
select pg_temp.check('anon users get no profile', (select count(*) from public.profiles where id in ('00000000-0000-0000-0000-0000000000d1'))=0);
select pg_temp.check('registered user gets customer row', (select count(*) from public.customers where email='cust1@x.com')=1);
select pg_temp.check('owner is not a customer', (select count(*) from public.customers where email='owner@x.com')=0);
select pg_temp.check('support has reply_to_chats', public.user_has_permission('00000000-0000-0000-0000-0000000000b1','reply_to_chats'));
select pg_temp.check('support lacks manage_products', not public.user_has_permission('00000000-0000-0000-0000-0000000000b1','manage_products'));
select pg_temp.check('owner has everything', public.user_has_permission('00000000-0000-0000-0000-0000000000a1','manage_coupons'));
select pg_temp.check('effective_permissions support', cardinality(public.effective_permissions('00000000-0000-0000-0000-0000000000b1'))=5, array_to_string(public.effective_permissions('00000000-0000-0000-0000-0000000000b1'),','));
-- owner guard
do $$ begin update public.user_roles set is_active=false where role='owner'; perform pg_temp.check('owner cannot be deactivated', false); exception when others then perform pg_temp.check('owner cannot be deactivated', true); end $$;
do $$ begin update public.user_roles set role='owner' where user_id='00000000-0000-0000-0000-0000000000b1'; perform pg_temp.check('staff cannot be promoted', false); exception when others then perform pg_temp.check('staff cannot be promoted', true); end $$;

-- catalogue
insert into public.categories (id,name,slug) values ('10000000-0000-0000-0000-000000000001','Bridal','bridal');
insert into public.products (id,name,slug,category_id,base_price,sale_price,status) values
 ('20000000-0000-0000-0000-000000000001','Red Lehenga','red-lehenga','10000000-0000-0000-0000-000000000001',10000,8000,'published'),
 ('20000000-0000-0000-0000-000000000002','Draft Dress','draft-dress',null,500,null,'draft');
insert into public.product_variants (id,product_id,sku,size,color,stock_quantity) values
 ('30000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','RL-M-RED','M','Red',5),
 ('30000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001','RL-L-RED','L','Red',1),
 ('30000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000002','DD-M','M','Black',9);
update public.business_settings set store = store || '{"default_shipping":300,"free_shipping_threshold":20000}'::jsonb;
insert into public.coupons (code,discount_type,discount_value,min_order_amount,usage_limit) values ('SAVE10','percentage',10,5000,2),('FLAT500','fixed',500,0,null);

-- place_order happy path with percentage coupon
select pg_temp.check('place_order ok', (public.place_order('{"email":"cust1@x.com","user_id":"00000000-0000-0000-0000-0000000000c1","phone":"0300","name":"C One","address":"x","city":"Karachi","province":"Sindh","payment_method":"cod","coupon_code":"save10","items":[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":2}]}'::jsonb) ->> 'total')::numeric = 14700, (select total::text||' sub '||subtotal||' disc '||discount_total||' ship '||shipping_total from public.orders order by placed_at desc limit 1));
select pg_temp.check('stock decremented', (select stock_quantity from public.product_variants where id='30000000-0000-0000-0000-000000000001')=3);
select pg_temp.check('movement logged', (select count(*) from public.inventory_movements where reason='sale')=1);
select pg_temp.check('coupon used_count 1', (select used_count from public.coupons where code='SAVE10')=1);
select pg_temp.check('order number format', (select order_number from public.orders limit 1) ~ '^ABC-\d+$');
-- per-customer limit
do $$ begin perform public.place_order('{"email":"cust1@x.com","phone":"0300","name":"C One","address":"x","city":"K","province":"S","payment_method":"cod","coupon_code":"SAVE10","items":[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]}'::jsonb); perform pg_temp.check('per-customer coupon limit', false); exception when others then perform pg_temp.check('per-customer coupon limit', sqlerrm='COUPON_ALREADY_USED', sqlerrm); end $$;
-- oversell
do $$ begin perform public.place_order('{"email":"cust2@x.com","phone":"0300","name":"C Two","address":"x","city":"K","province":"S","payment_method":"cod","items":[{"variant_id":"30000000-0000-0000-0000-000000000002","quantity":2}]}'::jsonb); perform pg_temp.check('oversell blocked', false); exception when others then perform pg_temp.check('oversell blocked', sqlerrm like 'OUT_OF_STOCK:%', sqlerrm); end $$;
select pg_temp.check('failed order left no trace', (select count(*) from public.orders)=1 and (select stock_quantity from public.product_variants where id='30000000-0000-0000-0000-000000000002')=1);
-- unpublished product
do $$ begin perform public.place_order('{"email":"cust2@x.com","phone":"0300","name":"C Two","address":"x","city":"K","province":"S","payment_method":"cod","items":[{"variant_id":"30000000-0000-0000-0000-000000000003","quantity":1}]}'::jsonb); perform pg_temp.check('draft product not purchasable', false); exception when others then perform pg_temp.check('draft product not purchasable', sqlerrm like 'VARIANT_UNAVAILABLE%', sqlerrm); end $$;
-- online disabled
do $$ begin perform public.place_order('{"email":"cust2@x.com","phone":"0300","name":"C Two","address":"x","city":"K","province":"S","payment_method":"online","items":[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1}]}'::jsonb); perform pg_temp.check('online disabled by default', false); exception when others then perform pg_temp.check('online disabled by default', sqlerrm='PAYMENT_METHOD_DISABLED'); end $$;
-- free shipping threshold + fixed coupon, merge duplicate lines
select pg_temp.check('free shipping over threshold', (public.place_order('{"email":"cust2@x.com","user_id":"00000000-0000-0000-0000-0000000000c2","phone":"0300","name":"C Two","address":"x","city":"K","province":"S","payment_method":"cod","coupon_code":"FLAT500","items":[{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":1},{"variant_id":"30000000-0000-0000-0000-000000000001","quantity":2}]}'::jsonb) ->> 'total')::numeric = 23500, (select shipping_total::text||'/'||total from public.orders order by placed_at desc limit 1));
select pg_temp.check('duplicate lines merged', (select count(*) from public.order_items oi join public.orders o on o.id=oi.order_id where o.email='cust2@x.com')=1);
-- cancel restores stock + coupon
select public.cancel_order((select id from public.orders where email='cust1@x.com'), null, 'test');
select pg_temp.check('cancel restores stock', (select stock_quantity from public.product_variants where id='30000000-0000-0000-0000-000000000001')=2, (select stock_quantity::text from public.product_variants where id='30000000-0000-0000-0000-000000000001'));
select pg_temp.check('cancel restores coupon', (select used_count from public.coupons where code='SAVE10')=0);
do $$ begin perform public.cancel_order((select id from public.orders where email='cust1@x.com')); perform pg_temp.check('double cancel blocked', false); exception when others then perform pg_temp.check('double cancel blocked', sqlerrm='ORDER_ALREADY_CANCELLED'); end $$;
-- status flow
select public.set_order_status((select id from public.orders where email='cust2@x.com'),'confirmed');
do $$ begin perform public.set_order_status((select id from public.orders where email='cust2@x.com'),'delivered'); perform pg_temp.check('cannot skip statuses', false); exception when others then perform pg_temp.check('cannot skip statuses', sqlerrm like 'STATUS_TRANSITION_INVALID%'); end $$;
select public.set_order_status((select id from public.orders where email='cust2@x.com'),'processing');
select public.set_order_status((select id from public.orders where email='cust2@x.com'),'shipped');
select public.set_order_status((select id from public.orders where email='cust2@x.com'),'delivered');
select pg_temp.check('COD paid on delivery', (select payment_status from public.orders where email='cust2@x.com')='paid');
do $$ begin perform public.cancel_order((select id from public.orders where email='cust2@x.com')); perform pg_temp.check('delivered not cancellable', false); exception when others then perform pg_temp.check('delivered not cancellable', sqlerrm='ORDER_NOT_CANCELLABLE'); end $$;
-- verified review
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c2';
insert into public.reviews (product_id,user_id,author_name,rating,status) values ('20000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c2','C Two',5,'approved');
reset role;
select pg_temp.check('review forced to pending + verified', (select status='pending' and is_verified_purchase from public.reviews limit 1));
select pg_temp.check('pending review not in rating', (select rating_count from public.products where slug='red-lehenga')=0);
update public.reviews set status='approved';
select pg_temp.check('approved review counted', (select rating_count=1 and rating_avg=5 from public.products where slug='red-lehenga'));

-- ===================== RLS =====================
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
select pg_temp.check('RLS: cust1 sees only own orders', (select count(*) from public.orders)=1 and (select email from public.orders limit 1)='cust1@x.com');
select pg_temp.check('RLS: cust1 sees own customer row only', (select count(*) from public.customers)=1);
select pg_temp.check('RLS: cust1 cannot see coupons', (select count(*) from public.coupons)=0);
select pg_temp.check('RLS: cust1 cannot see others profile', (select count(*) from public.profiles)=1);
select pg_temp.check('RLS: cust1 sees published products only', (select count(*) from public.products)=1);
select pg_temp.check('RLS: cust1 cannot see draft variants', (select count(*) from public.product_variants)=2);
select pg_temp.check('RLS: cust1 cannot read audit', (select count(*) from public.audit_logs)=0);
select pg_temp.check('RLS: cust1 cannot read chatbot_settings', (select count(*) from public.chatbot_settings)=0);
select pg_temp.check('RLS: cust1 cannot see inventory log', (select count(*) from public.inventory_movements)=0);
do $$ begin insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000c1','owner'); perform pg_temp.check('ESCALATION: customer insert user_roles', false); exception when others then perform pg_temp.check('ESCALATION: customer insert user_roles blocked', true, sqlerrm); end $$;
do $$ begin update public.profiles set account_status='active', email='hack@x.com' where id='00000000-0000-0000-0000-0000000000c1'; perform pg_temp.check('customer cannot change profile email', false); exception when others then perform pg_temp.check('customer cannot change profile email', true, sqlerrm); end $$;
do $$ declare n int; begin update public.orders set total=1 where user_id='00000000-0000-0000-0000-0000000000c1'; get diagnostics n=row_count; perform pg_temp.check('customer cannot edit order total', false, 'rows '||n); exception when others then perform pg_temp.check('customer cannot edit order total', true, sqlerrm); end $$;
do $$ begin perform public.place_order('{}'::jsonb); perform pg_temp.check('customer cannot call place_order', false); exception when others then perform pg_temp.check('customer cannot call place_order', sqlerrm like 'permission denied%', sqlerrm); end $$;
do $$ begin perform public.adjust_stock('30000000-0000-0000-0000-000000000001', 100, 'manual'); perform pg_temp.check('customer cannot adjust_stock', false); exception when others then perform pg_temp.check('customer cannot adjust_stock', sqlerrm like 'permission denied%', sqlerrm); end $$;
do $$ begin insert into public.products (name,slug,base_price) values ('x','x',1); perform pg_temp.check('customer cannot insert product', false); exception when others then perform pg_temp.check('customer cannot insert product', true); end $$;
do $$ declare n int; begin update public.business_settings set general = '{}'; get diagnostics n=row_count; perform pg_temp.check('customer cannot update settings', n=0, 'rows '||n); exception when others then perform pg_temp.check('customer cannot update settings', true); end $$;
reset role;

set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';  -- Customer Support staff
select pg_temp.check('RLS: support sees all orders', (select count(*) from public.orders)=2);
do $$ declare n int; begin update public.products set base_price=1; get diagnostics n=row_count; perform pg_temp.check('support cannot edit products', n=0, 'rows '||n); exception when others then perform pg_temp.check('support cannot edit products', true); end $$;
do $$ begin insert into public.user_roles (user_id, role) values ('00000000-0000-0000-0000-0000000000b1','owner'); perform pg_temp.check('ESCALATION: staff self-promote', false); exception when others then perform pg_temp.check('ESCALATION: staff self-promote blocked', true); end $$;
do $$ declare n int; begin update public.user_roles set extra_permissions='{manage_products}' where user_id='00000000-0000-0000-0000-0000000000b1'; get diagnostics n=row_count; perform pg_temp.check('ESCALATION: staff self-grant permissions', n=0, 'rows '||n); exception when others then perform pg_temp.check('ESCALATION: staff self-grant permissions blocked', true); end $$;
select pg_temp.check('support cannot read audit/settings', (select count(*) from public.audit_logs)=0 and (select count(*) from public.chatbot_settings)=0);
reset role;

set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1'; -- owner
select pg_temp.check('RLS: owner reads chatbot_settings', (select count(*) from public.chatbot_settings)=1);
select pg_temp.check('RLS: owner sees staff roles table', (select count(*) from public.user_roles)=2);
select pg_temp.check('RLS: owner sees coupons', (select count(*) from public.coupons)=2);
reset role;
set role anon; reset request.jwt.claim.sub;
select pg_temp.check('RLS: anon sees no orders', (select count(*) from public.orders)=0);
select pg_temp.check('RLS: anon sees settings', (select count(*) from public.business_settings)=1);
select pg_temp.check('RLS: anon sees published product', (select count(*) from public.products)=1);
select pg_temp.check('RLS: anon sees no customers', (select count(*) from public.customers)=0);
select pg_temp.check('RLS: anon sees approved reviews', (select count(*) from public.reviews)=1);
do $$ begin insert into public.newsletter_subscribers(email) values ('a@b.c'); perform pg_temp.check('anon cannot insert newsletter directly', false); exception when others then perform pg_temp.check('anon cannot insert newsletter directly', true); end $$;
reset role;

-- ===================== chat =====================
insert into public.conversations (id, customer_user_id) values ('40000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000d1'),('40000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000d2');
insert into public.conversation_messages (conversation_id,sender_type,body) values ('40000000-0000-0000-0000-000000000001','customer','hello'),('40000000-0000-0000-0000-000000000001','ai','hi there');
select pg_temp.check('unread counters', (select unread_for_staff=1 and unread_for_customer=1 and ai_message_count=1 and last_message_preview='hi there' from public.conversations where id='40000000-0000-0000-0000-000000000001'));
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000d1';
select pg_temp.check('CHAT: guest sees own conv only', (select count(*) from public.conversations)=1);
select pg_temp.check('CHAT: guest sees own messages', (select count(*) from public.conversation_messages)=2);
do $$ begin insert into public.conversation_messages (conversation_id,sender_type,body) values ('40000000-0000-0000-0000-000000000001','staff','spoof'); perform pg_temp.check('CHAT: guest cannot insert messages', false); exception when others then perform pg_temp.check('CHAT: guest cannot insert messages', true); end $$;
select public.mark_conversation_read('40000000-0000-0000-0000-000000000001','customer');
select pg_temp.check('CHAT: customer mark read', (select unread_for_customer from public.conversations)=0);
select public.mark_conversation_read('40000000-0000-0000-0000-000000000002','customer');
reset role;
select pg_temp.check('CHAT: cannot mark others read', (select unread_for_customer from public.conversations where id='40000000-0000-0000-0000-000000000002')=0);
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.check('CHAT: support sees unassigned convs', (select count(*) from public.conversations)=2);
reset role;
update public.conversations set assigned_to='00000000-0000-0000-0000-0000000000a1', status='human' where id='40000000-0000-0000-0000-000000000002';
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
select pg_temp.check('CHAT: support cannot see conv assigned to someone else', (select count(*) from public.conversations)=1);
select pg_temp.check('CHAT: ...nor its messages', (select count(*) from public.conversation_messages where conversation_id='40000000-0000-0000-0000-000000000002')=0);
reset role;
set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
select pg_temp.check('CHAT: owner (manage_chats) sees all', (select count(*) from public.conversations)=2);
reset role;
select pg_temp.check('rate limit allows then blocks', public.consume_rate_limit('k',60,2) and public.consume_rate_limit('k',60,2) and not public.consume_rate_limit('k',60,2));

-- ===================== analytics =====================
select pg_temp.check('analytics_overview', (public.analytics_overview(now()-interval '1 day', now()+interval '1 day') ->> 'orders')::int = 2, public.analytics_overview(now()-interval '1 day', now()+interval '1 day')::text);
select pg_temp.check('timeseries has buckets', jsonb_array_length(public.analytics_timeseries(now()-interval '3 day', now()+interval '1 day','day','Asia/Karachi'))>=4, public.analytics_timeseries(now()-interval '2 day', now()+interval '1 day','day','Asia/Karachi')::text);
select pg_temp.check('monthly series', jsonb_array_length(public.analytics_timeseries(now()-interval '70 day', now(),'month','UTC'))>=2);
select pg_temp.check('category sales', (public.analytics_sales_by_category(now()-interval '1 day', now()+interval '1 day') -> 0 ->> 'category') = 'Bridal');
select pg_temp.check('top products', jsonb_array_length(public.analytics_top_products(now()-interval '1 day', now()+interval '1 day',5))=1);
select pg_temp.check('status distribution', jsonb_array_length(public.analytics_status_distribution(now()-interval '1 day', now()+interval '1 day'))=2);
select pg_temp.check('customer growth', jsonb_array_length(public.analytics_customer_growth(now()-interval '2 day', now()+interval '1 day','day','UTC'))>=3);
select pg_temp.check('customer_overview view', (select total_spent from public.customer_overview where email='cust2@x.com')=23500);
-- payment webhook idempotency
insert into public.products(id,name,slug,base_price,status) values ('20000000-0000-0000-0000-000000000009','P','p9',100,'published');
insert into public.product_variants(id,product_id,sku,stock_quantity) values ('30000000-0000-0000-0000-000000000009','20000000-0000-0000-0000-000000000009','P9',3);
update public.business_settings set store = store || '{"online_payment_enabled":true}'::jsonb;
create temp table ord as select (public.place_order('{"email":"cust1@x.com","phone":"1","name":"n","address":"a","city":"c","province":"p","payment_method":"online","provider":"testpay","items":[{"variant_id":"30000000-0000-0000-0000-000000000009","quantity":1}]}'::jsonb)->>'order_id')::uuid as id;
select public.apply_payment_result((select id from ord),'testpay','ref1','paid',400,null);
select public.apply_payment_result((select id from ord),'testpay','ref1','paid',400,null);
select pg_temp.check('webhook paid -> confirmed', (select status='confirmed' and payment_status='paid' from public.orders where id=(select id from ord)));
select pg_temp.check('webhook idempotent', (select count(*) from public.order_events where order_id=(select id from ord) and event_type='payment_status_changed')=1);
create temp table ord2 as select (public.place_order('{"email":"cust1@x.com","phone":"1","name":"n","address":"a","city":"c","province":"p","payment_method":"online","items":[{"variant_id":"30000000-0000-0000-0000-000000000009","quantity":2}]}'::jsonb)->>'order_id')::uuid as id;
do $$ begin perform public.apply_payment_result((select id from ord2),'testpay','ref2','paid',1,null); perform pg_temp.check('underpayment rejected', false); exception when others then perform pg_temp.check('underpayment rejected', sqlerrm='AMOUNT_MISMATCH'); end $$;
select public.apply_payment_result((select id from ord2),'testpay','ref2','failed',null,null);
select pg_temp.check('failed payment cancels + restocks', (select status='cancelled' from public.orders where id=(select id from ord2)) and (select stock_quantity from public.product_variants where id='30000000-0000-0000-0000-000000000009')=2);

\echo ===== RESULTS =====
select case when ok then 'PASS' else 'FAIL' end as r, name, case when ok then '' else detail end from results order by ok, name;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from results;
