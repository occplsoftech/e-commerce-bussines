import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { BookingResult } from './booking-result';
import { PortalService } from '@core/services/portal.service';
import { BookingDetail } from '@core/models/portal.model';

function detail(over: Partial<BookingDetail>): BookingDetail {
  return {
    bookingId: 'b1', quoteId: 'q1', status: 'BOOKED', providerCode: 'OCCPL_NETWORK', providerName: 'OCCPL Network',
    serviceName: 'OCCPL SURFACE', transportMode: 'SURFACE', etaMinDays: 1, etaMaxDays: 1,
    bookingReference: 'PU-20261210-0002', trackingNumber: 'CUST8WGD6U271', labelDownloadable: false, message: null,
    pickup: { name: 'sanika', phone: '9800000001', address: 'Pune', pincode: '411016', city: 'Pune City', state: 'MH' } as any,
    delivery: { name: 'Arya', phone: '9800000002', address: 'Pune', pincode: '411007', city: 'Pune City', state: 'MH' } as any,
    parcel: null, charges: [], totalAmount: 100, currency: 'INR', submittedAt: null, bookedAt: null, createdAt: '2026-12-10T10:00:00Z',
    ...over
  } as BookingDetail;
}

function render(b: BookingDetail) {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: PortalService, useValue: { booking: () => of(b), photos: () => of([]) } }]
  });
  const fixture = TestBed.createComponent(BookingResult);
  fixture.componentRef.setInput('bookingId', b.bookingId);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('BookingResult', () => {
  it('shows the tracking number in the big pill, and the pickup reference under it', () => {
    const el = render(detail({}));
    const pill = el.querySelector('.refpill')!;
    expect(pill.getAttribute('aria-label')).toBe('Copy tracking number');
    expect(pill.textContent).toContain('Tracking no.');
    expect(pill.textContent).toContain('CUST8WGD6U271');
    expect(pill.textContent).not.toContain('PU-20261210-0002');
    expect(el.querySelector('.refsub')?.textContent).toContain('Pickup reference PU-20261210-0002');
  });

  it('without a tracking number yet, the pill keeps the booking reference', () => {
    const el = render(detail({ trackingNumber: null }));
    const pill = el.querySelector('.refpill')!;
    expect(pill.textContent).toContain('Reference');
    expect(pill.textContent).toContain('PU-20261210-0002');
    expect(el.querySelector('.refsub')).toBeNull();
  });
});
