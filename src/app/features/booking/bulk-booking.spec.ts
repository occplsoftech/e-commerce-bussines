import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { BulkBooking } from './bulk-booking';
import { BulkPreview, BulkResult, BulkRow } from './bulk-booking.service';

const RESULTS: BulkResult[] = [
  { row: 2, booked: true, status: 'BOOKED', awb: '26110000001', reference: 'OC-1', message: 'Booked', bookingId: 'b1' },
  { row: 3, booked: true, status: 'BOOKED', awb: null, reference: 'OC-2', message: 'Booked', bookingId: 'b2' },
  { row: 4, booked: false, status: 'FAILED', awb: null, reference: null, message: 'Pincode not serviceable', bookingId: null }
];

describe('BulkBooking results', () => {
  let http: HttpTestingController;

  function create() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(BulkBooking);
    (fixture.componentInstance as any).results.set(RESULTS);
    fixture.detectChanges();
    return fixture;
  }

  it('offers printing every booked label and the Excel download, counting only booked shipments', () => {
    const fixture = create();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Print all labels (2)');
    expect(text).toContain('Download results (Excel)');
  });

  it('loads each booked shipment (not the failed row) before printing', () => {
    const fixture = create();
    (fixture.componentInstance as any).printAll();
    http.expectOne('/api/v1/customer-portal/bookings/b1');
    http.expectOne('/api/v1/customer-portal/bookings/b2');
    http.expectNone('/api/v1/customer-portal/bookings/null');
  });

  it('sends every result row to the Excel endpoint', () => {
    const fixture = create();
    (fixture.componentInstance as any).downloadResults();
    const req = http.expectOne('/api/v1/customer-portal/bulk-bookings/results');
    expect(req.request.body.lines.length).toBe(3);
    expect(req.request.body.lines[2]).toEqual(expect.objectContaining({ row: 4, booked: false, message: 'Pincode not serviceable' }));
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    req.flush(new Blob(['x']));
  });
});

function row(n: number, name: string, ok: boolean): BulkRow {
  return { row: n, deliveryName: name, deliveryPincode: '400001', weightKg: 1, paymentMode: 'PREPAID', ok, error: ok ? null : 'Delivery phone must be a 10-digit mobile number.',
    quoteId: ok ? 'q' + n : null, optionId: ok ? 'o' + n : null, providerCode: null, providerName: 'OCCPL', serviceName: 'Surface', basis: 'CHEAPEST',
    total: ok ? 100 : null, fields: { 'Delivery Name': name } };
}
const sheet = (...rows: BulkRow[]): BulkPreview => ({ rows, okCount: rows.filter((r) => r.ok).length, errorCount: rows.filter((r) => !r.ok).length, okTotal: 0 });

describe('BulkBooking row editor', () => {
  let http: HttpTestingController;

  function create(p: BulkPreview) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(BulkBooking);
    const c = fixture.componentInstance as any;
    c.preview.set(p);
    c.picked.set(new Set(p.rows.filter((r) => r.ok).map((r) => r.row)));
    fixture.detectChanges();
    return { fixture, c };
  }

  function input(name = 'sheet.xlsx') {
    const el = document.createElement('input');
    el.type = 'file';
    const file = new File(['x'], name);
    Object.defineProperty(el, 'files', { value: [file], configurable: true });
    let value = 'C:\\fakepath\\' + name;
    Object.defineProperty(el, 'value', { get: () => value, set: (v: string) => { value = v; }, configurable: true });
    return el;
  }

  it('closes the editor and drops its values when a new sheet is uploaded', () => {
    const { c } = create(sheet(row(2, 'OLD', false)));
    c.edit(c.preview().rows[0]);
    expect(c.editing()).toBe(2);
    c.pick(input());
    expect(c.editing()).toBeNull();
    expect(c.draft()).toEqual({});
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/preview')).flush({ success: true, data: sheet(row(2, 'NEW', false)) });
    expect(c.editing()).toBeNull();
    expect(c.preview().rows[0].deliveryName).toBe('NEW');
  });

  it('closes the editor on "Upload another sheet"', () => {
    const { c } = create(sheet(row(2, 'A', false)));
    c.edit(c.preview().rows[0]);
    c.reset();
    expect(c.editing()).toBeNull();
    expect(c.draft()).toEqual({});
  });

  it('clears the file input so choosing the same file again is noticed', () => {
    const { c } = create(sheet());
    const el = input();
    c.pick(el);
    expect(el.value).toBe('');
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/preview'));
  });

  it('ticks a fixed row but keeps the customer\'s untick on a row that was already fine', () => {
    const { c } = create(sheet(row(2, 'Bad', false), row(3, 'Fine', true)));
    c.toggle(3);
    expect(c.picked().has(3)).toBe(false);

    c.edit(c.preview().rows[0]);
    c.recheck(2);
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/row')).flush({ success: true, data: row(2, 'Bad', true) });
    expect(c.picked().has(2)).toBe(true);
    expect(c.editing()).toBeNull();

    c.edit(c.preview().rows[1]);
    c.recheck(3);
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/row')).flush({ success: true, data: row(3, 'Fine', true) });
    expect(c.picked().has(3)).toBe(false);
  });
});
