# Changelog

## Unreleased — 2026-12-26 (bulk booking: no limit on the number of shipments)

- A bulk booking sheet can have any number of rows (it was 100; the file itself may still be up to 5 MB). The sheet is checked a few
  rows at a time and booked five at a time, with a progress bar. If the connection drops while booking, the rows not confirmed are
  listed with a button to finish them; a shipment already booked is never booked twice.
- Requests that find the login expired at the same moment now share one renewal, so a long upload does not sign the customer out.
- Needs the courier-service change `feat/portal-bulk-no-limit` first.

## Unreleased — 2026-12-23 (documents need no dimensions; Select buttons line up)

- Booking a Document no longer asks for length, breadth and height; it is priced on its actual weight. Shipment type now comes
  before the dimensions. A Non-Document (Parcel) still needs them. Needs the courier-service change of the same name first.
- Rates page: the price and Select button stay in the same place on every courier's card, also on one with a minimum-charge note.

## Unreleased — 2026-12-21 (IS008: six labels to an A4 sheet)

- IS008 labels: printing now fits six labels on each A4 sheet (2 columns × 3 rows, 97 × 93 mm inside 7 mm margins), so a
  sheet never spills onto a second page; a 7th label starts the next sheet. Ctrl+P prints the same sheet. The label is re-laid
  for the smaller size: the barcode stays about 90 × 15 mm, fonts and padding are smaller, and nothing was dropped. It now also
  shows the transport mode next to the service and the amount to collect (COD amount, or the freight on a to-pay shipment).
  The label box says "Prints on A4, six labels to a sheet (2 × 3)".

## Unreleased — 2026-12-21 (QA fixes: labels four to an A4, booking refusals shown, Document / Non-Document)

- IS008 labels: printing fits four labels on each A4 sheet (2 × 2, 97 × 140 mm inside 8 mm margins, fixed rows so a sheet never
  spills onto a second page). Ctrl+P / the browser's Print menu on a page with labels now prints the same 2 × 2 sheet instead of
  the page with one label per A4.
- IS006 booking: a refused booking shows the courier's reason on the result page ("Not booked" now says why). On the confirm
  page a refusal (e.g. a short wallet balance) is also shown next to the Book button, with a link to the wallet.
- IS012 Document / Non-Document: the booking form has a Shipment type choice (Non-Document (Parcel) by default, or Document),
  sent as `pkg.shipmentType`; OCCPL Network books it as a document shipment. Shown on the confirm page and in the route banner.
- IS013 Shipments: a line under the tabs says where branch (counter/credit) bookings are, with a link to the "Booked at branch" tab.

## Unreleased — 2026-12-16 (every POD file opens in the popup)

- Proof of delivery: clicking any file opens it in the popup, not only photos. A POD document (PDF) shows in a viewer; a file
  the browser cannot show (HEIC from a phone) shows a "Download to open it" button. Arrows step between all the files.

## Unreleased — 2026-12-15 (POD image popup)

- Proof of delivery: clicking a photo or signature opens it large in a popup with a Download button; arrows (and the ← →
  keys) step between the pictures, and Esc, Close or a click outside shuts it. PDFs and other files still download in place.

## Unreleased — 2026-12-15 (POD download)

- Proof of delivery: clicking a file or "Download POD" saves the file straight away; no new page or tab opens. "Download POD"
  saves the POD document if one was attached, else the delivery photo, else the newest file (file name `POD-<tracking no.>-<n>`).
  The branch-shipment tracking page has the button too. Needs courier-service's POD `downloadUrl`/`filename`.
- A POD file the browser cannot show as a picture (HEIC from a phone, or a link that does not load) shows as a "File" tile
  instead of a broken image.

## Unreleased — 2026-12-15

- Shipments: two tabs, "Booked in the portal" and "Booked at branch" (TBB/counter bookings for the customer, by booking date,
  `?tab=branch`). In both the tracking number is the first column and opens the shipment's tracking page.
- Proof of delivery (booking page and branch-shipment tracking page) shows every file uploaded: delivery photos, signature, proof
  photos and POD/proof documents (PDFs as links), each opening full size; no waiting for POD approval. The printed POD sheet
  includes every photo. Needs courier-service's `branch-shipments` endpoint and POD `files`.

## Unreleased — 2026-12-08

- Bulk booking: a shipment that is booked but has no shipment number yet (it became a pickup request the branch numbers when it
  collects the parcel) now says so — "Booked as a pickup request", the reason from the server (e.g. the pickup pincode has no
  branch), "Not issued yet" in the number column, and a count of such rows. Previously it showed a bare "Booked" and "—".
