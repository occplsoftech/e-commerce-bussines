import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Shipments } from './shipments';
import { CustomerNameStore } from '@core/services/customer-name.store';

const base = '/api/v1/customer-portal/bookings';
const empty = { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true, hasNext: false };
const row = {
  bookingId: 'b1', status: 'BOOKED', providerCode: 'DELHIVERY', providerName: 'Delhivery', serviceName: 'Surface',
  transportMode: 'SURFACE', bookingReference: 'D-1', trackingNumber: 'AWB1', pickupCity: 'Pune', pickupPincode: '411016',
  deliveryName: 'Ravi', deliveryCity: 'Delhi', deliveryPincode: '110001', packageCount: 1, totalAmount: 120, currency: 'INR',
  createdAt: new Date().toISOString(), bookedAt: null
};

describe('Shipments', () => {
  let http: HttpTestingController;

  function create(query: Record<string, string> = {}) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }]
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Shipments);
    fixture.detectChanges();
    http.expectOne(`${base}/couriers`).flush({ data: [{ code: 'DELHIVERY', name: 'Delhivery' }, { code: 'SHIPROCKET', name: 'Shiprocket' }] });
    return fixture;
  }
  const list = (): TestRequest => http.expectOne((r) => r.url === base);

  it('offers every status and the couriers booked with, and sends no filter by default', () => {
    const fixture = create();
    const req = list();
    expect(req.request.params.keys()).toEqual(['page', 'size']);
    req.flush({ data: { ...empty, content: [row], totalElements: 1, totalPages: 1 } });
    fixture.detectChanges();
    const options = (id: string) => Array.from(fixture.nativeElement.querySelectorAll(`#${id} option`) as NodeListOf<HTMLOptionElement>)
      .map((o) => o.textContent?.trim());
    expect(options('status-filter')).toEqual(['All statuses', 'Awaiting pickup', 'Picked up', 'In transit', 'Out for delivery',
      'Delivered', 'Returned', 'Cancelled', 'Booked (any delivery status)', 'Awaiting confirmation', 'Submitting', 'Not booked', 'Cancelled before pickup']);
    expect(options('courier-filter')).toEqual(['All couriers', 'Delhivery', 'Shiprocket']);
    expect(fixture.nativeElement.textContent).toContain('AWB1');
  });

  it('sends status, courier and date range, and keeps the range valid', () => {
    const c = create().componentInstance;
    list().flush({ data: empty });
    c.chooseStatus('status:PENDING,SUBMITTING');
    list().flush({ data: empty });
    c.set('provider', 'DELHIVERY');
    list().flush({ data: empty });
    c.set('to', '2026-10-10');
    list().flush({ data: empty });
    c.set('from', '2026-10-20');
    const req = list();
    expect(req.request.params.get('status')).toBe('PENDING,SUBMITTING');
    expect(req.request.params.get('provider')).toBe('DELHIVERY');
    expect(req.request.params.get('from')).toBe('2026-10-20');
    expect(req.request.params.get('to')).toBe('2026-10-20');
    req.flush({ data: empty });
  });

  it('a delivery status replaces the booking status filter, and the badge shows where a booked shipment is', () => {
    const fixture = create();
    list().flush({ data: { ...empty, content: [{ ...row, deliveryStatus: { stage: 'OUT_FOR_DELIVERY', text: 'Out for delivery',
      location: 'Delhi', at: null, checkedAt: null } }], totalElements: 1, totalPages: 1 } });
    fixture.detectChanges();
    const badge = fixture.nativeElement.querySelector('tbody .badge') as HTMLElement;
    expect(badge.textContent?.trim()).toBe('Out for delivery');
    expect(badge.className).toContain('badge--warn');

    const c = fixture.componentInstance;
    c.chooseStatus('status:FAILED');
    list().flush({ data: empty });
    c.chooseStatus('delivery:DELIVERED');
    const req = list();
    expect(req.request.params.get('delivery')).toBe('DELIVERED');
    expect(req.request.params.has('status')).toBe(false);
    req.flush({ data: empty });
    expect(c.statusChoice()).toBe('delivery:DELIVERED');
  });

  it('reads the filter from the address, and Clear filters removes it', () => {
    const fixture = create({ status: 'FAILED', provider: 'shiprocket', from: '2026-10-01', to: 'nonsense' });
    const req = list();
    expect(req.request.params.get('status')).toBe('FAILED');
    expect(req.request.params.get('provider')).toBe('SHIPROCKET');
    expect(req.request.params.get('from')).toBe('2026-10-01');
    expect(req.request.params.has('to')).toBe(false);
    req.flush({ data: empty });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No shipments match these filters.');

    fixture.componentInstance.clear();
    expect(list().request.params.keys()).toEqual(['page', 'size']);
  });

  it('exports with the filters chosen on the page', () => {
    const fixture = create();
    list().flush({ data: { ...empty, content: [row], totalElements: 1, totalPages: 1 } });
    const c = fixture.componentInstance as any;
    c.filter.set({ status: 'BOOKED', delivery: '', provider: 'DELHIVERY', from: '2026-11-01', to: '' });
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
    c.exportExcel();
    const req = http.expectOne((r) => r.url === `${base}/export`);
    expect(req.request.params.get('status')).toBe('BOOKED');
    expect(req.request.params.get('provider')).toBe('DELHIVERY');
    expect(req.request.params.get('from')).toBe('2026-11-01');
    expect(req.request.params.has('to')).toBe(false);
    req.flush(new Blob(['x']));
    expect(c.exporting()).toBe(false);
  });

  it('a Credit customer sees no Amount column and no amounts', () => {
    const fixture = create();
    TestBed.inject(CustomerNameStore).showAmounts.set(false);
    list().flush({ data: { ...empty, content: [{ ...row, totalAmount: undefined }], totalElements: 1, totalPages: 1 } });
    fixture.detectChanges();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).not.toContain('Amount');
    expect(text).not.toContain('₹');
    expect(text).toContain('AWB1');
  });

  it('shows the tracking number first, as a link to the booking\'s tracking page', () => {
    const fixture = create();
    list().flush({ data: { ...empty, content: [row], totalElements: 1, totalPages: 1 } });
    fixture.detectChanges();
    const heads = Array.from(fixture.nativeElement.querySelectorAll('thead th') as NodeListOf<HTMLElement>).map((h) => h.textContent?.trim());
    expect(heads[0]).toBe('Tracking no.');
    const link = fixture.nativeElement.querySelector('tbody tr td a') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('AWB1');
    expect(link.getAttribute('href')).toBe('/shipments/b1');
  });

  it('?tab=branch lists the shipments booked at a branch, each tracking number linking to its tracking page', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ tab: 'branch' }) } } }]
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(Shipments);
    fixture.detectChanges();
    const req = http.expectOne((r) => r.url === '/api/v1/customer-portal/branch-shipments');
    expect(req.request.params.keys()).toEqual(['page', 'size']);
    req.flush({ data: { ...empty, totalElements: 1, totalPages: 1, content: [{ id: 's1', shipmentNumber: 'PUN-1', trackingNumber: '2611',
      bookingDate: '2026-12-01', status: 'DELIVERED', receiverName: 'Ravi', packages: 2, chargeableWeight: 1, expectedDeliveryDate: null,
      createdAt: '2026-12-01T05:00:00Z' }] } });
    fixture.detectChanges();
    http.expectNone(base);
    const link = fixture.nativeElement.querySelector('tbody tr td a') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('2611');
    expect(link.getAttribute('href')).toBe('/shipments/track/s1');
    expect(fixture.nativeElement.textContent).toContain('Delivered');
  });
});
