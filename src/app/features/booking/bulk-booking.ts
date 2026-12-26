import { ChangeDetectionStrategy, Component, DestroyRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CurrencyPipe, NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NotificationService } from '@core/services/notification.service';
import { Icon } from '@shared/components/icon';
import { errorMessage, saveBlob } from '@shared/utils/http-error';
import { Observable, bufferCount, catchError, concatMap, from, map, mergeMap, of, retry, switchMap, tap, toArray } from 'rxjs';
import { PortalService } from '@core/services/portal.service';
import { BookingDetail } from '@core/models/portal.model';
import { BulkBookingService, BulkItem, BulkPreview, BulkResult, BulkRow, SheetRow } from './bulk-booking.service';
import { ShippingLabel } from './shipping-label';
import { CustomerNameStore } from '@core/services/customer-name.store';
import { printLabels } from './label-sheet';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const MAX_BYTES = 5 * 1024 * 1024;
/** How many shipments are loaded at once for printing (a sheet can have any number). */
const LABEL_LOADS_AT_ONCE = 6;
/** How many rows are priced at the same time: each one may ask outside couriers. */
const CHECKS_AT_ONCE = 4;
/** Rows booked per request, one request after the other: few enough that a slow courier cannot time the request out. */
const BOOK_PER_REQUEST = 5;
const NOT_CHECKED = 'This row could not be checked. Click Edit, then Save and re-check.';
const NOT_CONFIRMED = 'The server did not answer. Use the button below to finish it; a shipment already booked is not booked twice.';
const NOT_SENT = 'Not sent yet, because the connection was lost. Use the button below to finish it.';

/**
 * Book many shipments from one Excel sheet: download the template, upload it, see every row checked and priced (the customer's own
 * business rate where there is one, otherwise the cheapest courier allowed), tick what to book, confirm. Nothing is booked before the
 * confirm; rows then book independently, with the same wallet / To Pay / credit rules as a single booking.
 */
