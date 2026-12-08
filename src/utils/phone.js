// Turns whatever is stored as a lead's number into a number a phone can dial.
// Real data has shapes like: 9310318803, p:+919871837848, "+91 97563 99677",
// "72528 88808", 09315857918, "+91 863-0356181", "3. Name- 8962230192".
export const normalizePhone = raw => {
  const text = String(raw === undefined || raw === null ? '' : raw);

  // a masked number (Sales Coordinator) can never be dialled
  if (/X{3,}/i.test(text)) {
    return '';
  }

  // pick the longest phone-looking part (ignores "p:", names, serial numbers)
  const parts = text.match(/\+?\d[\d\s\-().]{6,}\d/g) || [];
  let best = '';
  parts.forEach(p => {
    if (p.replace(/\D/g, '').length > best.replace(/\D/g, '').length) {
      best = p;
    }
  });
  const source = best || text;

  let digits = source.replace(/\D/g, '');
  if (!digits) {
    return '';
  }

  // already has a country code -> keep it exactly (works for non-Indian numbers too)
  if (/^\s*\+/.test(source)) {
    return `+${digits}`;
  }

  digits = digits.replace(/^00/, ''); // 0091... / 00 + country code
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  if (digits.length === 13 && digits.startsWith('091')) {
    return `+${digits.slice(1)}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }
  return `+91${digits}`; // normal 10 digit Indian mobile
};
