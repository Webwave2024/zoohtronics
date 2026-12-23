# Backend database setup

The Prisma schema uses PostgreSQL. From the `backend` directory, create your
local environment file from the template and edit it with your database
connection string and a private JWT secret:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Never commit `.env` or put real credentials in `.env.example`.

From the `backend` directory:

```sh
npm install
npm run db:generate
npm run db:migrate
npm run db:studio
```

`db:migrate` creates a development migration and applies it. Use
`npm run db:deploy` to apply committed migrations in deployment environments.

The catalog supports multiple categories per laptop. Suggested category examples
include Gaming, Business, Student, Ultrabook, Workstation, and Creator; create
categories as needed rather than being limited to a fixed list.

Laptop records include core CPU, memory, storage, graphics, display, operating
system, refurbished grade, battery health, condition notes, warranty, pricing,
stock, and ordered product images.

The ecommerce schema also includes customer/admin accounts, saved addresses,
one cart per customer, checkout sessions, orders with product and address
snapshots, and payment attempts. Store only payment-provider references and
statuses in this database; card numbers, CVVs, and other raw payment credentials
must remain with a PCI-compliant payment provider. Shipment records support
carrier, tracking, and delivery status.

To create or update the database tables, configure `DATABASE_URL` in `backend/.env`
and run `npm run db:migrate`. The migration records the schema changes so they
can also be applied to deployment databases with `npm run db:deploy`.

If startup reports Prisma `P1001` ("Can't reach database server"), check that
the hostname in `DATABASE_URL` is the actual PostgreSQL server address—not a
placeholder such as `base` or `HOST`—and that the server is running and accepts
connections on the configured port. Local PostgreSQL commonly uses
`localhost:5432`; hosted databases require the host supplied by that provider.
The API checks database connectivity before listening, so it will not report
itself as ready while the database is unreachable.

## Ecommerce API

Set `DATABASE_URL` and a random `JWT_SECRET` (at least 32 characters) in
`backend/.env`. Set the AWS values for image uploads and PhonePe credentials for
new online payments. Legacy payment rows remain visible in order history, but
the former Razorpay checkout integration is removed. Optionally set `PORT` (defaults to `3001`) and `CORS_ORIGIN`
(comma-separated frontend origins; defaults to `http://localhost:5173`). Start
the API from this directory with:

```sh
npm run dev
```

All API routes are under `/api`. Authentication uses bearer tokens returned by
register and login. New accounts are customers; promote trusted staff to the
`ADMIN` role through a controlled database operation.

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Create a customer account |
| POST | `/api/auth/login` | Public | Sign in and receive a bearer token |
| GET | `/api/auth/me` | Customer | Get the authenticated account |
| POST | `/api/inquiries` | Public | Submit a customer support/contact inquiry |
| GET | `/api/laptops` | Public | Search, filter by availability, popularity (`popularity=best-seller,trending`), brands, RAM, storage, processor, category, condition, and price; paginate active laptops. Selecting both popularity values returns their union, ordered by best-seller rank then trending rank. |
| GET | `/api/laptops/best-sellers` | Public | List the five top-selling active laptops; add `?all=true` for the full list; shows featured in-stock laptops before sales exist |
| GET | `/api/laptops/trending` | Public | List the five active laptops with the most completed sales in the last 30 days; add `?all=true` for the full list; shows featured in-stock laptops before recent sales exist |
| GET | `/api/laptops/filters` | Public | Get available brand, grade, category, and price filter values |
| GET | `/api/search/suggestions?q=think` | Public | Get up to six matching laptop suggestions |
| GET | `/api/laptops/:id` | Public | Get a laptop |
| GET | `/api/categories` | Public | List laptop categories |
| POST/PATCH/DELETE | `/api/categories[/:id]` | Admin | Manage categories |
| POST/PATCH/DELETE | `/api/laptops[/:id]` | Admin | Create, edit, or archive laptops |
| GET | `/api/laptops/admin` | Admin | List laptops across statuses |
| GET | `/api/laptops/admin/:id` | Admin | View a draft, archived, or active laptop |
| GET/PATCH | `/api/admin/users[/:id]` | Admin | List users or update role/account status |
| GET | `/api/admin/dashboard` | Admin | Read product, stock, order, and sales summary |
| GET | `/api/admin/products` | Admin | Search/filter products, statuses, and stock levels |
| GET | `/api/admin/products/:id` | Admin | View complete product and recent inventory history |
| POST | `/api/admin/products/:id/inventory-adjustments` | Admin | Make an audited stock adjustment |
| GET | `/api/admin/products/:id/inventory` | Admin | List paginated inventory movements |
| GET | `/api/admin/orders` | Admin | Search and filter orders |
| GET | `/api/admin/inquiries` | Admin | Search and paginate customer inquiries |
| GET/PATCH | `/api/admin/inquiries/:id` | Admin | View an inquiry, assign it, update its status, or add internal notes |
| POST | `/api/admin/uploads/product-images` | Admin | Get a short-lived S3 upload form for a product image |
| GET/POST/PATCH/DELETE | `/api/admin/coupons[/:id]` | Admin | Manage coupons; DELETE deactivates a coupon |
| GET | `/api/admin/reviews` | Admin | List reviews awaiting moderation |
| PATCH | `/api/admin/reviews/:id/moderation` | Admin | Publish or reject a pending review |
| GET/POST | `/api/account/addresses` | Customer | List or save addresses |
| GET/PATCH | `/api/account/profile` | Customer | Read or update account profile |
| POST | `/api/account/password` | Customer | Change password and revoke prior bearer tokens |
| PATCH/DELETE | `/api/account/addresses/:id` | Customer | Edit or remove an owned address |
| GET | `/api/cart` | Customer | View the current cart |
| POST | `/api/cart/items` | Customer | Add a laptop by `laptopId` and `quantity` |
| PATCH/DELETE | `/api/cart/items/:itemId` | Customer | Change or remove a cart item |
| DELETE | `/api/cart` | Customer | Empty the current cart |
| GET | `/api/wishlist` | Customer | View wishlist and product details |
| POST/DELETE | `/api/wishlist/items[/:laptopId]` | Customer | Add or remove a wishlist item |
| GET/POST | `/api/laptops/:laptopId/reviews` | Public/Customer | List published reviews or submit a verified-purchase review |
| POST | `/api/orders/coupons/validate` | Customer | Preview an eligible coupon against the current cart |
| POST | `/api/orders/checkout` | Customer | Create order from cart, addresses, and optional coupon code |
| POST | `/api/orders/:id/payments/session` | Customer | Create or reuse an owned PhonePe hosted checkout session |
| POST | `/api/orders/:id/payments/status` | Customer | Reconcile an owned PhonePe order directly with PhonePe after checkout return |
| POST | `/api/webhooks/phonepe` | PhonePe | Validate and process signed PhonePe callbacks idempotently |
| GET | `/api/orders` | Customer/Admin | List own orders or all orders for admins |
| GET | `/api/orders/:id` | Customer/Admin | View an order (customers can only view their own) |
| POST | `/api/orders/:id/cancel` | Customer | Cancel an eligible unpaid order |
| POST | `/api/orders/admin/:id/cancel` | Admin | Cancel an eligible unpaid order and restore stock |
| PATCH | `/api/orders/admin/:id/status` | Admin | Update order fulfillment status |
| PATCH | `/api/orders/admin/payments/:paymentId/status` | Admin | Reconcile payment status |
| POST | `/api/orders/admin/:orderId/shipments` | Admin | Add shipment tracking |
| PATCH | `/api/orders/admin/shipments/:shipmentId` | Admin | Update shipment tracking |
| GET | `/api/health` | Public | Check API/database connectivity |

