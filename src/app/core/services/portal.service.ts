import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from './api.service';
import { API } from '../config/api-endpoints';
import {
  AddressRequest, EstimateRequest, InternationalCountry, InternationalEstimateRequest, SubCustomer, SubCustomerRequest, Booking, BookingDetail, BookingPhoto, BookingFilter, BookingSummary, Page, PincodeInfo, PortalAddress,
  DashboardInsights, InsightsPeriod, PortalDashboard, PortalProfile, PortalShipment, RateQuote, ShipmentTracking, TrackingView
} from '../models/portal.model';
import { ShipmentDraft } from '@features/booking/booking-draft.service';

/** The customer portal API. The server decides whose data this is — nothing here sends a customer id. */
@Injectable({ providedIn: 'root' })
export class PortalService {
  private readonly api = inject(ApiService);

  profile(): Observable<PortalProfile> { return this.api.get<PortalProfile>(API.portal.profile); }
  dashboard(): Observable<PortalDashboard> { return this.api.get<PortalDashboard>(API.portal.dashboard); }
  /** Spend, where the parcels are, on-time, courier split and late shipments for a period (all couriers). */
  insights(period: InsightsPeriod): Observable<DashboardInsights> {
    return this.api.get<DashboardInsights>(API.portal.dashboardInsights, { period });
  }
  /** The logos the company uploaded for its couriers, by courier code (data URLs). */
  courierLogos(): Observable<Record<string, string>> { return this.api.get<Record<string, string>>(API.portal.courierLogos); }
  pincode(pincode: string): Observable<PincodeInfo> { return this.api.get<PincodeInfo>(API.portal.pincode(pincode)); }

  /** Asks the server to price the draft with every courier. The draft carries no price; the server does all pricing. */
  compareRates(draft: ShipmentDraft): Observable<RateQuote> {
    return this.api.post<RateQuote>(API.portal.compareRates, { pickup: draft.pickup, delivery: draft.delivery, pkg: draft.package,
      ...(draft.returnOfBookingId ? { returnOfBookingId: draft.returnOfBookingId } : {}),
      ...(draft.orderId ? { orderId: draft.orderId } : {}),
      ...(draft.installationRequired ? { installationRequired: true } : {}) });
  }

  /** Rate calculator: prices from pincodes and a package only. Nothing is stored; the options cannot be booked as they are. */
  estimateRates(body: EstimateRequest): Observable<RateQuote> { return this.api.post<RateQuote>(API.portal.estimateRates, body); }

  /** International rates (sKart); nothing stored. */
  estimateInternational(body: InternationalEstimateRequest): Observable<RateQuote> {
    return this.api.post<RateQuote>(API.portal.internationalEstimate, body);
  }

  /** Countries the connected international courier ships to (empty when none is connected). */
  internationalCountries(): Observable<InternationalCountry[]> { return this.api.get<InternationalCountry[]>(API.portal.internationalCountries); }

  quote(quoteId: string): Observable<RateQuote> { return this.api.get<RateQuote>(API.portal.quote(quoteId)); }

  /**
   * Books the chosen service. The same idempotency key must be reused for every retry of one confirmation,
   * so the server returns the first booking instead of creating another.
   */
  book(quoteId: string, optionId: string, idempotencyKey: string): Observable<Booking> {
    return this.api.post<Booking>(API.portal.book, { quoteId, optionId }, { 'Idempotency-Key': idempotencyKey });
  }

  bookings(filter: BookingFilter, page: number, size = 20): Observable<Page<BookingSummary>> {
    return this.api.get<Page<BookingSummary>>(API.portal.bookings, { ...filter, page, size });
  }

  /** Every shipment matching the filter, as an Excel file. */
  exportBookings(filter: BookingFilter): Observable<Blob> { return this.api.blob(API.portal.bookingsExport, { ...filter }); }

  /** The couriers this customer has booked with, for the history filter. */
  bookingCouriers(): Observable<{ code: string; name: string }[]> {
    return this.api.get<{ code: string; name: string }[]>(API.portal.bookingCouriers);
  }

  booking(bookingId: string): Observable<BookingDetail> { return this.api.get<BookingDetail>(API.portal.booking(bookingId)); }

