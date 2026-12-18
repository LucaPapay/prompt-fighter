export function sandboxDocument(html: string, partial = false) {
  const scripts = partial ? "'none'" : "'unsafe-inline'";
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; form-action 'none'; base-uri 'none'">${html}`;
}
