import { TestBed } from '@angular/core/testing';
import { BookingDetail } from '@core/models/portal.model';
import { LABELS_PER_SHEET, LabelSheet, buildPrintRoot, removePrintRoot } from './label-sheet';

function detail(over: Partial<BookingDetail>): BookingDetail {
  return {
    bookingId: 'b1', quoteId: 'q1', status: 'BOOKED', providerCode: 'OCCPL_NETWORK', providerName: 'OCCPL Network',
    serviceName: 'Express', transportMode: 'SURFACE', etaMinDays: 1, etaMaxDays: 1,
    bookingReference: 'PU-20261210-0002', trackingNumber: 'CUST8WGD6U271', labelDownloadable: false, message: null,
    pickup: { name: 'Sanika', phone: '9800000001', address: 'Kothrud', pincode: '411038', city: 'Pune', state: 'MH' } as any,
    delivery: { name: 'Arya', phone: '9800000002', address: 'Shivajinagar', pincode: '411005', city: 'Pune', state: 'MH' } as any,
    parcel: null, charges: [], totalAmount: 100, currency: 'INR', submittedAt: null, bookedAt: null, createdAt: '2026-12-10T10:00:00Z',
    ...over
  } as BookingDetail;
}

function render(b: BookingDetail) {
  const fixture = TestBed.createComponent(LabelSheet);
  fixture.componentRef.setInput('booking', b);
  fixture.detectChanges();
  document.body.appendChild(fixture.nativeElement);
  return fixture;
}

const parcel = (over: object) => ({ actualWeightKg: 2, volumetricWeightKg: null, chargeableWeightKg: 2, packageCount: 1, length: null,
  breadth: null, height: null, dimensionUnit: null, contents: null, declaredValue: null, paymentMode: 'PREPAID', ...over });

describe('LabelSheet', () => {
  afterEach(() => removePrintRoot());

  it('says the labels print six to an A4 sheet', () => {
    const f = render(detail({}));
    expect(LABELS_PER_SHEET).toBe(6);
    expect((f.nativeElement as HTMLElement).textContent).toContain('six labels to a sheet (2 × 3)');
  });

  it('puts six labels on each print sheet, the rest on the next one', () => {
    render(detail({ parcel: parcel({ packageCount: 7 }) as any }));
    const root = buildPrintRoot();
    const sheets = Array.from(root.querySelectorAll('.ecb-sheet'));
    expect(sheets.map(s => s.querySelectorAll('.ecb-label').length)).toEqual([6, 1]);
    expect(document.body.classList).toContain('printing-label');
  });

  it('shows the COD amount, the service and the transport mode on the label', () => {
    const f = render(detail({ codAmount: 1250, parcel: parcel({ paymentMode: 'COD' }) as any }));
    const text = (f.nativeElement as HTMLElement).querySelector('.ecb-label')!.textContent!;
    expect(text).toContain('COD ₹1,250');
    expect(text).toContain('OCCPL Network · Express · SURFACE');
    expect(text).toContain('CUST8WGD6U271');
  });

  it('shows the freight to collect on a to-pay shipment, and no amount on a prepaid one', () => {
    let f = render(detail({ totalAmount: 340, parcel: parcel({ paymentMode: 'TOPAY' }) as any }));
    expect((f.nativeElement as HTMLElement).querySelector('.l-pay')!.textContent!.trim()).toBe('TO PAY ₹340');
    f.destroy();
    f = render(detail({ parcel: parcel({}) as any }));
    expect((f.nativeElement as HTMLElement).querySelector('.l-pay')!.textContent!.trim()).toBe('PREPAID');
  });
});
