# Admin guide

## Signing in
- Owner and staff sign in at **`/admin/login`** (customers cannot use it). Passwords are never shown or stored by us; "Forgot password?" sends a reset email.
- Staff only see the sections their role allows. Hiding a menu item is not the security — every page and action is re-checked on the server.

## Roles and permissions (owner: Admin → Staff & roles)
| Predefined role | Can do |
|---|---|
| Manager | everything operational (not owner-only settings) |
| Order Manager | dashboard, orders, customers, coupons, reports |
| Inventory Manager | products, categories, inventory, reports |
| Content Manager | website content, banners, categories |
| Customer Support | orders (view), customers, reply to and resolve chats |

- **Invite staff**: *Staff & roles → Invite staff* → name, email, role, optional extra permissions. They get an email, set a password and sign in. If email isn't configured yet, use *Create with temporary password* (shown once; tell them to use "Forgot password" to choose their own).
- **Custom roles**: *Roles* tab → create a role and tick permissions. Predefined roles are read-only.
- **Per-person overrides**: on a staff member choose *use role / always allow / always deny* per permission.
- **Deactivate / revoke**: deactivating blocks sign-in immediately; revoking removes admin access but keeps the account as a customer.
- **Owner-only** (never assignable): business settings, payment settings, chatbot/AI settings, staff management, audit log.

## Products
*Products → New product.* Fill name, description, category, price (and optional sale price), upload photos (first image is the cover; drag order with the arrows; always write alt text), then add **variants** (size + colour, own SKU, stock). Choose **Published** to show it on the site; **Draft** hides it. Flags *New arrival*, *Best seller*, *Featured* control the homepage and shop pages. SEO title/description are optional but recommended.
- Changing stock on an existing variant is recorded as an inventory movement. Prefer the **Inventory** page for restocks.
- Deleting a product doesn't delete past orders (they keep a snapshot) — archiving is usually better.

## Categories, collections, banners, content
- **Categories / Collections**: image or banner, description, SEO fields, visibility, order. Add products to a collection with the product picker.
- **Banners**: homepage hero text (solid black background, no image), and promo / editorial images with separate mobile image, text, button link, theme (light/dark text), schedule (start/end) and order.
- **Website content**: homepage headings, About, Contact, FAQ, footer, newsletter, announcement bar, default size guide.
- Changes appear on the live site within about a minute.

## Orders
*Orders*: search by number/email/phone/name; filter by status, payment and date.
- Status flow: Pending → Confirmed → Processing → Shipped → Delivered (Cancelled is allowed before shipping). You cannot skip steps.
- **Cancel** restores stock and releases the coupon automatically.
- Cash on delivery becomes **Paid** automatically when you mark it Delivered.
- **Refund** records that a refund was made. The actual money is returned manually or in your payment gateway's dashboard.
- Add courier/tracking number/link — customers see it in their account and on `/track`.
- Internal notes are private. *Print* gives a clean packing slip / invoice.

## Customers
Search, view profile and order history, total spend, and **Block** an account (blocked customers cannot place orders).

## Inventory
Filter All / Low / Out. *Adjust* by a delta (+10) or set to an exact number, choose a reason (restock, damage, correction…) and add a note. *History* shows every movement with who and when. Low-stock threshold is per variant.

## Coupons
Percentage or fixed discount, maximum discount, minimum order, total usage limit, per-customer limit, start/expiry (Pakistan time). Codes are validated again on the server at checkout. Used coupons can be deactivated but not deleted.

## Reviews
Customers' reviews wait in *Reviews → Pending*. Approve to publish (product rating updates automatically), reject or delete.

## Analytics and dashboard
Real figures from your orders. **Revenue** = orders marked Paid; **Booked sales** = all non-cancelled orders (including unpaid COD). Use the date presets or a custom range.

## Business settings (owner)
General info, boutique location (address, Google Maps link, optional coordinates; shown in the footer and on the Contact page only once entered), branding (logo, favicon, colours), social links, store configuration (currency, shipping charge, free-shipping threshold, maintenance mode, payment methods), policies, SEO defaults. Everything you enter here is used across the whole site — don't retype it elsewhere. The *Integrations status* box shows which services are configured.

## Live chat (see CHATBOT_SETUP.md)
*Live chats*: filter by waiting / mine / unread / resolved, **Take ownership**, reply in real time, **Assign/Transfer**, **Return to AI**, **Resolve/Reopen**. When a customer asks for a person, staff with chat permission get a notification (bell icon) and the AI stops answering until you hand the chat back.

## Audit log (owner)
Every admin change (who, what, when, from which IP) is recorded under *Audit log*.
