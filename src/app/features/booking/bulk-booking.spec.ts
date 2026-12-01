import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { BulkBooking } from './bulk-booking';
import { BulkResult } from './bulk-booking.service';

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
