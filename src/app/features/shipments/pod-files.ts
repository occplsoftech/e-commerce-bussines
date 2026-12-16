import { ChangeDetectionStrategy, Component, computed, HostListener, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { DatePipe } from '@angular/common';
import { Icon } from '@shared/components/icon';
import { PodFile, ProofOfDelivery } from '@core/models/portal.model';

/**
 * Every proof-of-delivery file of a shipment: delivery photos, the receiver's signature, proof photos and POD/proof documents
 * uploaded by the delivery operator or the branch. Clicking any file opens it in a popup: pictures large, PDFs in a viewer, other
 * files (HEIC from phones) with a Download button; arrows step between files. Download saves in place; the page stays where it is.
 */
@Component({
  selector: 'ecb-pod-files',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, Icon],
  template: `
    @if (shown().length) {
      <ul class="pod-files" aria-label="Proof of delivery files">
        @for (f of shown(); track f.url) {
          <li>
            <button type="button" class="tile" (click)="open(f)" [attr.aria-label]="'View ' + f.label">
              @if (showsAsImage(f)) { <img [src]="f.url" [alt]="f.label" loading="lazy" (error)="failed(f.url)" /> }
              @else { <span class="pdf"><ecb-icon name="description" /> {{ f.pdf ? 'PDF' : 'File' }}</span> }
              <span class="lbl">{{ f.label }} <ecb-icon name="visibility" /></span>
              @if (f.at) { <span class="at">{{ f.at | date: 'd MMM, h:mm a' }}</span> }
            </button>
          </li>
        }
      </ul>
      @if (viewing(); as v) {
        <div class="pod-viewer" role="dialog" aria-modal="true" [attr.aria-label]="v.label" (click)="close()">
          <figure (click)="$event.stopPropagation()">
            <header>
              <span class="title">{{ v.label }}@if (v.at) { <small> · {{ v.at | date: 'd MMM, h:mm a' }}</small> }</span>
              <a class="btn" [href]="v.downloadUrl || v.url" [attr.download]="v.filename || ''"><ecb-icon name="download" /> Download</a>
              <button type="button" class="btn icon" (click)="close()" aria-label="Close"><ecb-icon name="close" /></button>
            </header>
            <div class="stage">
              @if (shown().length > 1) { <button type="button" class="nav prev" (click)="step(-1)" aria-label="Previous file"><ecb-icon name="chevron_left" /></button> }
              @if (showsAsImage(v)) {
                <img [src]="v.url" [alt]="v.label" (error)="failed(v.url)" />
              } @else if (v.pdf && pdfSrc(); as src) {
                <iframe class="doc" [src]="src" [title]="v.label"></iframe>
              } @else {
                <div class="nopreview">
                  <ecb-icon name="description" />
                  <p>This file can't be shown in the browser.</p>
                  <a class="btn" [href]="v.downloadUrl || v.url" [attr.download]="v.filename || ''"><ecb-icon name="download" /> Download to open it</a>
                </div>
              }
              @if (shown().length > 1) { <button type="button" class="nav next" (click)="step(1)" aria-label="Next file"><ecb-icon name="chevron_right" /></button> }
            </div>
            @if (shown().length > 1) { <figcaption>{{ index() + 1 }} of {{ shown().length }}</figcaption> }
          </figure>
        </div>
      }
    } @else {
      <p class="text-caption">No photo, signature or proof has been uploaded yet.</p>
    }
  `,
  styles: [`
    .pod-files { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(auto-fill, minmax(140px, 1fr)); gap:12px; }
    .tile { display:flex; width:100%; padding:0; border:0; background:none; cursor:pointer; text-align:left; flex-direction:column; gap:4px; text-decoration:none; color:var(--content-muted); font:500 15px var(--font-sans); }
    .pod-files img, .pdf { width:100%; aspect-ratio:1; object-fit:cover; border-radius:10px; border:1px solid var(--surface-border); background:#fff; }
    .pdf { display:flex; align-items:center; justify-content:center; gap:6px; color:var(--content-default, inherit); font:700 16px var(--font-sans); }
    .lbl { color:var(--content-default, inherit); font-weight:600; display:flex; align-items:center; gap:4px; }
    .at { font-size:14px; }
    .pod-viewer { position:fixed; inset:0; z-index:1000; background:rgba(0,0,0,.75); display:flex; align-items:center; justify-content:center; padding:16px; }
    .pod-viewer figure { margin:0; background:var(--surface-card, #fff); border-radius:12px; max-width:min(960px, 100%); max-height:100%; display:flex; flex-direction:column; overflow:hidden; }
    .pod-viewer header { display:flex; align-items:center; gap:8px; padding:10px 12px; border-bottom:1px solid var(--surface-border); }
    .pod-viewer .title { flex:1; font:600 16px var(--font-sans); min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .pod-viewer small { font-weight:400; color:var(--content-muted); }
    .pod-viewer .btn { display:inline-flex; align-items:center; gap:4px; padding:6px 10px; border-radius:8px; border:1px solid var(--surface-border); background:none; color:inherit; text-decoration:none; font:600 14px var(--font-sans); cursor:pointer; }
    .pod-viewer .stage { position:relative; display:flex; align-items:center; justify-content:center; background:#111; min-height:0; }
    .pod-viewer .stage img { max-width:100%; max-height:calc(100vh - 140px); object-fit:contain; display:block; }
    .pod-viewer .nav { position:absolute; top:50%; transform:translateY(-50%); border:0; border-radius:50%; width:40px; height:40px; background:rgba(255,255,255,.85); cursor:pointer; display:flex; align-items:center; justify-content:center; }
    .pod-viewer .prev { left:8px; } .pod-viewer .next { right:8px; }
    .pod-viewer .doc { width:min(900px, calc(100vw - 32px)); height:calc(100vh - 140px); border:0; background:#fff; display:block; }
    .pod-viewer .nopreview { display:flex; flex-direction:column; align-items:center; gap:10px; padding:48px 24px; color:#fff; text-align:center; }
    .pod-viewer .nopreview .btn { color:#fff; border-color:rgba(255,255,255,.5); }
    .pod-viewer figcaption { text-align:center; padding:6px; font-size:14px; color:var(--content-muted); }
  `]
})
export class PodFiles {
  readonly pod = input.required<ProofOfDelivery>();
  /** The files list; an older server sends only the latest photo and signature, which are shown instead. */
  readonly shown = computed<PodFile[]>(() => podFiles(this.pod()));
  /** Files the browser could not show as a picture (HEIC, or a link that did not load): shown as an "Open file" tile instead. */
  private readonly broken = signal<ReadonlySet<string>>(new Set());

