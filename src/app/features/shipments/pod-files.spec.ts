import { TestBed } from '@angular/core/testing';
import { PodFiles, isImage, mainPodFile, podFiles } from './pod-files';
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

  it('shows images as thumbnails and PDFs as tiles; each downloads in place with its file name', () => {
    const fixture = TestBed.createComponent(PodFiles);
    fixture.componentRef.setInput('pod', { ...base, files: [
      { kind: 'PHOTO', label: 'Delivery photo', url: 'https://p.jpg', pdf: false, at: '2026-12-02T05:00:00Z',
        downloadUrl: 'https://dl/p.jpg', filename: 'POD-2611-1.jpg' },
      { kind: 'POD', label: 'POD document', url: 'https://d.pdf', pdf: true, at: null }] });
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://dl/p.jpg', 'https://d.pdf']);
    expect(links[0].getAttribute('download')).toBe('POD-2611-1.jpg');
    expect(links.every((a) => a.target === '')).toBe(true);
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe('https://p.jpg');
    expect(fixture.nativeElement.querySelectorAll('img').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('PDF');
  });

  it('says when nothing was uploaded', () => {
    const fixture = TestBed.createComponent(PodFiles);
    fixture.componentRef.setInput('pod', { ...base, photoUrl: null, signatureUrl: null, files: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No photo, signature or proof has been uploaded yet.');
  });

  it('shows HEIC files and pictures that fail to load as an "Open file" tile instead of a broken image', () => {
    expect(isImage({ kind: 'POD', label: 'x', url: 'https://b.s3.amazonaws.com/c/s/att_pod-1.heic?X-Amz-Signature=1', pdf: false, at: null })).toBe(false);
    expect(isImage({ kind: 'POD', label: 'x', url: 'https://b.s3.amazonaws.com/c/s/att_pod-1.JPG?X-Amz-Signature=1', pdf: false, at: null })).toBe(true);
    const fixture = TestBed.createComponent(PodFiles);
    fixture.componentRef.setInput('pod', { ...base, files: [{ kind: 'POD', label: 'POD document', url: 'https://p.png', pdf: false, at: null }] });
    fixture.detectChanges();
    const img = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('File');
    expect((fixture.nativeElement.querySelector('a') as HTMLAnchorElement).getAttribute('href')).toBe('https://p.png');
  });

  it('Download POD picks the POD document, else the delivery photo, else the newest file', () => {
    const f = (kind: 'PHOTO' | 'SIGNATURE' | 'PROOF' | 'POD', url: string) => ({ kind, label: kind, url, pdf: false, at: null });
    expect(mainPodFile({ ...base, files: [f('PROOF', 'a'), f('PHOTO', 'b'), f('POD', 'c')] })?.url).toBe('c');
    expect(mainPodFile({ ...base, files: [f('PROOF', 'a'), f('PHOTO', 'b')] })?.url).toBe('b');
    expect(mainPodFile({ ...base, files: [f('SIGNATURE', 'a')] })?.url).toBe('a');
    expect(mainPodFile({ ...base, photoUrl: null, signatureUrl: null, files: [] })).toBeNull();
  });
});
