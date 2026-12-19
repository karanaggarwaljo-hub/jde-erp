import { parseJsonOrThrow } from '@/lib/parseJsonOrThrow';
import { resizeImageForUpload } from '@/lib/imageResize';

import { refreshCatalogPhotos } from '@/lib/useCompanyTable';

/** Shrinks a photo in the browser — a phone photo is several megabytes — then saves it as the
 *  part's own photo, replacing any it had. Returns the updated part. */
export async function savePartPhoto(companyId: string, productId: string, file: File): Promise<Record<string, unknown>> {
  // Use the same resolution as a direct Website Catalog upload.
  const { base64, mimeType } = await resizeImageForUpload(file);
  const response = await fetch('/api/inventory/part-photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyId, productId, base64, mimeType }),
  });
  const saved = await parseJsonOrThrow(response, 'The photo was not saved') as Record<string, unknown>;
  await refreshCatalogPhotos(companyId).catch(error => console.error('Could not reload catalog photos:', error));
  return saved;
}

/** Takes the part's own photo off it. Returns the updated part. */
export async function removePartPhoto(companyId: string, productId: string): Promise<Record<string, unknown>> {
  const response = await fetch('/api/inventory/part-photo', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyId, productId }),
  });
  return await parseJsonOrThrow(response, 'The photo was not removed') as Record<string, unknown>;
}