- The preview shows, under the courier, why a ready row will not get its shipment number at booking, and counts those rows, so the
  customer knows before confirming. Needs courier-service's bulk-booking shipment-number change (`warning` on preview rows).

## 0.11.0 — 2026-10-26

- Wallet (menu "Wallet"): the customer's prepaid balance, the statement (every credit and debit, newest first, paged) and the
  top-up requests. Money is added online with Razorpay ("Pay online"), or by bank transfer / cash: upload the receipt and the courier
  company credits the wallet once they approve the request (a rejection shows its reason). Needs courier-service customer wallets
  (V136, V137). The server credits what the gateway reports as paid, never the browser's figure; if the confirmation call fails after
  a payment the page says the credit still arrives automatically.
- Booking: when the wallet cannot pay (short balance or suspended) the confirmation page says so and links to the wallet; the next
  attempt after a refusal uses a new Idempotency-Key (the refused attempt is recorded as failed under the old one). Whether bookings are
  paid from the wallet at all is a courier-company setting (`CUSTOMER_PORTAL_WALLET_PAYMENT_ENABLED`, off by default).
- Security headers (`docker/security-headers.conf`): Razorpay Checkout needs `https://checkout.razorpay.com` as a script source, its
  frames and API/telemetry hosts, `payment` allowed in the permissions policy and `Cross-Origin-Opener-Policy:
  same-origin-allow-popups` (bank pages open in a popup). Nothing else was loosened.

## 0.10.0 — 2026-10-22

- KYC (menu "KYC"): the business customer verifies e-mail and mobile with a code and uploads the business documents (GST
  certificate, company PAN, business registration, authorised signatory ID and address proof, cancelled cheque); approved
  automatically once everything is done. The dashboard reminds the customer until KYC is complete. Needs courier-service KYC (V133).

## 0.9.0 — 2026-10-22

- Dashboard: colourful tiles (a large gradient total, one colour per stage), a bar chart of shipments by stage and a donut chart of
  their share, all inline SVG in the platform palette (light and dark).

## 0.8.1 — 2026-10-22

- Rate calculator redesigned: the route and package sit in a bar across the top, the rates appear below as a grid of courier cards (three per
  row) with mode filters and a sort (lowest price, fastest, courier name). Stacks to two and one column on smaller screens.
- (An earlier two-column layout of the calculator was replaced by the one above.)

## 0.8.0 — 2026-10-22

- Rate calculator (menu "Rate calculator"): pickup and delivery pincode (city shown as soon as six digits are typed), boxes, total
  weight and value, optional dimensions and cash on delivery, then every connected courier's price in one list with the lowest
  marked, courier logo, delivery days, per-kg rate and a price breakup. "Book" carries the pincodes and package into the booking form.
  Needs the courier-service endpoint `POST /customer-portal/rates/estimate`.

## 0.7.0 — 2026-10-22

- Redesigned to match the OCCPL platform portal ("Sunrise Mesh Glass"): the platform's `--occpl-*` tokens (colour, glass
  surfaces, gradients, radii, shadows, page glow), Outfit typeface, light and dark themes (toggle in the header, follows the
  system until chosen), the platform shell (floating crimson sidebar with white active pill, collapsible to an icon rail,
  drawer on phones; glass header with crimson underline, avatar and sign-out), gradient primary buttons, taller rounded
  inputs with the indigo focus ring, neutral table headers and tinted row hover, and the crimson-topped sign-in card.
- "My customers": a customer can register customers of its own (linked to it as parent by the server); each has its own list of
  addresses, as many as needed (reuses the address book). Pickup and delivery address can no longer be the same place (checked in the
  form and by the server).
- The customer's own brand logo (uploaded in courier-web) replaces the initials badge in the header; their website shows under the greeting (http/https links only).
- The greeting and header use the customer's contact person (else company name) from the profile; an e-mail address is never shown as the name.
- Booking steps are now four: Shipment details, Compare & select (rates and the choice on one page), Confirm booking, Booking result.
- Booking flow: connected progress stepper (gradient track, tick for done steps), section labels on the form cards, rate
  cards with hover and a crimson edge on the chosen one, gradient price, platform-style sticky action bar.
- Courier partner logo on rate options, the confirm screen, booking result, history and detail (`ecb-courier-logo`). The
  logo is the one the company uploaded on the Courier Integrations screen (loaded once from `/customer-portal/courier-logos`);
  a brand-coloured monogram badge shows until one is uploaded.
- Light/dark toggle on the sign-in screens as well as in the signed-in header.
- Icons are inline SVG (`ecb-icon`); the Material Icons font and Google Fonts are gone, so the CSP no longer allows any
  external style or font host. Outfit is bundled.

