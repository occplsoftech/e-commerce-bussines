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
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/read')).flush({ success: true, data: [{ row: 2, fields: { 'Delivery Name': 'NEW' } }] });
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/row')).flush({ success: true, data: row(2, 'NEW', false) });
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
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/read'));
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

const label = (id: string, awb: string) => ({
  bookingId: id, quoteId: 'q', status: 'BOOKED', providerCode: 'OCCPL_NETWORK', providerName: 'OCCPL', serviceName: 'Surface',
  transportMode: 'SURFACE', etaMinDays: 2, etaMaxDays: 3, bookingReference: 'OC-' + id, trackingNumber: awb, labelDownloadable: false,
  message: null, pickup: { name: 'Shop', phone: '9876543210', address: 'A-1', pincode: '411016', city: 'Pune', state: null },
  delivery: { name: 'Ravi', phone: '9123456780', address: 'B-2', pincode: '110001', city: 'Delhi', state: null },
  parcel: null, charges: [], totalAmount: 100, currency: 'INR', submittedAt: null, bookedAt: null, createdAt: new Date().toISOString()
});

describe('BulkBooking print all labels', () => {
  let http: HttpTestingController;
  let printed: number[];

  function create(results: BulkResult[]) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    printed = [];
    // window.print is not available in the test browser: record how many labels the print sheet holds instead
    window.print = () => { printed.push(document.querySelectorAll('#ecb-print-root .ecb-label').length); };
    const fixture = TestBed.createComponent(BulkBooking);
    (fixture.componentInstance as any).results.set(results);
    fixture.detectChanges();
    return { fixture, c: fixture.componentInstance as any };
  }

  const booked = (n: number): BulkResult[] => Array.from({ length: n }, (_, i) => (
    { row: i + 2, booked: true, status: 'BOOKED', awb: 'A' + i, reference: 'R' + i, message: 'Booked', bookingId: 'b' + i }));

  it('prints the labels that loaded and names the rows whose shipment could not be loaded', async () => {
    const { fixture, c } = create(booked(3));
    c.printAll();
    http.expectOne('/api/v1/customer-portal/bookings/b0').flush({ data: label('b0', '2611001') });
    http.expectOne('/api/v1/customer-portal/bookings/b1').flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    http.expectOne('/api/v1/customer-portal/bookings/b2').flush({ data: label('b2', '2611003') });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(printed).toEqual([2]);
    expect(c.printing()).toBe(false);
    expect(c.labelError()).toContain('row 3 could not be loaded');
  });

  it('says so and prints nothing when no shipment could be loaded', () => {
    const { c } = create(booked(1));
    c.printAll();
    http.expectOne('/api/v1/customer-portal/bookings/b0').flush({}, { status: 500, statusText: 'Server Error' });
    expect(printed).toEqual([]);
    expect(c.printing()).toBe(false);
    expect(c.labelError()).toContain('could not be prepared');
  });

  it('loads a big sheet a few shipments at a time', () => {
    const { c } = create(booked(10));
    c.printAll();
    expect(http.match((r) => r.url.includes('/customer-portal/bookings/')).length).toBe(6);
  });

  it('ignores a second click while the labels are being prepared', () => {
    const { c } = create(booked(1));
    c.printAll();
    c.printAll();
    expect(http.match('/api/v1/customer-portal/bookings/b0').length).toBe(1);
  });
});

describe('BulkBooking shipment number not issued yet', () => {
  const why = 'Pickup PU-6 requested; no shipment number yet (pickup pincode 411001 is not mapped to a branch, and no home branch is set '
    + 'for this customer). The branch issues it when the parcel is collected and booked.';

  function create() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    return TestBed.createComponent(BulkBooking);
  }

  it('shows a booked row without a shipment number as a pickup request, with the reason, and counts it', () => {
    const fixture = create();
    (fixture.componentInstance as any).results.set([
      { row: 2, booked: true, status: 'BOOKED', awb: 'OCCPL00130001', reference: 'PU-5', message: 'Booked', bookingId: 'b1' },
      { row: 3, booked: true, status: 'BOOKED', awb: null, reference: 'PU-6', message: why, bookingId: 'b2' }
    ] satisfies BulkResult[]);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const rows = el.querySelectorAll('tbody tr');
    expect(rows[0].textContent).toContain('OCCPL00130001');
    expect(rows[0].classList.contains('pending')).toBe(false);
    expect(rows[1].classList.contains('pending')).toBe(true);
    expect(rows[1].textContent).toContain('Booked as a pickup request');
    expect(rows[1].textContent).toContain('not mapped to a branch');
    expect(rows[1].textContent).toContain('Not issued yet');
    expect(el.textContent).toContain('1 waiting for a shipment number');
  });

  it('shows the preview warning under the courier and counts the rows it applies to', () => {
    const fixture = create();
    const warned: BulkRow = { ...row(2, 'Ravi', true), warning: 'No shipment number at booking: pickup pincode 411001 is not mapped to a branch.' };
    const c = fixture.componentInstance as any;
    c.preview.set(sheet(warned, row(3, 'Asha', true)));
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[role="note"]')?.textContent).toContain('pickup pincode 411001 is not mapped');
    expect(el.textContent).toContain('1 without a shipment number yet');
    expect(el.querySelectorAll('[role="note"]').length).toBe(1);
  });
});