Checkout calculates prices from the database, reserves stock in a transaction,
applies eligible coupon discounts in the same transaction, and snapshots the
products and addresses into the order. Inventory changes are recorded in an
auditable movement ledger. Customers can review products only after a delivered
purchase; submitted reviews stay pending until admin moderation. Shipping and taxes are currently zero because no rates/tax rules are configured.
PhonePe Standard Checkout V2 is used for online orders and requires
`PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, `PHONEPE_CLIENT_VERSION`, and
`PHONEPE_ENV`; configure `FRONTEND_URL` as the canonical storefront origin.
Set matching `PHONEPE_WEBHOOK_USERNAME` and `PHONEPE_WEBHOOK_PASSWORD` for a
SHA-256-authenticated PhonePe webhook at
`https://your-api.example.com/api/webhooks/phonepe`. New online orders require
INR and a total amount of at least ₹1.00. Online orders
reserve stock for 15 minutes. Expired unpaid orders are cancelled by the API
worker and their stock and coupon redemption are released. Late captures on a
cancelled order or duplicate captured attempts are recorded and flagged for
refund review; provider-backed refunds are not automated. PhonePe payment
statuses cannot be changed through admin reconciliation. Never send
raw card credentials or provider secrets to this API.

For PhonePe, create the order through `/api/orders/checkout`, then request
`/api/orders/:id/payments/session`; the authenticated API returns a hosted
`redirectUrl` and the storefront redirects the customer to PhonePe. PhonePe
returns the customer to the configured order page, which calls
`/api/orders/:id/payments/status` to retrieve authoritative status. The
`/api/webhooks/phonepe` listener validates callback authentication with the
official SDK against the raw JSON body, then records callback fingerprints in
PostgreSQL in the same transaction as payment updates, and payment transitions
are recorded in an append-only status history. Merchant order IDs are unique,
payment amounts are stored in paise, and payment initiation is serialized by a
PostgreSQL row lock and initiation claim. A browser redirect only triggers server-side status
reconciliation; it never marks an order paid by itself. Keep all provider secrets
private and configure webhook endpoints over HTTPS.

The payment transition rules allow pending payments to move to processing,
successful, failed, or cancelled; processing payments can move to a terminal
result. Failed or cancelled attempts can only move to success after an
authoritative late capture, which is flagged for refund review. Successful
payments never move back to a non-success state. The existing order expiry
worker cancels expired unpaid orders and releases reserved inventory.