## 0.6.0 — 2026-10-21

- Branding now matches the OCCPL platform portal: crimson primary (#d61f45 / #b3123a) with the indigo accent (#4338ca),
  the platform's neutrals and status colours (previously indigo primary with a crimson accent). The favicon set is the
  platform's (`favicon.ico`, 32 px, 192 px, Apple touch icon), served from the site root; theme colour is crimson.
- nginx: only hashed build files are cached for a year; the favicon and other unhashed files revalidate.
- Fixed: opening the bare address (`/`) showed the sign-in side panel with no form; it now redirects to the dashboard
  (and to sign-in when signed out).

## 0.5.0 — 2026-10-21 (customer portal phase 6)

- Security headers from one shared include (CSP without inline scripts, Permissions-Policy, COOP), correctly repeated in every
  nginx location; `no-store` on `/api/`; immutable caching for hashed assets; production build no longer inlines critical CSS
  (it needed an inline `onload`).
- Release workflow deploys to the dev server (`courier-deploy.sh portal <sha>`), smoke-tests it (app, config, CSP header,
  backend reachable through `/api`) and can roll back by SHA.
- `docs/SECURITY.md` (controls, tests, residual risks), README deployment section.

## 0.4.0 — 2026-10-21 (customer portal phase 5)

- Shipments: every booking made in the portal, newest first, filter (all, booked, awaiting confirmation, not booked),
  paging; a table on desktop and cards on phones.
- Shipment page: courier and service, tracking number, courier reference, estimated delivery, pickup and delivery,
  parcel, the price confirmed at booking, live tracking from the courier (refresh) and "Download label" (PDF fetched
  through the server; OCCPL network labels are printed at the branch, so none is offered). Clear messages for
  awaiting-confirmation and not-booked bookings, and when the courier has no label or tracking yet.
- Dashboard: tracking numbers open the shipment's status history.
- Profile: address book — add, edit, remove; pincode-based (city and district shown from the pincode); default pickup and
  delivery address. Booking form: "Use a saved address", and the default pickup/delivery address fills an empty form.
- Booking result links to the shipment page. Tests: 30.

## 0.3.0 — 2026-10-21 (customer portal phase 4)

- Confirm booking: courier, full price breakdown, shipment summary, confirmation checkbox, "Book for ₹…".
  One idempotency key per confirmation, reused on every retry, and the button is locked while a request is in flight,
  so repeated clicks or a lost response never create a second booking.
- Booking result: Booked (courier reference, tracking number or "issued when collected"), Not booked (nothing payable,
  choose another courier) or Awaiting confirmation (do not book again; OCCPL confirms with the courier).
- Expired rates and an already-booked quote are explained. Tests: 20.

## 0.2.0 — 2026-10-21 (customer portal phase 3)

- "Compare rates" sends the shipment to courier-service and opens the comparison: every priced courier service
  with delivery estimate (when the courier gives one), chargeable weight, total payable and a full breakdown
  (freight, charges, OCCPL service charge, taxes). Sort by lowest price, fastest delivery or courier name.
- Couriers that could not price the shipment are listed with the reason; an empty result says so.
- Rates show their validity; an expired comparison must be refreshed before a service can be selected.
- Selecting a service keeps the choice for the confirmation step (next phase). The browser never sends a price.
- Shared five-step progress bar. Tests: 16 (sorting, compare request, validation message).

## 0.1.0 — 2026-10-21 (customer portal phase 2)

- New Angular 20 app, same conventions as courier-web, OCCPL indigo/crimson brand, responsive down to phone width.
- Sign-in for customer portal accounts only (a staff login is signed out at once with a clear message), keep-me-signed-in,
  token refresh, sign-out; account activation (`/verify-email`), forgot/reset password by company code.
- Dashboard: total, pending bookings, booked, in transit, delivered, returned, cancelled; recent shipments; Book action.
- Book a shipment, step 1: pickup, delivery and package details with validation (pincode, Indian mobile, weight,
  dimensions, count, value, prepaid/COD); a valid pincode fills the city and shows whether OCCPL's network serves it.
  The draft is kept for the rate comparison step; no prices are shown until the server provides them.
- Profile: company details, billing address and saved addresses (read-only).
- Runtime config (`PORTAL_COMPANY_CODE`, `PORTAL_COMPANY_NAME`, `PORTAL_SUPPORT_EMAIL`), nginx with per-request
  backend resolution and security headers, CI and Release workflows.
- Tests: 11 unit tests (validators, login helpers, auth service incl. staff refusal, booking form).
