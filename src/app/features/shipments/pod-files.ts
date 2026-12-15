import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Icon } from '@shared/components/icon';
import { PodFile, ProofOfDelivery } from '@core/models/portal.model';

/**
 * Every proof-of-delivery file of a shipment: delivery photos, the receiver's signature, proof photos and POD/proof documents
 * uploaded by the delivery operator or the branch. Images show as thumbnails, PDFs as a link; each opens full size in a new tab.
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
            <a [href]="f.url" target="_blank" rel="noopener" [attr.aria-label]="'Open ' + f.label">
              @if (f.pdf) { <span class="pdf"><ecb-icon name="description" /> PDF</span> }
              @else { <img [src]="f.url" [alt]="f.label" loading="lazy" /> }
              <span class="lbl">{{ f.label }}</span>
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
    .lbl { color:var(--content-default, inherit); font-weight:600; }
    .at { font-size:14px; }
  `]
})
export class PodFiles {
  readonly pod = input.required<ProofOfDelivery>();
  /** The files list; an older server sends only the latest photo and signature, which are shown instead. */
  readonly shown = computed<PodFile[]>(() => podFiles(this.pod()));
}

/** The POD's files, or its photo and signature when the server sent no list. */
export function podFiles(pod: ProofOfDelivery): PodFile[] {
  if (pod.files?.length) return pod.files;
  const out: PodFile[] = [];
  if (pod.photoUrl) out.push({ kind: 'PHOTO', label: 'Delivery photo', url: pod.photoUrl, pdf: false, at: null });
  if (pod.signatureUrl) out.push({ kind: 'SIGNATURE', label: "Receiver's signature", url: pod.signatureUrl, pdf: false, at: null });
  return out;
}