@Component({
  selector: 'ecb-bulk-booking',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // leaving the page would lose the check, or the list of what was booked
  host: { '(window:beforeunload)': 'warnBeforeLeaving($event)' },
  imports: [Icon, CurrencyPipe, NgTemplateOutlet, RouterLink, FormsModule, ShippingLabel],
  template: `
    <ng-template #bar>
      @if (progress(); as g) {
        <div class="progress" role="status">
          <progress [value]="g.done" [max]="g.total" [attr.aria-label]="g.label"></progress>
          <span>{{ g.label }} {{ g.done }} of {{ g.total }}. Keep this page open.</span>
        </div>
      }
    </ng-template>
    <section class="page">
      <div class="page__head" data-icon="upload">
        <div>
          <h1 class="text-display">Bulk booking</h1>
          <p class="text-caption">Upload an Excel sheet with one row per shipment. You see every row checked and priced before anything is booked.</p>
        </div>
        <button type="button" class="btn btn--ghost" (click)="downloadTemplate()"><ecb-icon name="download" /> Download template</button>
      </div>

      @if (error()) { <p class="alert alert--error" role="alert">{{ error() }}</p> }

      @if (!results()) {
        <article class="app-card drop">
          <ecb-icon name="upload" />
          <p><strong>Choose your filled .xlsx file</strong></p>
          <p class="text-caption">One row per shipment, any number of rows. Use the template as it is: do not rename or remove its columns.</p>
          <input #f type="file" [accept]="accept" hidden (change)="pick(f)" />
          <button type="button" class="btn btn--primary" [disabled]="busy()" (click)="f.click()">{{ busy() && !preview() ? 'Checking…' : (preview() ? 'Choose another file' : 'Choose file') }}</button>
          @if (progress() && !preview()) { <ng-container [ngTemplateOutlet]="bar" /> }
        </article>
      }

      @if (preview(); as p) {
        @if (!results()) {
          <article class="app-card box">
            <div class="sum">
              <span><strong>{{ p.okCount }}</strong> ready</span>
              <span [class.bad]="p.errorCount > 0"><strong>{{ p.errorCount }}</strong> with errors</span>
              @if (warnedCount() > 0) { <span class="warn"><strong>{{ warnedCount() }}</strong> without a shipment number yet</span> }
              @if (showAmounts()) { <span>Selected total <strong class="num-tabular">{{ selectedTotal() | currency: 'INR' : 'symbol' : '1.2-2' }}</strong></span> }
            </div>
            <div class="scroll">
              <table>
                <thead><tr><th></th><th>Row</th><th>To</th><th>Pincode</th><th>Weight</th><th>Payment</th><th>Courier</th><th>Priced at</th>@if (showAmounts()) { <th class="r">Total</th> }<th></th></tr></thead>
                <tbody>
                  @for (r of p.rows; track r.row) {
                    <tr [class.err]="!r.ok">
                      <td>@if (r.ok) { <input type="checkbox" [checked]="picked().has(r.row)" (change)="toggle(r.row)" [attr.aria-label]="'Book row ' + r.row" /> }</td>
                      <td>{{ r.row }}</td>
                      <td class="wrap">{{ r.deliveryName || '—' }}</td>
                      <td>{{ r.deliveryPincode || '—' }}</td>
                      <td>{{ r.weightKg ?? '—' }}</td>
                      <td>{{ r.paymentMode }}</td>
                      @if (r.ok) {
                        <td class="wrap">{{ r.providerName }} · {{ r.serviceName }}
                          @if (r.warning) { <span class="note" role="note">{{ r.warning }}</span> }</td>
                        <td class="wrap">{{ r.basis === 'BUSINESS_RATE' ? 'Your business rate' : 'Cheapest courier' }}</td>
                        @if (showAmounts()) { <td class="r num-tabular">{{ r.total | currency: 'INR' : 'symbol' : '1.2-2' }}</td> }
                      } @else {
                        <td [attr.colspan]="showAmounts() ? 3 : 2" class="msg">{{ r.error }}</td>
                      }
                      <td><button type="button" class="link" (click)="edit(r)">{{ editing() === r.row ? 'Close' : 'Edit' }}</button></td>
                    </tr>

                  }
                </tbody>
              </table>
            </div>
            @if (editing() !== null) {
              <section class="editor" aria-label="Edit row">
                <h2 class="editor__title">Edit row {{ editing() }}</h2>
                <div class="grid">
                  @for (k of draftKeys(); track k) {
                    <label><span>{{ k }}</span><input type="text" [ngModel]="draft()[k]" (ngModelChange)="setDraft(k, $event)" [name]="k" /></label>
                  }
                </div>
                <div class="actions">
                  <button type="button" class="btn btn--primary" [disabled]="busy()" (click)="recheck(editing()!)">{{ busy() ? 'Checking…' : 'Save and re-check' }}</button>
                  <button type="button" class="btn btn--ghost" (click)="closeEditor()">Cancel</button>
                </div>
              </section>
            }
            @if (p.errorCount > 0) { <p class="alert alert--warn">Click Edit on a row to fix it here, or fix your sheet and upload it again. Only the ready rows are booked.</p> }
            <div class="actions">
              <button type="button" class="btn btn--primary" [disabled]="busy() || picked().size === 0" (click)="confirm()">
                {{ busy() ? 'Booking…' : 'Book ' + picked().size + ' shipment' + (picked().size === 1 ? '' : 's') }}
              </button>
            </div>
            <ng-container [ngTemplateOutlet]="bar" />
          </article>
        }
      }

      @if (results(); as rs) {
        <article class="app-card box">
          <div class="sum">
            <span><strong>{{ bookedCount() }}</strong> booked</span>
            <span [class.bad]="rs.length - bookedCount() > 0"><strong>{{ rs.length - bookedCount() }}</strong> not booked</span>
            @if (withoutNumberCount() > 0) { <span class="warn"><strong>{{ withoutNumberCount() }}</strong> waiting for a shipment number</span> }
          </div>
          <div class="scroll">
            <table class="small">
              <thead><tr><th>Row</th><th>Result</th><th>Tracking number</th><th>Reference</th></tr></thead>
              <tbody>
                @for (r of rs; track r.row) {
                  <tr [class.err]="!r.booked" [class.pending]="r.booked && !r.awb">
                    <td>{{ r.row }}</td>
                    @if (r.booked && !r.awb) {
                      <td class="wrap"><strong>Booked as a pickup request</strong>
                        @if (r.message && r.message !== 'Booked') { <span class="note">{{ r.message }}</span> }</td>
                      <td>Not issued yet</td>
                    } @else {
                      <td>{{ r.booked ? 'Booked' : r.message }}</td>
                      <td>{{ r.awb || '—' }}</td>
                    }
                    <td>{{ r.reference || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          @if (unfinished().length) {
            <div class="actions">
              <button type="button" class="btn btn--primary" [disabled]="busy()" (click)="finish()">
                {{ busy() ? 'Booking…' : 'Finish the ' + unfinished().length + ' not booked yet' }}</button>
            </div>
          }
          <ng-container [ngTemplateOutlet]="bar" />
          @if (labelError()) { <p class="alert alert--warn" role="alert">{{ labelError() }}</p> }
          <div class="actions">
            <a class="btn btn--primary" routerLink="/shipments">View shipments</a>
            @if (bookedCount() > 0) {
              <button type="button" class="btn btn--ghost" (click)="printAll()" [disabled]="printing() || busy()">
                <ecb-icon name="print" /> {{ printing() ? 'Preparing labels…' : 'Print all labels (' + bookedCount() + ')' }}</button>
            }
            <button type="button" class="btn btn--ghost" (click)="downloadResults()"><ecb-icon name="download" /> Download results (Excel)</button>
            <button type="button" class="btn btn--ghost" [disabled]="busy()" (click)="reset()">Upload another sheet</button>
          </div>
          <!-- the labels are drawn here, out of sight, and copied to the print sheet by printLabels() -->
          <section class="labelbox labelbox--hidden" aria-hidden="true">
            @for (b of labelBookings(); track b.bookingId) {
              @for (n of packageNumbers(b); track n) { <ecb-shipping-label [booking]="b" [index]="n" [total]="packageNumbers(b).length" /> }
            }
          </section>
        </article>
      }
    </section>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .box { padding: 18px 20px; min-width: 0; }
    .drop { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 32px 16px; text-align: center; border-style: dashed; }
    .drop p { margin: 0; }
    .sum { display: flex; gap: 8px 24px; flex-wrap: wrap; margin-bottom: 14px; font: 400 17px var(--font-sans); }
    .sum .bad { color: var(--danger); }
    .scroll { overflow-x: auto; border: 1px solid var(--surface-border); border-radius: 10px; }
    table { width: 100%; min-width: 820px; border-collapse: collapse; font: 400 16px var(--font-sans); }
    th, td { padding: 10px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--surface-border); white-space: nowrap; }
    table.small { min-width: 0; }
    tbody tr:last-child td { border-bottom: 0; }
    td.wrap { white-space: normal; min-width: 150px; overflow-wrap: anywhere; }
    td.msg { white-space: normal; color: var(--danger); overflow-wrap: anywhere; }
    .r { text-align: right; }
    tr.err td { background: var(--danger-bg); }
    tr.pending td { background: var(--warning-bg); }
    .note { display: block; margin-top: 4px; white-space: normal; overflow-wrap: anywhere; font: 500 14px var(--font-sans); color: var(--warning); }
    .warn { color: var(--warning); }
    .link { background: none; border: 0; color: var(--occpl-color-primary); font: 600 16px var(--font-sans); cursor: pointer; padding: 0; }
    .editor { margin-top: 16px; padding: 16px; border: 1px solid var(--surface-border); border-radius: 10px; background: var(--occpl-color-neutral-surface); }
    .editor__title { margin: 0 0 12px; font: 700 18px var(--font-sans); }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px 16px; }
    .labelbox--hidden { position: absolute; left: -10000px; top: 0; width: 1px; height: 1px; overflow: hidden; }
    .grid label { display: flex; flex-direction: column; gap: 4px; font: 500 15px var(--font-sans); color: var(--content-muted); min-width: 0; }
    .grid input { width: 100%; box-sizing: border-box; padding: 8px 10px; border: 1px solid var(--surface-border); border-radius: var(--occpl-radius-md); background: var(--surface); color: var(--content-fg); font: 400 16px var(--font-sans); }
    .progress { display: flex; flex-direction: column; gap: 6px; width: min(420px, 100%); margin-top: 14px; font: 500 15px var(--font-sans); }
    .progress progress { width: 100%; height: 10px; accent-color: var(--occpl-color-primary); }
    .actions { display: flex; gap: 12px; margin-top: 16px; flex-wrap: wrap; }
    .alert { margin-top: 14px; }
  `]
})
export class BulkBooking {
  /** False for a Credit customer: no prices or amounts are shown (the server leaves them out too). */
  protected readonly showAmounts = inject(CustomerNameStore).showAmounts;
  private readonly service = inject(BulkBookingService);
  private readonly notify = inject(NotificationService);
  private readonly portal = inject(PortalService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly accept = `.xlsx,${XLSX}`;
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  /** How far a check or a booking is. */
  protected readonly progress = signal<{ label: string; done: number; total: number } | null>(null);
  /** Rows whose booking was not confirmed: safe to send again, the server books each price only once. */
  protected readonly unfinished = signal<BulkItem[]>([]);
  protected readonly preview = signal<BulkPreview | null>(null);
  protected readonly picked = signal<Set<number>>(new Set());
  protected readonly results = signal<BulkResult[] | null>(null);
  protected readonly labelBookings = signal<BookingDetail[]>([]);
  protected readonly printing = signal(false);
  protected readonly labelError = signal('');
  protected readonly editing = signal<number | null>(null);
  protected readonly draft = signal<Record<string, string>>({});
  protected readonly draftKeys = computed(() => Object.keys(this.draft()));

  protected readonly selectedTotal = computed(() =>
    (this.preview()?.rows ?? []).filter((r) => this.picked().has(r.row)).reduce((sum, r) => sum + (r.total ?? 0), 0));
  protected readonly bookedCount = computed(() => (this.results() ?? []).filter((r) => r.booked).length);
  /** Booked as a pickup request: the branch issues the shipment number when it collects the parcel. */
  protected readonly withoutNumberCount = computed(() => (this.results() ?? []).filter((r) => r.booked && !r.awb).length);
  /** Bookable rows the preview says will not get their shipment number at booking. */
  protected readonly warnedCount = computed(() => (this.preview()?.rows ?? []).filter((r) => r.ok && !!r.warning).length);

  protected downloadTemplate(): void {
    this.service.template().subscribe({
      next: (b) => saveBlob(b, 'bulk-booking-template.xlsx'),
      error: (e) => void errorMessage(e, 'The template could not be downloaded.').then((m) => this.error.set(m))
    });
  }

  /** Reads the chosen file, then clears the input so choosing the same (corrected) file again still fires a change. */
  protected pick(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.error.set('');
    this.closeEditor();
    if (!file.name.toLowerCase().endsWith('.xlsx')) { this.error.set('Choose an Excel (.xlsx) file.'); return; }
    if (file.size > MAX_BYTES) { this.error.set('The file is larger than 5 MB.'); return; }
    this.busy.set(true);
    this.preview.set(null);
    this.service.read(file).pipe(switchMap((rows) => this.checkAll(rows)), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (rows) => {
        const ok = rows.filter((r) => r.ok);
        this.preview.set({ rows, okCount: ok.length, errorCount: rows.length - ok.length, okTotal: ok.reduce((s, r) => s + (r.total ?? 0), 0) });
        this.picked.set(new Set(ok.map((r) => r.row)));
        this.progress.set(null);
        this.busy.set(false);
      },
      error: (e) => { this.busy.set(false); this.progress.set(null); void errorMessage(e, 'The file could not be checked.').then((m) => this.error.set(m)); }
    });
  }

