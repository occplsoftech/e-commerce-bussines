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

  it('shows images as thumbnails that open in a popup; PDFs are tiles that download in place with their file name', () => {
    const fixture = TestBed.createComponent(PodFiles);
    fixture.componentRef.setInput('pod', { ...base, files: [
      { kind: 'PHOTO', label: 'Delivery photo', url: 'https://p.jpg', pdf: false, at: '2026-12-02T05:00:00Z',
        downloadUrl: 'https://dl/p.jpg', filename: 'POD-2611-1.jpg' },
      { kind: 'POD', label: 'POD document', url: 'https://d.pdf', pdf: true, at: null, downloadUrl: 'https://dl/d.pdf', filename: 'POD-2611-2.pdf' }] });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const links = Array.from(el.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://dl/d.pdf']);
    expect(links[0].getAttribute('download')).toBe('POD-2611-2.pdf');
    expect(links[0].target).toBe('');
    expect(el.querySelector('img')!.getAttribute('src')).toBe('https://p.jpg');
    expect(el.textContent).toContain('PDF');
    expect(el.querySelector('[role=dialog]')).toBeNull();

    (el.querySelector('button.tile') as HTMLButtonElement).click();
    fixture.detectChanges();
    const dialog = el.querySelector('[role=dialog]') as HTMLElement;
    expect(dialog.getAttribute('aria-label')).toBe('Delivery photo');
    expect(dialog.querySelector('.stage img')!.getAttribute('src')).toBe('https://p.jpg');
    const dl = dialog.querySelector('a') as HTMLAnchorElement;
    expect(dl.getAttribute('href')).toBe('https://dl/p.jpg');
    expect(dl.getAttribute('download')).toBe('POD-2611-1.jpg');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el.querySelector('[role=dialog]')).toBeNull();
  });

  it('the popup steps between pictures with the arrows and closes from the backdrop or Close', () => {
    const fixture = TestBed.createComponent(PodFiles);
    const img = (n: number) => ({ kind: 'PHOTO' as const, label: 'Photo ' + n, url: `https://p${n}.jpg`, pdf: false, at: null });
    fixture.componentRef.setInput('pod', { ...base, files: [img(1), img(2), img(3)] });
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelectorAll('button.tile')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    const src = () => el.querySelector('.stage img')!.getAttribute('src');
    expect(src()).toBe('https://p3.jpg');
    expect(el.querySelector('figcaption')!.textContent).toContain('3 of 3');
    (el.querySelector('.nav.next') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(src()).toBe('https://p1.jpg');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(src()).toBe('https://p3.jpg');
    (el.querySelector('figure') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[role=dialog]')).not.toBeNull();
    (el.querySelector('[aria-label=Close]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[role=dialog]')).toBeNull();
    (el.querySelectorAll('button.tile')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('[role=dialog]') as HTMLElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[role=dialog]')).toBeNull();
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
