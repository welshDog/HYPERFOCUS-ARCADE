const TAG = '<script src="/arcade-bridge.js"></script>';

/** Put the arcade bridge first in <head> (idempotent); optionally set the back-button corner on <html>. */
export function injectBridge(html, corner) {
  let out = html;
  if (!out.includes(TAG)) {
    const m = out.match(/<head(\s[^>]*)?>/i);
    if (!m) throw new Error('injectBridge: no <head> in page');
    const at = m.index + m[0].length;
    out = out.slice(0, at) + '\n' + TAG + out.slice(at);
  }
  if (corner) {
    out = out.replace(/<html([^>]*)>/i, (whole, attrs) => {
      const cleaned = attrs.replace(/\sdata-hfz-corner="[^"]*"/, '');
      return `<html${cleaned} data-hfz-corner="${corner}">`;
    });
  }
  return out;
}
