export interface PageMeta {
  title: string;
  description: string;
  url: string;
  image?: string;
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Replaces the shop's own title and share tags in the built index.html with those of one product. */
export function injectMeta(html: string, meta: PageMeta): string {
  const setContent = (page: string, attribute: string, value: string) =>
    page.replace(
      new RegExp(`(<meta (?:name|property)="${attribute}" content=")[^"]*(")`),
      (_match, before: string, after: string) => before + escapeHtml(value) + after
    );
  let page = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(meta.title)}</title>`);
  page = page.replace(
    /(<link rel="canonical" href=")[^"]*(")/,
    (_match, before: string, after: string) => before + escapeHtml(meta.url) + after
  );
  page = setContent(page, "description", meta.description);
  page = setContent(page, "og:title", meta.title);
  page = setContent(page, "og:description", meta.description);
  page = setContent(page, "og:url", meta.url);
  if (meta.image) page = setContent(page, "og:image", meta.image);
  return page;
}

/** A 1200x630 share picture with the whole product visible on white. */
export function shareImage(url: string | undefined): string | undefined {
  if (!url?.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;
  return url.replace("/upload/", "/upload/w_1200,h_630,c_pad,b_white,q_auto,f_jpg/");
}
