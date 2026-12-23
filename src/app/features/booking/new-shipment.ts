import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { Icon } from '@shared/components/icon';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BookingDraftService, ShipmentDraft } from './booking-draft.service';
import { PartyFields } from './party-fields';
import { BookingSteps } from './booking-steps';
import { BannerChip, RouteBanner } from './route-banner';
import { PhotoPicker } from './photo-picker';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { PortalService } from '@core/services/portal.service';
import { BookingDetail, PortalAddress } from '@core/models/portal.model';
import { OrdersService } from '@features/orders/orders.service';
import { differentAddresses, mobileValidator, normaliseMobile, pincodeValidator, positiveNumber, wholeNumber } from './booking-validators';

/**
 * Step 1 of booking: pickup, delivery and package. "Compare rates" validates, keeps the draft and asks the
 * server to price it with every courier (prices always come from the server, never from here).
 */
/** The package as sent for rates: the COD amount only on a COD shipment where one was entered (never a price). */
function packageOf(p: Record<string, unknown>): ShipmentDraft['package'] {
  const { codAmount, ...all } = p;
  // a document has no dimensions, even if some were typed before Document was chosen
  const rest: Record<string, unknown> = all['shipmentType'] === 'DOCUMENT' ? { ...all, length: null, breadth: null, height: null } : all;
  return (rest['paymentMode'] === 'COD' && codAmount != null && codAmount !== '' ? { ...rest, codAmount } : rest) as unknown as ShipmentDraft['package'];
}