describe('BulkBooking long sheets', () => {
  let http: HttpTestingController;

  function create() {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(BulkBooking);
    return { fixture, c: fixture.componentInstance as any };
  }
  const file = () => {
    const el = document.createElement('input');
    el.type = 'file';
    Object.defineProperty(el, 'files', { value: [new File(['x'], 'a.xlsx')] });
    return el;
  };
  const checks = () => http.match((r) => r.url.endsWith('/bulk-bookings/row'));
  const books = () => http.match((r) => r.url.endsWith('/bulk-bookings/book'));
  const result = (i: { row: number }): BulkResult =>
    ({ row: i.row, booked: true, status: 'BOOKED', awb: 'A' + i.row, reference: null, message: 'Booked', bookingId: 'b' + i.row });

  it('checks a sheet of 350 rows four at a time, shows how far it is, and keeps the sheet order', () => {
    const { fixture, c } = create();
    c.pick(file());
    http.expectOne((r) => r.url.endsWith('/bulk-bookings/read')).flush({ success: true, data: Array.from({ length: 350 }, (_, i) => (
      { row: i + 2, fields: { 'Delivery Name': 'R' + i }, error: i === 349 ? 'Shipment No X is used on an earlier row of this sheet.' : undefined })) });
    let seen = 0;
    for (let open = checks(); open.length; open = checks()) {
      expect(open.length).toBeLessThanOrEqual(4);
      seen += open.length;
      if (seen === 4) { fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Checked 0 of 350'); }
      open.reverse().forEach((q) => q.flush({ success: true, data: row(q.request.body.row, 'x', true) }));
    }
    expect(seen).toBe(349);
    expect(c.preview().rows.map((r: BulkRow) => r.row)).toEqual(Array.from({ length: 350 }, (_, i) => i + 2));
    expect(c.preview().okCount).toBe(349);
    expect(c.preview().rows[349].error).toContain('earlier row');
    expect(c.picked().size).toBe(349);
    expect(c.busy()).toBe(false);
    expect(c.progress()).toBeNull();
  });

  it('books five rows per request, one request at a time', () => {
    const { c } = create();
    const rows = Array.from({ length: 212 }, (_, i) => row(i + 2, 'x', true));
    c.preview.set(sheet(...rows));
    c.picked.set(new Set(rows.map((r) => r.row)));
    c.confirm();
    let requests = 0;
    for (let open = books(); open.length; open = books()) {
      expect(open.length).toBe(1);
      expect(open[0].request.body.items.length).toBeLessThanOrEqual(5);
      requests++;
      open[0].flush({ success: true, data: open[0].request.body.items.map(result) });
    }
    expect(requests).toBe(43);
    expect(c.bookedCount()).toBe(212);
    expect(c.unfinished()).toEqual([]);
  });

  it('stops when the connection drops, keeps what was booked, and finishes only the rest', () => {
    const { fixture, c } = create();
    const rows = Array.from({ length: 12 }, (_, i) => row(i + 2, 'x', true));
    c.preview.set(sheet(...rows));
    c.picked.set(new Set(rows.map((r) => r.row)));
    c.confirm();
    const first = books()[0];
    first.flush({ success: true, data: first.request.body.items.map(result) });
    books()[0].error(new ProgressEvent('error'));
    expect(books().length).toBe(0);
    expect(c.bookedCount()).toBe(5);
    expect(c.results().length).toBe(12);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Finish the 7 not booked yet');

    c.finish();
    for (let open = books(); open.length; open = books()) open[0].flush({ success: true, data: open[0].request.body.items.map(result) });
    expect(c.bookedCount()).toBe(12);
    expect(c.results().map((r: BulkResult) => r.row)).toEqual(rows.map((r) => r.row));
    expect(c.unfinished()).toEqual([]);
  });
});