  /** Checks and prices every row, a few at a time, so a long sheet never waits on one request. A row that gets no answer is kept as an error. */
  private checkAll(rows: SheetRow[]): Observable<BulkRow[]> {
    this.progress.set({ label: 'Checked', done: 0, total: rows.length });
    return from(rows).pipe(
      mergeMap((r) => (r.error ? of(unchecked(r, r.error)) : this.service.checkRow(r.row, r.fields).pipe(
        retry({ count: 1, delay: 1000 }), catchError(() => of(unchecked(r, NOT_CHECKED)))))
        .pipe(tap(() => this.progress.update((g) => g && { ...g, done: g.done + 1 }))), CHECKS_AT_ONCE),
      toArray(),
      map((checked) => checked.sort((a, b) => a.row - b.row))
    );
  }

  protected edit(r: BulkRow): void {
    if (this.editing() === r.row) { this.closeEditor(); return; }
    this.draft.set({ ...r.fields });
    this.editing.set(r.row);
  }

  protected setDraft(key: string, value: string): void { this.draft.update((d) => ({ ...d, [key]: value })); }

  /** Sends the edited values back for the same checks and pricing; the row is replaced and, when it is now fine, selected for booking. */
  protected recheck(rowNo: number): void {
    this.busy.set(true);
    this.error.set('');
    this.service.checkRow(rowNo, this.draft()).subscribe({
      next: (fresh) => {
        const p = this.preview();
        if (p) {
          const rows = p.rows.map((r) => (r.row === rowNo ? fresh : r));
          const ok = rows.filter((r) => r.ok);
          this.preview.set({ rows, okCount: ok.length, errorCount: rows.length - ok.length, okTotal: ok.reduce((s, r) => s + (r.total ?? 0), 0) });
          const was = p.rows.find((r) => r.row === rowNo);
          const next = new Set(this.picked());
          // a fixed row is ticked; a row that was already fine keeps the customer's own tick or untick
          if (!fresh.ok) next.delete(rowNo); else if (!was?.ok) next.add(rowNo);
          this.picked.set(next);
        }
        this.busy.set(false);
        if (fresh.ok) this.closeEditor();
      },
      error: (e) => { this.busy.set(false); void errorMessage(e, 'The row could not be checked.').then((m) => this.error.set(m)); }
    });
  }

