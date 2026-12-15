import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Icon } from '@shared/components/icon';
import { PortalService } from '@core/services/portal.service';
import { Page, PortalShipment } from '@core/models/portal.model';
import { STATUS_VIEW } from '@shared/utils/shipment-status';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Shipments booked for the customer at an OCCPL branch (not in the portal), newest first, by booking date. The tracking
 * number opens the shipment's tracking page with its proof of delivery.
 */
@Component({
  selector: 'ecb-branch-shipments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink, FormsModule, DatePipe],
  template: `
    <form class="app-card filters" role="search" aria-label="Filter branch shipments" (submit)="$event.preventDefault()">
      <div class="field">
        <label for="b-from">From date</label>
        <input id="b-from" type="date" name="from" [max]="to() || today" [ngModel]="from()" (ngModelChange)="setFrom($event)" />
      </div>
      <div class="field">
        <label for="b-to">To date</label>
        <input id="b-to" type="date" name="to" [min]="from()" [max]="today" [ngModel]="to()" (ngModelChange)="setTo($event)" />
      </div>
      <div class="quick">
        <button class="btn btn--ghost" type="button" (click)="lastDays(7)">Last 7 days</button>
        <button class="btn btn--ghost" type="button" (click)="lastDays(30)">Last 30 days</button>
        @if (filtered()) { <button class="btn btn--ghost" type="button" (click)="clear()">Clear filters</button> }
      </div>
    </form>

    @if (error()) {
      <p class="alert alert--error" role="alert">{{ error() }} <button class="btn btn--ghost" type="button" (click)="load()">Retry</button></p>
    }

    <article class="app-card list" aria-live="polite">
      @if (!page()) {
        <p class="text-caption pad">{{ error() ? 'Not available.' : 'Loading…' }}</p>
      } @else if (page()!.content.length === 0) {
        <div class="empty">
          <ecb-icon name="local_shipping" />
          <p>{{ filtered() ? 'No branch shipments in these dates.' : 'No shipments booked at a branch yet.' }}</p>
          @if (filtered()) { <button class="btn btn--ghost" type="button" (click)="clear()">Clear filters</button> }
        </div>
      } @else {
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tracking no.</th><th>Booked</th><th>Recipient</th><th class="num">Packages</th><th>Status</th></tr></thead>
            <tbody>
              @for (s of page()!.content; track s.id) {
                <tr>
                  <td class="mono"><a class="open" [routerLink]="['/shipments/track', s.id]" [attr.aria-label]="'Track ' + (s.trackingNumber || s.shipmentNumber)">{{ s.trackingNumber || s.shipmentNumber }}</a></td>
                  <td>{{ (s.bookingDate || s.createdAt) | date: 'mediumDate' }}</td>
                  <td>{{ s.receiverName || '—' }}</td>
                  <td class="num">{{ s.packages ?? '—' }}</td>
                  <td><span [class]="'badge badge--' + view(s).tone">{{ view(s).label }}</span></td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <ul class="cards">
          @for (s of page()!.content; track s.id) {
            <li>
              <a [routerLink]="['/shipments/track', s.id]">
                <div class="row"><strong class="mono">{{ s.trackingNumber || s.shipmentNumber }}</strong><span [class]="'badge badge--' + view(s).tone">{{ view(s).label }}</span></div>
                <div class="sub">{{ s.receiverName || '—' }} · {{ (s.bookingDate || s.createdAt) | date: 'mediumDate' }}</div>
              </a>
            </li>
          }
        </ul>
        <nav class="pager" aria-label="Pages">
          <button class="btn btn--ghost" type="button" [disabled]="page()!.first" (click)="go(page()!.page - 1)">Previous</button>
          <span class="text-caption">Page {{ page()!.page + 1 }} of {{ page()!.totalPages || 1 }}</span>
          <button class="btn btn--ghost" type="button" [disabled]="!page()!.hasNext" (click)="go(page()!.page + 1)">Next</button>
        </nav>
      }
    </article>
  `,
  styles: [`
    .filters { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px 16px; align-items:end; padding:16px 18px; margin-bottom:16px; max-width:640px; }
    .filters .field { margin:0; }
    .filters input { width:100%; }
    .quick { grid-column:1 / -1; display:flex; gap:8px; flex-wrap:wrap; }
    .quick .btn { min-height:2.2rem; padding:0 14px; }
    @media (max-width: 520px) { .filters { grid-template-columns:1fr; } }
    .list { padding:0; overflow:hidden; }
    .table-wrap { overflow-x:auto; }
    table { width:100%; border-collapse:collapse; font:400 17px var(--font-sans); }
    th { text-align:left; font:600 15px var(--font-sans); text-transform:uppercase; letter-spacing:.04em; color:var(--content-muted);
      padding:12px 20px; background:var(--surface-muted); white-space:nowrap; }
    td { padding:14px 20px; border-top:1px solid var(--surface-border); white-space:nowrap; vertical-align:middle; }
    th.num, .num { text-align:right; }
    .open { color:var(--occpl-color-link); font-weight:700; text-decoration:none; }
    .open:hover { text-decoration:underline; }
    .pad { padding:20px; }
    .empty { padding:40px 20px; display:flex; flex-direction:column; align-items:center; gap:10px; text-align:center; }
    .empty ecb-icon { font-size:43px; color:var(--content-muted); }
    .sub { font:400 15px var(--font-sans); color:var(--content-muted); }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:16px; }
    .cards { display:none; list-style:none; margin:0; padding:0; }
    .cards li { border-top:1px solid var(--surface-border); }
    .cards a { display:flex; flex-direction:column; gap:4px; padding:14px 16px; color:inherit; text-decoration:none; }
    .row { display:flex; justify-content:space-between; gap:8px; align-items:center; }
    .pager { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:12px 16px; border-top:1px solid var(--surface-border); }
    @media (max-width: 720px) { .table-wrap { display:none; } .cards { display:block; } }
  `]
})
export class BranchShipments implements OnInit {
  private readonly portal = inject(PortalService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly today = isoDate(new Date());
  readonly from = signal('');
  readonly to = signal('');
  readonly page = signal<Page<PortalShipment> | null>(null);
  readonly error = signal<string | null>(null);
  readonly filtered = computed(() => !!this.from() || !!this.to());
  private current = 0;

  ngOnInit(): void {
    const q = this.route.snapshot.queryParamMap;
    const date = (v: string | null) => (v && DATE.test(v) ? v : '');
    this.from.set(date(q.get('from')));
    this.to.set(date(q.get('to')));
    this.current = Math.max(0, Number(q.get('page') ?? 0) || 0);
    this.load();
  }

  load(): void {
    this.error.set(null);
    this.portal.branchShipments(this.from(), this.to(), this.current).subscribe({
      next: (p) => this.page.set(p),
      error: (e: HttpErrorResponse) => this.error.set(typeof e.error?.message === 'string' && e.status === 422
        ? e.error.message : 'Could not load your branch shipments.')
    });
  }

  setFrom(v: string): void {
    this.from.set(v ?? '');
    if (this.from() && this.to() && this.from() > this.to()) this.to.set(this.from());
    this.go(0);
  }

  setTo(v: string): void {
    this.to.set(v ?? '');
    if (this.from() && this.to() && this.from() > this.to()) this.from.set(this.to());
    this.go(0);
  }

  lastDays(days: number): void {
    const d = new Date();
    d.setDate(d.getDate() - (days - 1));
    this.from.set(isoDate(d));
    this.to.set(this.today);
    this.go(0);
  }

  clear(): void {
    this.from.set('');
    this.to.set('');
    this.go(0);
  }

  go(page: number): void {
    this.current = Math.max(0, page);
    this.page.set(null);
    this.router.navigate([], {
      queryParams: { tab: 'branch', from: this.from() || null, to: this.to() || null, page: this.current || null },
      replaceUrl: true
    });
    this.load();
  }

  view(s: PortalShipment) { return STATUS_VIEW[s.status] ?? { label: s.status, tone: '' }; }
}

/** yyyy-MM-dd in the browser's local time (an Indian customer's calendar day). */
function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