  showsAsImage(f: PodFile): boolean { return isImage(f) && !this.broken().has(f.url); }

  failed(url: string): void { this.broken.update((s) => new Set(s).add(url)); }

  private readonly sanitizer = inject(DomSanitizer);
  private readonly viewingUrl = signal<string | null>(null);
  /** The file open in the popup, if any: any file (picture, PDF or other), stepped through in the order shown. */
  readonly viewing = computed(() => this.shown().find((f) => f.url === this.viewingUrl()) ?? null);
  readonly index = computed(() => this.shown().findIndex((f) => f.url === this.viewingUrl()));
  /** The open PDF's view link for the frame; only an https link is trusted (the server's short-lived signed link). */
  readonly pdfSrc = computed<SafeResourceUrl | null>(() => {
    const v = this.viewing();
    return v?.pdf && v.url.startsWith('https://') ? this.sanitizer.bypassSecurityTrustResourceUrl(v.url) : null;
  });

  open(f: PodFile): void { this.viewingUrl.set(f.url); }

  close(): void { this.viewingUrl.set(null); }

  /** Moves to the previous (-1) or next (1) picture, wrapping around. */
  step(by: number): void {
    const all = this.shown();
    if (!all.length || !this.viewing()) return;
    this.viewingUrl.set(all[(this.index() + by + all.length) % all.length].url);
  }

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (!this.viewing()) return;
    if (e.key === 'Escape') this.close();
    else if (e.key === 'ArrowLeft') this.step(-1);
    else if (e.key === 'ArrowRight') this.step(1);
  }
}

/** The file "Download POD" saves: the POD document if one was attached, else the delivery photo, else the newest file. */
export function mainPodFile(pod: ProofOfDelivery): PodFile | null {
  const files = podFiles(pod);
  return files.find((f) => f.kind === 'POD') ?? files.find((f) => f.kind === 'PHOTO') ?? files[0] ?? null;
}

/** Saves the file in place: the link asks the browser to download it, so no page or tab opens. */
export function downloadPodFile(f: PodFile, doc: Document = document): void {
  const a = doc.createElement('a');
  a.href = f.downloadUrl || f.url;
  if (f.filename) a.download = f.filename;
  a.rel = 'noopener';
  doc.body.appendChild(a);
  a.click();
  a.remove();
}

/** Whether a browser can show the file as a picture: not a PDF, and a JPEG/PNG/WEBP/GIF/SVG (HEIC from phones is not). */
export function isImage(f: PodFile): boolean {
  if (f.pdf) return false;
  if (f.url.startsWith('data:image/')) return !f.url.startsWith('data:image/heic');
  let path = f.url;
  try { path = new URL(f.url).pathname; } catch { /* not an absolute URL: use it as it is */ }
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
  return !ext || ['jpg', 'jpeg', 'png', 'webp', 'gif', 'svg'].includes(ext);
}

/** The POD's files, or its photo and signature when the server sent no list. */
export function podFiles(pod: ProofOfDelivery): PodFile[] {
  if (pod.files?.length) return pod.files;
  const out: PodFile[] = [];
  if (pod.photoUrl) out.push({ kind: 'PHOTO', label: 'Delivery photo', url: pod.photoUrl, pdf: false, at: null });
  if (pod.signatureUrl) out.push({ kind: 'SIGNATURE', label: "Receiver's signature", url: pod.signatureUrl, pdf: false, at: null });
  return out;
}