  protected closeEditor(): void {
    this.editing.set(null);
    this.draft.set({});
  }

  protected toggle(row: number): void {
    const next = new Set(this.picked());
    if (!next.delete(row)) next.add(row);
    this.picked.set(next);
  }

  protected confirm(): void {
    const items: BulkItem[] = (this.preview()?.rows ?? [])
      .filter((r: BulkRow) => r.ok && this.picked().has(r.row) && r.quoteId && r.optionId)
      .map((r) => ({ row: r.row, quoteId: r.quoteId!, optionId: r.optionId! }));
    if (items.length) this.send(items, []);
  }

  /** Sends the rows that were not confirmed once more and puts their outcome in place. */
  protected finish(): void {
    const items = this.unfinished();
    if (!items.length || this.busy()) return;
    const again = new Set(items.map((i) => i.row));
    this.send(items, (this.results() ?? []).filter((r) => !again.has(r.row)));
  }

  /**
   * Books a few rows per request, one request after the other. When a request gets no answer the rest is not sent: those rows and the
   * unanswered ones are listed as not confirmed, and can be sent again without booking anything twice.
   */
  private send(items: BulkItem[], earlier: BulkResult[]): void {
    this.busy.set(true);
    this.error.set('');
    this.closeEditor();
    this.progress.set({ label: 'Booked', done: 0, total: items.length });
    let lost = false;
    const unanswered = (chunk: BulkItem[], message: string): BulkResult[] => {
      lost = true;
      return chunk.map((i) => ({ row: i.row, booked: false, status: 'NOT_CONFIRMED', awb: null, reference: null, message, bookingId: null }));
    };
    from(items).pipe(
      bufferCount(BOOK_PER_REQUEST),
      concatMap((chunk) => lost ? of(unanswered(chunk, NOT_SENT)) : this.service.book(chunk).pipe(
        tap(() => this.progress.update((g) => g && { ...g, done: g.done + chunk.length })),
        catchError(() => of(unanswered(chunk, NOT_CONFIRMED))))),
      toArray()
    ).subscribe((chunks) => {
      const rs = chunks.flat();
      // SUBMITTING: an earlier try of this row is still running on the server
      const open = new Set(rs.filter((r) => r.status === 'NOT_CONFIRMED' || r.status === 'SUBMITTING').map((r) => r.row));
      this.unfinished.set(items.filter((i) => open.has(i.row)));
      this.results.set([...earlier, ...rs].sort((a, b) => a.row - b.row));
      this.progress.set(null);
      this.busy.set(false);
      this.notify.success(`${rs.filter((r) => r.booked).length} of ${rs.length} shipments booked.`);
    });
  }