Run `npm test` in `backend` for mocked PhonePe service tests; they require no
live credentials or database. For dashboard UAT, separately cover successful,
failed, cancelled, and pending flows; customer cancellation; duplicate callback
and session requests; invalid/foreign order IDs; amount mismatch; and provider
timeouts. Reconcile the order and payment records before go-live.

### Product image storage

Set `AWS_REGION` and `AWS_BUCKET_NAME` in `backend/.env`. The AWS SDK uses
`AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` from the same file when both are
present; otherwise, it uses the AWS default credential provider (such as an
instance role). `AWS_S3_BUCKET` is also accepted as a bucket-name fallback.
Optionally set `AWS_S3_PUBLIC_URL` to the HTTPS CloudFront or other public
image-serving base URL. If omitted, the API forms image URLs using the standard
regional S3 bucket endpoint.
Grant that identity only the S3 permissions needed to write objects under the
`products/` prefix of the configured bucket. `AWS_S3_PUBLIC_URL` should normally
be the HTTPS CloudFront distribution URL backed by this bucket. Do not make the
bucket public merely to serve images.

An admin requests an upload form with `contentType` and `sizeBytes`, uploads the
image directly to the returned S3 `uploadUrl` using `multipart/form-data` and
all returned `fields`, then saves the returned `imageUrl` in the product's
`images` array. Forms expire after 10 minutes and accept JPEG, PNG, WebP, or
AVIF images up to 10 MB. Configure the S3 bucket CORS policy to allow `POST`
from each actual frontend origin. Example:

```json
[
  {
    "AllowedOrigins": ["http://localhost:5173", "https://your-store.example.com"],
    "AllowedMethods": ["POST"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

Email verification and password recovery, tax calculation, shipping-rate
calculation, and provider-backed refunds are not implemented; configure the
required provider and business rules before enabling those workflows.

Public inquiries are rate-limited and stored for admins to process; this API
does not send confirmation emails. Customers should not include payment-card
details or other highly sensitive information in inquiry messages.

The inventory/reviews/coupons additions are in the
`20261022131500_inventory_movement_audit` migration; the generic provider order
reference was added by `20261022141100_razorpay_payment_orders` and is retained
for historical payment records. Online order expiry adds
`20261022142200_expire_unpaid_orders`. Customer inquiries add
`20261022143000_support_inquiries`. Apply pending migrations with
`npm run db:deploy` in a configured deployment environment before using the
affected endpoints.

Laptop search accepts `search`, `brand`, `grade`, `category`, `minPrice`,
`maxPrice`, `featured`, `sort` (`newest`, `price_asc`, `price_desc`), `page`,
and `pageSize` query parameters.
# PhonePe Payment Gateway

New online checkouts use PhonePe Standard Checkout. Keep all credentials on the backend; never add them to Vite variables or source control.

Configure the following backend environment variables from the PhonePe Business Dashboard's Developer Settings:

- `PHONEPE_ENV=SANDBOX` while completing PhonePe UAT; change to `PRODUCTION` only after PhonePe has approved UAT and issued production credentials.
- `PHONEPE_CLIENT_ID`, `PHONEPE_CLIENT_SECRET`, and `PHONEPE_CLIENT_VERSION` for the selected environment.
- `PHONEPE_WEBHOOK_USERNAME` and `PHONEPE_WEBHOOK_PASSWORD` matching the webhook configured in the dashboard with SHA-256 username/password authentication.
- `FRONTEND_URL` as the canonical public storefront origin (HTTPS in production).

Configure the PhonePe webhook URL as `https://<your-api-host>/api/webhooks/phonepe`, subscribe to `checkout.order.completed` and `checkout.order.failed`, and use the same webhook username/password as the server environment. Do not expose the API directly without HTTPS.

The PhonePe integration uses the official Node SDK for Standard Checkout V2 initiation, order status verification, and callback validation. The service enforces order ownership, backend-derived amounts, INR/paise precision, valid state transitions, and persisted duplicate-event handling. Historical Razorpay payment rows remain readable but have no active checkout, verification, or webhook endpoint.

Apply the payment audit migration before deploying the backend:

```sh
npm run db:deploy
```

Complete PhonePe's sandbox UAT for successful, failed, cancelled, pending, duplicate callback, and return-to-store flows before changing `PHONEPE_ENV` to `PRODUCTION`. PhonePe requires UAT sign-off before live production credentials are enabled.

The `20261217120000_phonepe_payment_audit` migration adds paise amounts, payment
status history, and a durable webhook event ledger. Deploy it with `npm run db:deploy` before rolling
out the backend. Sandbox and production use separate credentials and PhonePe
environments. Never put `PHONEPE_CLIENT_SECRET` or webhook credentials in
frontend variables. Configure completed and failed checkout order events in the
PhonePe merchant dashboard.
# Password reset email configuration

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in the backend environment to enable email password reset codes. Codes expire after 10 minutes, allow up to five verification attempts, and are invalidated after use. Set `SMTP_SECURE=true` for implicit TLS (commonly port 465); use `false` for STARTTLS (commonly port 587).
