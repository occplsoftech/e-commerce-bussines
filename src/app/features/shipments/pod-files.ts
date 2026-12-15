import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '@shared/components/icon';
import { PodFile, ProofOfDelivery } from '@core/models/portal.model';

/**
 * Every proof-of-delivery file of a shipment: delivery photos, the receiver's signature, proof photos and POD/proof documents
 * uploaded by the delivery operator or the branch. Images show as thumbnails, PDFs and HEIC as a file tile. Clicking one downloads
 * it (the server's link asks the browser to save it); the page stays where it is.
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
            <a [href]="f.downloadUrl || f.url" [attr.download]="f.filename || ''" [attr.aria-label]="'Download ' + f.label">
              @if (showsAsImage(f)) { <img [src]="f.url" [alt]="f.label" loading="lazy" (error)="failed(f.url)" /> }
              @else { <span class="pdf"><ecb-icon name="description" /> {{ f.pdf ? 'PDF' : 'File' }}</span> }
              <span class="lbl">{{ f.label }} <ecb-icon name="download" /></span>
              @if (f.at) { <span class="at">{{ f.at | date: 'd MMM, h:mm a' }}</span> }
            </a>
          </li>
        }
      </ul>
    } @else {
      <p class="text-caption">No photo, signature or proof has been uploaded yet.</p>
    }
  `,
  styles: [`
    .pod-files { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(auto-fill, minmax(140px, 1fr)); gap:12px; }
    .pod-files a { display:flex; flex-direction:column; gap:4px; text-decoration:none; color:var(--content-muted); font:500 15px var(--font-sans); }
    .pod-files img, .pdf { width:100%; aspect-ratio:1; object-fit:cover; border-radius:10px; border:1px solid var(--surface-border); background:#fff; }
    .pdf { display:flex; align-items:center; justify-content:center; gap:6px; color:var(--content-default, inherit); font:700 16px var(--font-sans); }
    .lbl { color:var(--content-default, inherit); font-weight:600; display:flex; align-items:center; gap:4px; }
    .at { font-size:14px; }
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