  protected warnBeforeLeaving(event: BeforeUnloadEvent): void {
    if (this.busy()) event.preventDefault();
  }

  protected packageNumbers(b: BookingDetail): number[] {
    const n = Math.max(1, Math.min(999, Number(b.parcel?.packageCount ?? 1) || 1));
    return Array.from({ length: n }, (_, i) => i + 1);
  }

  /**
   * Loads every booked shipment (a few at a time), draws its label(s) and prints them all, six to an A4 sheet. A shipment that
   * cannot be loaded does not stop the others: they are printed, and the rows left out are named so they can be printed one by one.
   */
  protected printAll(): void {
    if (this.printing()) return;
    const booked = (this.results() ?? []).filter((r) => r.booked && r.bookingId);
    if (!booked.length) return;
    this.printing.set(true);
    this.labelError.set('');
    from(booked).pipe(
      mergeMap((r) => this.portal.booking(r.bookingId!).pipe(
        map((b): { row: number; booking: BookingDetail | null } => ({ row: r.row, booking: b })),
        catchError(() => of({ row: r.row, booking: null }))), LABEL_LOADS_AT_ONCE),
      toArray()
    ).subscribe((loaded) => {
      loaded.sort((a, b) => a.row - b.row);
      const ok = loaded.filter((l) => l.booking).map((l) => l.booking!);
      const missing = loaded.filter((l) => !l.booking).map((l) => l.row);
      if (!ok.length) {
        this.printing.set(false);
        this.labelError.set('The labels could not be prepared. Open the shipments to print them one by one.');
        return;
      }
      if (missing.length) {
        this.labelError.set(`The label${missing.length === 1 ? '' : 's'} for row${missing.length === 1 ? '' : 's'} ${missing.join(', ')} could not be loaded `
          + `and ${missing.length === 1 ? 'is' : 'are'} not in this print. Open ${missing.length === 1 ? 'that shipment' : 'those shipments'} to print ${missing.length === 1 ? 'it' : 'them'}.`);
      }
      this.labelBookings.set(ok);
      // print once the labels are on the page, so the print sheet copies all of them
      afterNextRender(() => { this.printing.set(false); printLabels(); }, { injector: this.injector });
    });
  }