@Component({
  selector: 'ecb-new-shipment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, ReactiveFormsModule, PartyFields, BookingSteps, RouteBanner, PhotoPicker],
  template: `
    <section class="page">
      <div class="page__head" data-icon="add_box">
        <div>
          <h1 class="text-display">{{ returnOf() ? 'Book a return pickup' : orderNumber() ? 'Book order ' + orderNumber() : 'Book a shipment' }}</h1>
          <p class="text-caption">{{ returnOf() ? 'We collect the parcel from your buyer and bring it back to you, on OCCPL Network. Prepaid from your wallet.'
            : orderNumber() ? 'Filled in from your order. Check the pickup address and the parcel, then compare rates.'
            : 'Tell us where it is going and what it is. Fields marked * are required.' }}</p>
        </div>
      </div>

      <ecb-booking-steps [current]="0" />
      <ecb-route-banner [fromPin]="v().pickup?.pincode" [fromPlace]="place(v().pickup)" [toPin]="v().delivery?.pincode" [toPlace]="place(v().delivery)" [chips]="chips()" />

      <form [formGroup]="form" (ngSubmit)="compare()" novalidate class="form">
        <div class="grid-2 parties">
          <ecb-party-fields [group]="form.controls.pickup" title="Pickup" prefix="pickup" [saved]="pickupAddresses()" kind="pickup" />
          <ecb-party-fields [group]="form.controls.delivery" title="Delivery" nameLabel="Recipient name" prefix="delivery"
            [saved]="deliveryAddresses()" kind="delivery" />
        </div>

        <fieldset class="app-card pkg" formGroupName="package" aria-label="Package">
          <div class="head">
            <span class="chip"><ecb-icon name="inventory_2" /></span>
            <span><strong>Package</strong><small>What you are sending</small></span>
          </div>

          <div class="grid-3">
            <div class="field">
              <label for="weight">Actual weight (kg) <span class="req">*</span></label>
              <span class="wrap"><ecb-icon name="scale" /><input id="weight" type="number" step="0.001" min="0" formControlName="actualWeightKg" inputmode="decimal" placeholder="0.5" [class.invalid]="bad('package.actualWeightKg')" /></span>
              @if (bad('package.actualWeightKg')) { <span class="error">More than 0, up to 1000 kg, 3 decimals.</span> }
            </div>
            <div class="field">
              <label for="count">Number of packages <span class="req">*</span></label>
              <span class="stepper">
                <button type="button" aria-label="One package fewer" (click)="bump(-1)"><ecb-icon name="remove" /></button>
                <input id="count" type="number" step="1" min="1" formControlName="packageCount" inputmode="numeric" [class.invalid]="bad('package.packageCount')" />
                <button type="button" aria-label="One package more" (click)="bump(1)"><ecb-icon name="add" /></button>
              </span>
              @if (bad('package.packageCount')) { <span class="error">1 to 999.</span> }
            </div>
            <div class="field">
              <label for="value">Shipment value (₹) <span class="req">*</span></label>
              <span class="wrap"><span class="rs">₹</span><input id="value" type="number" step="0.01" min="0" formControlName="declaredValue" inputmode="decimal" placeholder="1000" [class.invalid]="bad('package.declaredValue')" /></span>
              @if (bad('package.declaredValue')) { <span class="error">More than 0, 2 decimals.</span> }
            </div>
          </div>

          <div class="field">
            <span class="lbl">Shipment type <span class="req">*</span></span>
            <span class="seg seg--sm" role="radiogroup" aria-label="Shipment type">
              <button type="button" role="radio" [attr.aria-checked]="!isDocument()" [class.on]="!isDocument()" (click)="setType('NON_DOCUMENT')">Non-Document (Parcel)</button>
              <button type="button" role="radio" [attr.aria-checked]="isDocument()" [class.on]="isDocument()" (click)="setType('DOCUMENT')">Document</button>
            </span>
          </div>

          @if (isDocument()) {
            <p class="hint"><ecb-icon name="description" /> No dimensions needed for a document. It is priced on its actual weight.</p>
          } @else {
            <div class="dims">
              <svg class="dims__box" viewBox="0 0 120 96" aria-hidden="true">
                <path d="M18 34 60 14l42 20v42L60 90 18 76z" fill="var(--occpl-color-info-surface)" stroke="var(--occpl-color-accent)" stroke-width="2" stroke-linejoin="round" />
                <path d="M18 34l42 20 42-20M60 54v36" fill="none" stroke="var(--occpl-color-accent)" stroke-width="2" stroke-linejoin="round" />
                <text x="30" y="92" font-size="11" font-weight="700" fill="var(--occpl-color-primary)">L</text>
                <text x="104" y="88" font-size="11" font-weight="700" fill="var(--occpl-color-primary)">B</text>
                <text x="108" y="56" font-size="11" font-weight="700" fill="var(--occpl-color-primary)">H</text>
              </svg>
              <div class="dims__fields">
                <div class="grid-4">
                  <div class="field">
                    <label for="len">Length <span class="req">*</span></label>
                    <input id="len" type="number" step="0.1" min="0" formControlName="length" inputmode="decimal" placeholder="30" [class.invalid]="bad('package.length')" />
                  </div>
                  <div class="field">
                    <label for="bre">Breadth <span class="req">*</span></label>
                    <input id="bre" type="number" step="0.1" min="0" formControlName="breadth" inputmode="decimal" placeholder="20" [class.invalid]="bad('package.breadth')" />
                  </div>
                  <div class="field">
                    <label for="hei">Height <span class="req">*</span></label>
                    <input id="hei" type="number" step="0.1" min="0" formControlName="height" inputmode="decimal" placeholder="10" [class.invalid]="bad('package.height')" />
                  </div>
                  <div class="field">
                    <span class="lbl">Unit</span>
                    <span class="seg seg--sm" role="radiogroup" aria-label="Dimension unit">
                      <button type="button" role="radio" [attr.aria-checked]="v().package?.dimensionUnit !== 'IN'" [class.on]="v().package?.dimensionUnit !== 'IN'" (click)="setUnit('CM')">cm</button>
                      <button type="button" role="radio" [attr.aria-checked]="v().package?.dimensionUnit === 'IN'" [class.on]="v().package?.dimensionUnit === 'IN'" (click)="setUnit('IN')">in</button>
                    </span>
                  </div>
                </div>
                @if (dimsBad()) { <span class="error">Each dimension must be more than 0 and at most 500, with 1 decimal.</span> }
                <p class="hint"><ecb-icon name="straighten" /> Dimensions are per package. Each courier works out its own volumetric weight; the chargeable weight is shown with every rate.</p>
              </div>
            </div>
          }

          <div class="field">
            <label for="contents">Contents <span class="req">*</span></label>
            <input id="contents" formControlName="contents" maxlength="200" placeholder="e.g. Cotton garments" [class.invalid]="bad('package.contents')" />
            @if (bad('package.contents')) { <span class="error">Describe what is being shipped.</span> }
          </div>

          <ecb-photo-picker />

          <div class="field">
            <span class="lbl">Payment mode <span class="req">*</span></span>
            <span class="pay" role="radiogroup" aria-label="Payment mode">
              <button type="button" role="radio" [attr.aria-checked]="mode() === 'PREPAID'" [class.on]="mode() === 'PREPAID'" (click)="setMode('PREPAID')">
                <span class="pay__ico"><ecb-icon name="account_balance_wallet" /></span>
                <span><strong>Prepaid</strong><small>Freight comes from your wallet when you book</small></span>
              </button>
              <button type="button" role="radio" [attr.aria-checked]="mode() === 'TOPAY'" [class.on]="mode() === 'TOPAY'" [disabled]="!!returnOf()" (click)="setMode('TOPAY')">
                <span class="pay__ico"><ecb-icon name="sell" /></span>
                <span><strong>To Pay</strong><small>The receiver pays the freight on delivery (OCCPL Network only)</small></span>
              </button>
              <button type="button" role="radio" [attr.aria-checked]="mode() === 'COD'" [class.on]="mode() === 'COD'" [disabled]="!!returnOf()" (click)="setMode('COD')">
                <span class="pay__ico"><ecb-icon name="payments" /></span>
                <span><strong>Cash on delivery</strong><small>The receiver pays the shipment value on delivery</small></span>
              </button>
            </span>
            <span class="hint">COD is offered only by couriers that support it. To Pay is offered by OCCPL Network only.</span>
            @if (cod()) {
              <div class="field codfield">
                <label for="cod">Amount to collect from the receiver (₹)</label>
                <span class="wrap"><span class="rs">₹</span><input id="cod" type="number" step="0.01" min="0" formControlName="codAmount" inputmode="decimal"
                  [placeholder]="v().package?.declaredValue ?? 'Same as shipment value'" [class.invalid]="bad('package.codAmount')" /></span>
                <span class="hint">Leave empty to collect the shipment value. After delivery this amount is credited to your wallet.</span>
                @if (bad('package.codAmount')) { <span class="error">More than 0, 2 decimals.</span> }
              </div>
            }
          </div>

          @if (!returnOf()) {
            <label class="install">
              <input type="checkbox" [formControl]="form.controls.installationRequired" />
              <span><strong>Installation required</strong>
                <small>Our delivery person installs it at delivery. Offered by OCCPL Network only; the installation charge is added once it is done.</small></span>
            </label>
          }
        </fieldset>

        @if (sameAddress()) { <p class="alert alert--error" role="alert">Pickup and delivery address cannot be the same. Enter the address the parcel is going to.</p> }
        @if (notice()) { <p class="alert alert--info" role="status">{{ notice() }}</p> }

        <div class="actions">
          <button class="btn btn--ghost" type="button" (click)="reset()">Clear</button>
          <button class="btn btn--primary btn--cta" type="submit" [disabled]="comparing()">
            {{ comparing() ? 'Asking couriers…' : 'Compare rates' }} <ecb-icon name="arrow_forward" />
          </button>
        </div>
      </form>
    </section>
  `,
  styles: [`
    .codfield { margin-top:12px; max-width:360px; }
    .install { display:flex; gap:10px; align-items:flex-start; margin-top:16px; padding:12px 14px; border:1px solid var(--surface-border); border-radius:var(--occpl-radius-md); cursor:pointer; font:400 17px var(--font-sans); }
    .install input { margin-top:3px; width:16px; height:16px; flex:none; }
    .install span { display:flex; flex-direction:column; gap:2px; }
    .install small { font:400 15px var(--font-sans); color:var(--content-muted); }
    .form { display:flex; flex-direction:column; gap:20px; }
    .parties { align-items:start; }
    .pkg { border:1px solid var(--surface-border); border-top:4px solid var(--occpl-color-primary); padding:22px 22px 26px; margin:0; display:flex; flex-direction:column; gap:18px; min-width:0; }
    .head { display:flex; align-items:center; gap:12px; padding:0 8px; }
    .head strong { display:block; font:700 calc(1.1rem + 3px) var(--font-display); }
    .head small { display:block; font:400 calc(.8rem + 3px) var(--font-sans); color:var(--content-muted); }
    .chip { display:grid; place-items:center; width:2.6rem; height:2.6rem; border-radius:14px; background:var(--occpl-gradient-button); color:#fff; font-size:calc(1.25rem + 3px); box-shadow:0 6px 16px rgb(214 31 69 / 28%); }
    .grid-3 { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:16px; }
    .wrap { position:relative; display:block; }
    .wrap ecb-icon, .wrap .rs { position:absolute; left:12px; top:50%; transform:translateY(-50%); color:var(--content-muted); font:700 calc(1rem + 3px) var(--font-sans); pointer-events:none; }
    .wrap input { padding-left:38px; width:100%; }
    .stepper { display:flex; align-items:stretch; gap:0; border:1px solid var(--surface-border); border-radius:var(--r-field); overflow:hidden; background:var(--surface); }
    .stepper input { border:0; text-align:center; flex:1; min-width:0; box-shadow:none; border-radius:0; font-weight:700; }
    .stepper button { width:2.8rem; border:0; background:var(--occpl-color-neutral-surface); color:var(--occpl-color-primary); cursor:pointer; font-size:calc(1.1rem + 3px); }
    .stepper button:hover { background:var(--occpl-color-info-surface); }
    .dims { display:grid; grid-template-columns:132px minmax(0,1fr); gap:20px; align-items:center; padding:16px; border:1px dashed var(--surface-border); border-radius:var(--r-card); background:var(--occpl-color-neutral-surface); }
    .dims__box { width:120px; height:96px; }
    .lbl { font:600 calc(.85rem + 3px) var(--font-sans); }
    .seg { display:inline-flex; width:max-content; padding:3px; border-radius:999px; background:var(--surface); border:1px solid var(--surface-border); }
    .seg button { border:0; background:transparent; padding:.45rem 1rem; border-radius:999px; font:700 calc(.85rem + 3px) var(--font-sans); color:var(--content-muted); cursor:pointer; }
    .seg button.on { background:var(--occpl-gradient-button); color:#fff; box-shadow:0 4px 12px rgb(214 31 69 / 25%); }
    .pay { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:12px; }
    .pay button { display:flex; align-items:center; gap:14px; text-align:left; padding:14px 16px; border-radius:var(--r-card); border:2px solid var(--surface-border); background:var(--surface); cursor:pointer; transition:border-color .15s, box-shadow .15s, transform .15s; color:var(--content-fg); }
    .pay button:hover { transform:translateY(-1px); box-shadow:var(--shadow-sm); }
    .pay button.on { border-color:var(--occpl-color-primary); box-shadow:0 0 0 4px var(--occpl-color-info-surface); }
    .pay strong { display:block; font:700 calc(.95rem + 3px) var(--font-sans); }
    .pay small { display:block; font:400 calc(.78rem + 3px) var(--font-sans); color:var(--content-muted); }
    .pay__ico { display:grid; place-items:center; width:2.6rem; height:2.6rem; border-radius:12px; background:var(--occpl-color-info-surface); color:var(--occpl-color-accent); font-size:calc(1.25rem + 3px); flex:none; }
    .pay button.on .pay__ico { background:var(--occpl-gradient-button); color:#fff; }
    .error { font:500 15px var(--font-sans); color:var(--danger); }
    .hint { font:400 15px var(--font-sans); color:var(--content-muted); margin:0; display:flex; gap:6px; align-items:flex-start; }
    .actions { display:flex; justify-content:flex-end; gap:12px; flex-wrap:wrap; }
    .btn--cta { padding-inline:2rem; font-size:calc(1.05rem + 3px); box-shadow:0 10px 24px rgb(214 31 69 / 30%); }
    @media (max-width: 760px) { .grid-3 { grid-template-columns:1fr; } .dims { grid-template-columns:1fr; justify-items:center; } .dims__fields { width:100%; } .pay { grid-template-columns:1fr; } }
    @media (max-width: 1100px) and (min-width: 761px) { .pay { grid-template-columns:1fr; } }
    @media (max-width: 560px) { .actions .btn { flex:1; } }
  `]
})
export class NewShipment implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly drafts = inject(BookingDraftService);
  private readonly portal = inject(PortalService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly orders = inject(OrdersService);
  /** The delivered booking this return pickup brings back; null for a normal booking. */
  readonly returnOf = signal<string | null>(null);
  /** The inbox order being booked (13.3); null otherwise. */
  readonly orderId = signal<string | null>(null);
  readonly orderNumber = signal<string | null>(null);
  /** Saved addresses offered in each half of the form; loading them is optional. */
  readonly pickupAddresses = signal<PortalAddress[]>([]);
  readonly deliveryAddresses = signal<PortalAddress[]>([]);
  readonly comparing = signal(false);
  readonly notice = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    pickup: this.party(),
    delivery: this.party(),
    package: this.fb.group({
      actualWeightKg: this.fb.control<number | null>(null, [Validators.required, positiveNumber(1000, 3)]),
      length: this.fb.control<number | null>(null, [Validators.required, positiveNumber(500, 1)]),
      breadth: this.fb.control<number | null>(null, [Validators.required, positiveNumber(500, 1)]),
      height: this.fb.control<number | null>(null, [Validators.required, positiveNumber(500, 1)]),
      dimensionUnit: this.fb.nonNullable.control<'CM' | 'IN'>('CM'),
      packageCount: this.fb.control<number | null>(1, [Validators.required, wholeNumber(1, 999)]),
      contents: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(200)]),
      declaredValue: this.fb.control<number | null>(null, [Validators.required, positiveNumber(10_000_000, 2)]),
      paymentMode: this.fb.nonNullable.control<'PREPAID' | 'COD' | 'TOPAY'>('PREPAID'),
      shipmentType: this.fb.nonNullable.control<'DOCUMENT' | 'NON_DOCUMENT'>('NON_DOCUMENT'),
      codAmount: this.fb.control<number | null>(null, [positiveNumber(10_000_000, 2)])
    }),
    installationRequired: this.fb.nonNullable.control(false)
  }, { validators: differentAddresses });

  /** The form as it is being filled in, for the route banner and the volumetric hint. */
  protected readonly v = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly cod = computed(() => this.v().package?.paymentMode === 'COD');
  protected readonly topay = computed(() => this.v().package?.paymentMode === 'TOPAY');
  protected readonly mode = computed(() => this.v().package?.paymentMode ?? 'PREPAID');
  protected readonly isDocument = computed(() => this.v().package?.shipmentType === 'DOCUMENT');

  protected readonly chips = computed<BannerChip[]>(() => {
    const p = this.v().package;
    const out: BannerChip[] = [];
    if (p?.actualWeightKg) out.push({ icon: 'scale', text: `${p.actualWeightKg} kg` });
    if (p?.packageCount) out.push({ icon: 'inventory_2', text: `${p.packageCount} package${Number(p.packageCount) === 1 ? '' : 's'}` });
    const vol = this.volumetric();
    if (vol) out.push({ icon: 'straighten', text: `${vol} kg volumetric` });
    if (p?.shipmentType === 'DOCUMENT') out.push({ icon: 'description', text: 'Document' });
    out.push(this.cod() ? { icon: 'payments', text: 'Cash on delivery' } : this.topay() ? { icon: 'sell', text: 'To Pay' } : { icon: 'account_balance_wallet', text: 'Prepaid' });
    return out;
  });

  /** Volumetric weight of one package (L×B×H ÷ 5000, in cm), shown only once all three sizes are valid. */
  private volumetric(): string | null {
    const p = this.v().package;
    const f = p?.dimensionUnit === 'IN' ? 2.54 : 1;
    const [l, b, h] = [p?.length, p?.breadth, p?.height].map((x) => Number(x) * f);
    if (!(l > 0 && b > 0 && h > 0)) return null;
    return (Math.round((l * b * h) / 5000 * 1000) / 1000).toString();
  }

  protected place(p: { city?: string; state?: string } | undefined): string {
    return [p?.city, p?.state].filter((x) => !!x).join(', ');
  }

  protected bump(by: number): void {
    const c = this.form.controls.package.controls.packageCount;
    c.setValue(Math.max(1, Math.min(999, Number(c.value ?? 1) + by)));
    c.markAsDirty();
  }
  protected setMode(m: 'PREPAID' | 'COD' | 'TOPAY'): void {
    if (this.returnOf() && m !== 'PREPAID') return; // a return pickup is prepaid from the wallet
    this.form.controls.package.controls.paymentMode.setValue(m);
  }
  protected setType(t: 'DOCUMENT' | 'NON_DOCUMENT'): void { this.form.controls.package.controls.shipmentType.setValue(t); }
  protected setUnit(u: 'CM' | 'IN'): void { this.form.controls.package.controls.dimensionUnit.setValue(u); }

  constructor() {
    // Before the draft is restored, so a document in it needs no dimensions either. Disabled fields are not validated.
    const p = this.form.controls.package.controls;
    p.shipmentType.valueChanges.pipe(takeUntilDestroyed()).subscribe((t) => {
      for (const c of [p.length, p.breadth, p.height]) {
        if (t === 'DOCUMENT') c.disable({ emitEvent: false }); else c.enable({ emitEvent: false });
      }
    });
    const draft = this.drafts.draft();
    if (draft) this.form.patchValue(draft);
  }

  private party() {
    return this.fb.nonNullable.group({
      name: ['', [Validators.required, Validators.maxLength(100)]],
      phone: ['', [Validators.required, mobileValidator]],
      address: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(300)]],
      pincode: ['', [Validators.required, pincodeValidator]],
      city: ['', [Validators.required, Validators.maxLength(80)]],
      state: ['', [Validators.required, Validators.maxLength(80)]]
    });
  }

  ngOnInit(): void {
    const ret = this.route.snapshot.queryParamMap.get('returnOf');
    if (ret) this.startReturn(ret);
    const order = this.route.snapshot.queryParamMap.get('order');
    if (order && !ret) this.startOrder(order);
    this.portal.addresses().subscribe({
      next: (list) => {
        this.pickupAddresses.set(list.filter((a) => a.addressUsage !== 'DELIVERY'));
        this.deliveryAddresses.set(list.filter((a) => a.addressUsage !== 'PICKUP'));
      },
      error: () => undefined
    });
  }

  /** A return pickup: the buyer becomes the pickup, the customer's own address the delivery; same parcel; prepaid only. */
  private startReturn(bookingId: string): void {
    this.returnOf.set(bookingId);
    this.portal.booking(bookingId).subscribe({
      next: (b) => {
        const party = (p: BookingDetail['pickup']) => ({ name: p.name ?? '', phone: p.phone ?? '', address: p.address ?? '',
          pincode: p.pincode ?? '', city: p.city ?? '', state: p.state ?? '' });
        const parcel = b.parcel;
        this.form.patchValue({
          pickup: party(b.delivery), delivery: party(b.pickup),
          package: {
            actualWeightKg: parcel?.actualWeightKg ?? null, length: parcel?.length ?? null, breadth: parcel?.breadth ?? null,
            height: parcel?.height ?? null, dimensionUnit: parcel?.dimensionUnit === 'IN' ? 'IN' : 'CM',
            packageCount: parcel?.packageCount ?? 1, contents: parcel?.contents ?? '', declaredValue: parcel?.declaredValue ?? null,
            // only a document is booked without dimensions
            shipmentType: parcel && parcel.length == null ? 'DOCUMENT' : 'NON_DOCUMENT',
            paymentMode: 'PREPAID', codAmount: null
          }
        });
      },
      error: () => this.notice.set('The original booking could not be loaded. Fill in the details below.')
    });
  }

  /** Booking an inbox order: the buyer, parcel and payment come from the order; the pickup is the customer's own (as last used). */
  private startOrder(id: string): void {
    this.orderId.set(id);
    this.fillPickupFromProfile();
    this.orders.get(id).subscribe({
      next: (o) => {
        this.orderNumber.set(o.orderNumber);
        this.form.patchValue({
          delivery: { name: o.buyer.name, phone: o.buyer.phone, address: o.buyer.address, pincode: o.buyer.pincode,
            city: o.buyer.city ?? '', state: o.buyer.state ?? '' },
          package: { actualWeightKg: o.parcel.weightKg, length: o.parcel.lengthCm, breadth: o.parcel.breadthCm, height: o.parcel.heightCm,
            dimensionUnit: 'CM', packageCount: o.parcel.count, contents: o.parcel.contents, declaredValue: o.parcel.declaredValue,
            paymentMode: o.payment.mode, codAmount: o.payment.mode === 'COD' ? o.payment.codAmount : null }
        });
        if (o.status !== 'NEW') this.notice.set(`Order ${o.orderNumber} is already ${o.status.toLowerCase()}.`);
      },
      error: () => this.notice.set('The order could not be loaded.')
    });
  }

  /**
   * The pickup for an order: the customer's own contact and default pickup address (as "Book selected" uses), filling only what is
   * still empty, so a pickup typed earlier is kept.
   */
  private fillPickupFromProfile(): void {
    this.portal.profile().subscribe({
      next: (p) => {
        const pick = this.form.controls.pickup;
        const empty = (k: 'name' | 'phone' | 'address' | 'pincode' | 'city') => !String(pick.controls[k].value ?? '').trim();
        const name = (p.contactPerson ?? '').trim() || (p.companyName ?? '').trim();
        if (empty('name') && name) pick.controls.name.setValue(name.slice(0, 100));
        if (empty('phone') && p.mobile) pick.controls.phone.setValue(normaliseMobile(p.mobile));
        const a = p.addresses?.find((x) => x.defaultPickup) ?? p.addresses?.find((x) => x.addressUsage !== 'DELIVERY');
        if (a && empty('address') && empty('pincode')) {
          const line = [a.addressLine1, a.addressLine2, a.landmark ? 'Near ' + a.landmark : null].filter((x) => !!x).join(', ');
          pick.patchValue({ address: line.slice(0, 300), pincode: a.pincode ?? '', city: a.city ?? '' });
        }
      },
      error: () => undefined
    });
  }

  bad(path: string): boolean {
    const c = this.form.get(path)!;
    return c.invalid && (c.touched || c.dirty);
  }

  /** True once both addresses are filled in and identical (shown at once, not only after a failed submit). */
  sameAddress(): boolean {
    return !!this.form.errors?.['sameAddress'];
  }

  dimsBad(): boolean {
    return ['length', 'breadth', 'height'].some((f) => this.bad('package.' + f));
  }

  compare(): void {
    this.notice.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.notice.set(this.sameAddress() ? null : 'Please correct the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    const draft: ShipmentDraft = {
      pickup: { ...v.pickup, phone: normaliseMobile(v.pickup.phone) },
      delivery: { ...v.delivery, phone: normaliseMobile(v.delivery.phone) },
      package: packageOf(this.returnOf() ? { ...v.package, paymentMode: 'PREPAID' } : v.package),
      returnOfBookingId: this.returnOf(),
      orderId: this.orderId(),
      installationRequired: !this.returnOf() && v.installationRequired
    };
    this.drafts.save(draft);
    this.comparing.set(true);
    this.portal.compareRates(draft).subscribe({
      next: (quote) => this.router.navigate(['/book/rates', quote.quoteId]),
      error: (e: HttpErrorResponse) => {
        this.comparing.set(false);
        this.notice.set(e.status === 400 || e.status === 422 || e.status === 429
          ? (e.error?.message ?? 'Please check the shipment details.')
          : 'Rates could not be compared right now. Please try again.');
      }
    });
  }

  reset(): void {
    this.form.reset();
    this.drafts.clear();
    this.notice.set(null);
  }
}
