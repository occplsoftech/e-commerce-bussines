import { TestBed } from '@angular/core/testing';
import { PodFiles, podFiles } from './pod-files';
import { ProofOfDelivery } from '@core/models/portal.model';

const base: ProofOfDelivery = { shipmentNumber: 'PUN-1', trackingNumber: '2611', deliveredTo: 'Ravi', deliveredAt: null,
  photoUrl: 'https://p', signatureUrl: 'https://s', photoPending: false };

describe('PodFiles', () => {
  it('uses the server\'s file list when it has one', () => {
    const files = [{ kind: 'PROOF' as const, label: 'Proof document', url: 'https://d.pdf', pdf: true, at: null }];
    expect(podFiles({ ...base, files })).toEqual(files);
  });

  it('falls back to the photo and signature from an older server', () => {
    expect(podFiles(base).map((f) => f.label)).toEqual(['Delivery photo', "Receiver's signature"]);
    expect(podFiles({ ...base, photoUrl: null, signatureUrl: null })).toEqual([]);
  });

  it('shows images as thumbnails and PDFs as links, each opening in a new tab', () => {
    const fixture = TestBed.createComponent(PodFiles);
    fixture.componentRef.setInput('pod', { ...base, files: [
      { kind: 'PHOTO', label: 'Delivery photo', url: 'https://p.jpg', pdf: false, at: '2026-12-02T05:00:00Z' },
      { kind: 'POD', label: 'POD document', url: 'https://d.pdf', pdf: true, at: null }] });
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://p.jpg', 'https://d.pdf']);
    expect(links.every((a) => a.target === '_blank')).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('img').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('PDF');
  });

  it('says when nothing was uploaded', () => {
    const fixture = TestBed.createComponent(PodFiles);
    fixture.componentRef.setInput('pod', { ...base, photoUrl: null, signatureUrl: null, files: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No photo, signature or proof has been uploaded yet.');
  });
});
