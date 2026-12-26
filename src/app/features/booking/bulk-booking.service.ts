import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { API } from '@core/config/api-endpoints';
import { ApiService } from '@core/services/api.service';

export interface BulkRow {
  row: number;
  deliveryName: string | null;
  deliveryPincode: string | null;
  weightKg: number | null;
  paymentMode: string;
  ok: boolean;
  error: string | null;
  quoteId: string | null;
  optionId: string | null;
  providerCode: string | null;
  providerName: string | null;
  serviceName: string | null;
  /** BUSINESS_RATE (the customer's own rate) or CHEAPEST. */
  basis: string | null;
  total: number | null;
  /** The sheet values of this row, keyed by the template headings, in column order. */
  fields: Record<string, string>;
  /** Set on a bookable row that will not get its shipment number at booking (it becomes a pickup request), with the reason. */
  warning?: string | null;
}

/** One row as read from the sheet, not priced yet; `error` is set when the sheet itself rules it out. */
export interface SheetRow { row: number; fields: Record<string, string>; error?: string | null; }
export interface BulkPreview { rows: BulkRow[]; okCount: number; errorCount: number; okTotal: number; }
export interface BulkItem { row: number; quoteId: string; optionId: string; }
export interface BulkResult { row: number; booked: boolean; status: string; awb: string | null; reference: string | null; message: string; bookingId: string | null; }
export interface BulkResultLine { row: number; deliveryName: string | null; booked: boolean; awb: string | null; reference: string | null; message: string; }

@Injectable({ providedIn: 'root' })
export class BulkBookingService {
  private readonly api = inject(ApiService);

  template(): Observable<Blob> { return this.api.blob(API.portal.bulkTemplate); }

  /** Every row of the sheet, however many; nothing is priced yet. */
  read(file: File): Observable<SheetRow[]> {
    const body = new FormData();
    body.append('file', file);
    return this.api.post<SheetRow[]>(API.portal.bulkRead, body);
  }

  /** Checks and prices one row: after the upload, and again when the customer edited it on screen. */
  checkRow(row: number, fields: Record<string, string>): Observable<BulkRow> {
    return this.api.post<BulkRow>(API.portal.bulkRow, { row, fields });
  }

  /** The results as an Excel sheet. */
  resultsSheet(lines: BulkResultLine[]): Observable<Blob> { return this.api.postBlob(API.portal.bulkResults, { lines }); }

  book(items: BulkItem[]): Observable<BulkResult[]> { return this.api.post<BulkResult[]>(API.portal.bulkBook, { items }); }
}
