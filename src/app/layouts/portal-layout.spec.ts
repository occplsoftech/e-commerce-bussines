import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { PortalLayout } from './portal-layout';

@Component({ standalone: true, template: '' })
class Blank {}

describe('PortalLayout menu', () => {
  async function at(url: string) {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([
        { path: 'book', component: Blank }, { path: 'book/bulk', component: Blank },
        { path: 'shipments', component: Blank }, { path: 'shipments/:id', component: Blank }, { path: '**', component: Blank }
      ])]
    });
    const fixture = TestBed.createComponent(PortalLayout);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a.active')).map((a) => a.getAttribute('title'));
  }

  it('on Bulk booking only Bulk booking is highlighted, not Book shipment too', async () => {
    expect(await at('/book/bulk')).toEqual(['Bulk booking']);
  });

  it('on Book shipment only Book shipment is highlighted', async () => {
    expect(await at('/book')).toEqual(['Book shipment']);
  });

  it('Shipments stays highlighted on a shipment page', async () => {
    expect(await at('/shipments/b1')).toEqual(['Shipments']);
  });
});