  protected downloadResults(): void {
    const names = new Map((this.preview()?.rows ?? []).map((r) => [r.row, r.deliveryName] as const));
    const lines = (this.results() ?? []).map((r) => ({ row: r.row, deliveryName: names.get(r.row) ?? null, booked: r.booked, awb: r.awb, reference: r.reference, message: r.message }));
    this.service.resultsSheet(lines).subscribe({
      next: (b) => saveBlob(b, 'bulk-booking-results.xlsx'),
      error: (e) => void errorMessage(e, 'The results could not be downloaded.').then((m) => this.error.set(m))
    });
  }

  protected reset(): void {
    this.labelBookings.set([]);
    this.results.set(null);
    this.unfinished.set([]);
    this.preview.set(null);
    this.picked.set(new Set());
    this.closeEditor();
    this.error.set('');
  }
}

/** A sheet row that has no price: shown as an error the customer can fix with Edit. */
function unchecked(r: SheetRow, error: string): BulkRow {
  return {
    row: r.row, deliveryName: r.fields['Delivery Name'] || null, deliveryPincode: r.fields['Delivery Pincode'] || null,
    weightKg: Number(r.fields['Weight (kg)']) || null, paymentMode: r.fields['Payment Mode (PREPAID/COD/TOPAY)'] || 'PREPAID',
    ok: false, error, quoteId: null, optionId: null, providerCode: null, providerName: null, serviceName: null, basis: null, total: null,
    fields: r.fields
  };
}
