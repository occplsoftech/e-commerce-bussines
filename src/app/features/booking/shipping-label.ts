import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { BookingDetail } from '@core/models/portal.model';
import { code128B } from '@shared/utils/code128';

/**
 * A 97 × 93 mm shipping label for a booking (six fit on an A4 sheet, 2 × 3): where it goes, who it is for, a scannable
 * Code 128 of its reference (about 90 mm wide, 15 mm tall), weight, package x of y, service and mode, payment (with the
 * COD / to-pay amount) and the booking date.
 */
@Component({
  selector: 'ecb-shipping-label',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe],
  template: `
    @let b = booking();
    <div class="ecb-label" role="document" [attr.aria-label]="'Shipping label ' + code() + (total() > 1 ? ', package ' + index() + ' of ' + total() : '')">
      <header class="l-head">
        <strong>OCCPL Logistics Pvt Ltd</strong>
        <span class="l-svc">{{ service() }}</span>
        @if (total() > 1) { <em class="l-pkg">{{ index() }} / {{ total() }}</em> }
      </header>

      <section class="l-to">
        <span class="l-k">Deliver to</span>
        <div class="l-name"><span>{{ b.delivery.name }}</span><span class="l-phone">{{ b.delivery.phone }}</span></div>
        <div class="l-addr">{{ b.delivery.address }}</div>
        <div class="l-city"><span>{{ b.delivery.city }}{{ b.delivery.state ? ', ' + b.delivery.state : '' }}</span><strong>{{ b.delivery.pincode }}</strong></div>
      </section>

      <section class="l-code">
        <svg [attr.viewBox]="'-10 0 ' + (barcode().width + 20) + ' 60'" preserveAspectRatio="none" role="img" [attr.aria-label]="code()">
          @for (r of barcode().bars; track r.x) { <rect [attr.x]="r.x" y="0" [attr.width]="r.w" height="60" /> }
        </svg>
        <div class="l-codetext">{{ code() }}</div>
      </section>

      <section class="l-grid">
        <div><span class="l-k">{{ total() > 1 ? 'Total wt' : 'Weight' }}</span><strong>{{ b.parcel?.chargeableWeightKg ?? b.parcel?.actualWeightKg ?? '—' }} kg</strong></div>
        <div><span class="l-k">Packages</span><strong>{{ total() > 1 ? index() + ' of ' + total() : (b.parcel?.packageCount ?? 1) }}</strong></div>
        <div><span class="l-k">Payment</span><strong class="l-pay">{{ payment() }}@if (payAmount(); as amt) { ₹{{ amt | number: '1.0-2' }} }</strong></div>
        <div><span class="l-k">Booked</span><strong>{{ (b.bookedAt || b.createdAt) | date: 'dd MMM yyyy' }}</strong></div>
      </section>

      @if (b.parcel?.contents) { <div class="l-contents"><span class="l-k">Contents</span> {{ b.parcel!.contents }}</div> }

      <section class="l-from">
        <span class="l-k">From</span> <strong>{{ b.pickup.name }}</strong>, {{ b.pickup.phone }}<br>
        {{ b.pickup.address }}, {{ b.pickup.city }} <strong>{{ b.pickup.pincode }}</strong>
      </section>
    </div>
  `,
  styles: [`
    :host { display:block; }
    .ecb-label { box-sizing:border-box; width:97mm; height:93mm; padding:2.5mm 3mm; background:#fff; color:#000; border:1.5px solid #000; display:flex; flex-direction:column; gap:1.2mm;
      overflow:hidden; font:400 8pt/1.2 Arial, Helvetica, sans-serif; }
    .ecb-label > * { flex:none; min-height:0; }
    .l-head { display:flex; justify-content:space-between; align-items:center; gap:2mm; padding-bottom:1mm; border-bottom:1.5px solid #000; }
    .l-head strong { font-size:9pt; letter-spacing:.03em; white-space:nowrap; }
    .l-svc { font-size:7pt; line-height:1.1; text-align:right; margin-left:auto; min-width:0; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; line-clamp:2; overflow:hidden; }
    .l-pkg { font:700 10pt Arial, sans-serif; font-style:normal; padding:0 1.5mm; border:1.5px solid #000; border-radius:1.5mm; white-space:nowrap; flex:none; }
    .l-k { display:block; font-size:5.5pt; font-weight:700; letter-spacing:.08em; text-transform:uppercase; color:#444; }
    .l-to { padding-bottom:1mm; border-bottom:1px dashed #000; }
    .l-name { display:flex; justify-content:space-between; align-items:baseline; gap:2mm; font-size:10pt; font-weight:700; }
    .l-name > span:first-child { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .l-phone { font-size:8.5pt; font-weight:700; white-space:nowrap; flex:none; }
    .l-addr { font-size:8.5pt; line-height:1.15; overflow-wrap:anywhere; display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; line-clamp:3; overflow:hidden; }
    .l-city { display:flex; justify-content:space-between; align-items:baseline; gap:2mm; font-size:8.5pt; }
    .l-city strong { font-size:15pt; letter-spacing:.06em; }
    .l-code svg { display:block; width:100%; height:15mm; fill:#000; }
    .l-codetext { text-align:center; font:700 9pt ui-monospace, Menlo, Consolas, monospace; letter-spacing:.08em; margin-top:.5mm; }
    .l-grid { display:grid; grid-template-columns:.8fr .8fr 1.3fr 1.1fr; gap:1.5mm; padding:1mm 0; border-top:1px solid #000; border-bottom:1px solid #000; }
    .l-grid strong { font-size:8pt; white-space:nowrap; }
    .l-contents { font-size:7pt; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
    .l-contents .l-k { display:inline; margin-right:1mm; }
    .l-from { margin-top:auto; font-size:7pt; line-height:1.2; padding-top:1mm; border-top:1px dashed #000; overflow-wrap:anywhere;
      display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:3; line-clamp:3; overflow:hidden; }
    .l-from .l-k { display:inline; margin-right:1mm; }
  `]
})
export class ShippingLabel {
  readonly booking = input.required<BookingDetail>();
  /** Which package of the shipment this label is for (1-based) and how many there are; every box gets its own label. */
  readonly index = input(1);
  readonly total = input(1);

  /** What the barcode carries: the tracking number once there is one, else the booking reference, else the booking id. */
  protected readonly code = computed(() => {
    const b = this.booking();
    return b.trackingNumber || b.bookingReference || b.bookingId;
  });
  protected readonly barcode = computed(() => code128B(this.code()));
  /** The service and transport mode, after the courier's name, e.g. "OCCPL Network · Express · SURFACE". */
  protected readonly service = computed(() => {
    const b = this.booking();
    return [b.providerName, b.serviceName, b.transportMode].filter(Boolean).join(' · ');
  });
  protected readonly payment = computed(() => {
    const mode = this.booking().parcel?.paymentMode;
    return mode === 'COD' ? 'COD' : mode === 'TOPAY' ? 'TO PAY' : 'PREPAID';
  });
  /** What the courier collects at the door: the COD amount, or the freight on a to-pay shipment; null when nothing is collected. */
  protected readonly payAmount = computed(() => {
    const b = this.booking();
    const mode = b.parcel?.paymentMode;
    const amt = mode === 'COD' ? b.codAmount : mode === 'TOPAY' ? b.totalAmount : null;
    return amt && amt > 0 ? amt : null;
  });
}