  /** Asked of the courier on every call; the server limits how often. */
  tracking(bookingId: string): Observable<TrackingView> { return this.api.get<TrackingView>(API.portal.bookingTracking(bookingId)); }

  photos(bookingId: string): Observable<BookingPhoto[]> { return this.api.get<BookingPhoto[]>(API.portal.bookingPhotos(bookingId)); }
  uploadPhoto(bookingId: string, file: File, kind: 'PARCEL' | 'DOCUMENT' = 'PARCEL'): Observable<BookingPhoto> {
    const body = new FormData();
    body.append('file', file);
    body.append('kind', kind);
    return this.api.post<BookingPhoto>(API.portal.bookingPhotos(bookingId), body);
  }
  photoFile(bookingId: string, photoId: string): Observable<Blob> { return this.api.blob(API.portal.bookingPhoto(bookingId, photoId) + '/file'); }
  deletePhoto(bookingId: string, photoId: string): Observable<void> { return this.api.delete(API.portal.bookingPhoto(bookingId, photoId)); }

  /** Changes the pickup date and slot of the customer's own booking before the parcel is collected. */
  /** Answers a failed delivery attempt: deliver again on a date, deliver to a new address (and phone), or return it. */
  chooseDelivery(bookingId: string, body: { choice: string; date?: string | null; address?: string | null; phone?: string | null }): Observable<unknown> {
    return this.api.post<unknown>(API.portal.bookingDeliveryChoice(bookingId), body);
  }

  reschedulePickup(bookingId: string, date: string, slot: string): Observable<unknown> { return this.api.post<unknown>(API.portal.bookingReschedule(bookingId), { date, slot: slot || null }); }

  /** Cancels the customer's own booking before pickup; a wallet payment is credited back. */
  cancelBooking(bookingId: string, reason?: string): Observable<unknown> { return this.api.post<unknown>(API.portal.bookingCancel(bookingId), { reason: reason?.trim() || null }); }

  label(bookingId: string): Observable<Blob> { return this.api.blob(API.portal.bookingLabel(bookingId)); }

  /** Shipments booked for the customer at a branch (not in the portal), newest first; from/to are booking dates (yyyy-MM-dd). */
  branchShipments(from: string, to: string, page: number, size = 20): Observable<Page<PortalShipment>> {
    return this.api.get<Page<PortalShipment>>(API.portal.branchShipments, { from, to, page, size });
  }

  shipmentTracking(shipmentId: string): Observable<ShipmentTracking> {
    return this.api.get<ShipmentTracking>(API.portal.shipmentTracking(shipmentId));
  }

  // Addresses: the signed-in customer's own, or — with `customerId` — those of one of the customers they registered.
  addresses(customerId?: string): Observable<PortalAddress[]> {
    return this.api.get<PortalAddress[]>(customerId ? API.portal.customerAddresses(customerId) : API.portal.addresses);
  }
  addAddress(body: AddressRequest, customerId?: string): Observable<PortalAddress> {
    return this.api.post<PortalAddress>(customerId ? API.portal.customerAddresses(customerId) : API.portal.addresses, body);
  }
  updateAddress(id: string, body: AddressRequest, customerId?: string): Observable<PortalAddress> {
    return this.api.put<PortalAddress>(customerId ? API.portal.customerAddress(customerId, id) : API.portal.address(id), body);
  }
  removeAddress(id: string, customerId?: string): Observable<void> {
    return this.api.delete(customerId ? API.portal.customerAddress(customerId, id) : API.portal.address(id));
  }

  // The customers this customer registered.
  customers(): Observable<SubCustomer[]> { return this.api.get<SubCustomer[]>(API.portal.customers); }
  customer(id: string): Observable<SubCustomer> { return this.api.get<SubCustomer>(API.portal.customer(id)); }
  addCustomer(body: SubCustomerRequest): Observable<SubCustomer> { return this.api.post<SubCustomer>(API.portal.customers, body); }
  updateCustomer(id: string, body: SubCustomerRequest): Observable<SubCustomer> { return this.api.put<SubCustomer>(API.portal.customer(id), body); }
  removeCustomer(id: string): Observable<void> { return this.api.delete(API.portal.customer(id)); }
}
