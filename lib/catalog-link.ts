// Match the public site's productPath. Only published listings get sharing controls.
export function websiteProductLink(part: { id: string; title: string }, source?: 'whatsapp'): string {
  const slug = (part.title || 'spare-part').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
  const url = new URL('https://jd-enterprise.com/products/' + encodeURIComponent(part.id) + '/' + (slug || 'spare-part'));
  if (source) url.searchParams.set('utm_source', source);
  return url.href;
}
