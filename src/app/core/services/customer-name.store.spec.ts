import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { AuthService } from '@core/auth/auth.service';
import { CustomerNameStore, amountsPageGuard } from './customer-name.store';
import { Router, provideRouter } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { PortalService } from './portal.service';

describe('CustomerNameStore', () => {
  function make(displayName: string, profile: object) {
    TestBed.configureTestingModule({ providers: [
      { provide: AuthService, useValue: { displayName: signal(displayName) } },
      { provide: PortalService, useValue: { profile: () => of(profile) } }
    ] });
    return TestBed.inject(CustomerNameStore);
  }

  it('never greets with an e-mail address', () => {
    expect(make('it.shubham.rk@gmail.com', {}).name()).toBe('');
  });

  it('uses the contact person from the profile, else the company name', () => {
    const a = make('x@y.test', { contactPerson: ' Shubham ', companyName: 'Acme' });
    a.load();
    expect(a.name()).toBe('Shubham');
    TestBed.resetTestingModule();
    const b = make('x@y.test', { contactPerson: null, companyName: 'Acme' });
    b.load();
    expect(b.name()).toBe('Acme');
  });

  it('keeps a real display name until the profile arrives', () => {
    expect(make('Shubham K', {}).name()).toBe('Shubham K');
  });

  it('exposes the brand logo and a web address, but never a non-http link', () => {
    const a = make('x@y.test', { contactPerson: 'A', logoDataUrl: 'data:image/png;base64,AA==', website: 'https://acme.in' });
    a.load();
    expect(a.logo()).toContain('data:image/png');
    expect(a.website()).toBe('https://acme.in');
    TestBed.resetTestingModule();
    const b = make('x@y.test', { contactPerson: 'A', website: 'javascript:alert(1)' });
    b.load();
    expect(b.website()).toBeNull();
  });

  it('shows amounts by default and hides them for a Credit customer', () => {
    const paid = make('x@y.test', { contactPerson: 'A', defaultPaymentMode: 'PAID' });
    expect(paid.showAmounts()).toBe(true);
    paid.load();
    expect(paid.showAmounts()).toBe(true);
    TestBed.resetTestingModule();
    const credit = make('x@y.test', { contactPerson: 'A', defaultPaymentMode: 'CREDIT' });
    credit.load();
    expect(credit.showAmounts()).toBe(false);
  });

  it('keeps a Credit customer off the wallet and invoices pages', async () => {
    const guard = async (mode: string) => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: PortalService, useValue: { profile: () => of({ defaultPaymentMode: mode }) } }] });
      const out = await firstValueFrom(TestBed.runInInjectionContext(() => amountsPageGuard({} as never, [])) as Observable<unknown>);
      return out === true ? true : TestBed.inject(Router).serializeUrl(out as never);
    };
    expect(await guard('PAID')).toBe(true);
    expect(await guard('CREDIT')).toBe('/dashboard');
  });
});
