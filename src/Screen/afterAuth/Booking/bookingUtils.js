// Shared helpers for the Booking screens (same rules as the web Booking pages)

// Indian grouping (12,34,567) without depending on Intl support
export const fmtINR = value => {
  const n = Math.round((Number(value) || 0) * 100) / 100;
  const neg = n < 0;
  const [intPart, dec] = Math.abs(n).toString().split('.');
  let last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  if (rest) {
    last3 = ',' + last3;
  }
  const grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + last3;
  return `${neg ? '-' : ''}₹${grouped}${dec ? '.' + dec : ''}`;
};

export const fmtDate = d => {
  if (!d) {
    return '';
  }
  const dt = new Date(d);
  if (isNaN(dt.getTime())) {
    return '';
  }
  const dd = `${dt.getDate()}`.padStart(2, '0');
  const mm = `${dt.getMonth() + 1}`.padStart(2, '0');
  return `${dd}/${mm}/${dt.getFullYear()}`;
};

// local calendar date as YYYY-MM-DD
export const toYMD = d => {
  const dt = new Date(d);
  const mm = `${dt.getMonth() + 1}`.padStart(2, '0');
  const dd = `${dt.getDate()}`.padStart(2, '0');
  return `${dt.getFullYear()}-${mm}-${dd}`;
};

export const STATUS_COLORS = {
  confirmed: {bg: '#DCFCE7', fg: '#15803D'},
  pending: {bg: '#FEF3C7', fg: '#B45309'},
  cancelled: {bg: '#FEE2E2', fg: '#B91C1C'},
};

// role (as stored in users) -> field of booking.reference
export const REFERENCE_FIELDS = [
  {key: 'employee', label: 'Employee', role: 'Employee'},
  {key: 'bde', label: 'BDE', role: 'BDE'},
  {key: 'srBDE', label: 'Sr. BDE', role: 'Sr. BDE'},
  {key: 'asPortfolioManager', label: 'As. Portfolio Manager', role: 'As. Portfolio Manager'},
  {key: 'portfolioManager', label: 'Portfolio Manager', role: 'Portfolio Manager'},
  {key: 'srPortfolioManager', label: 'Sr. Portfolio Manager', role: 'Sr. Portfolio Manager'},
  {key: 'tlcp', label: 'TL/CP', role: 'Team Leader'},
  {key: 'agm', label: 'AGM', role: 'AGM'},
  {key: 'gm', label: 'GM', role: 'GM'},
  {key: 'avp', label: 'AVP', role: 'AVP'},
  {key: 'vp', label: 'VP', role: 'VP'},
  {key: 'ad', label: 'AD', role: 'AD'},
  {key: 'vertical', label: 'Vertical', role: 'Vertical'},
];

export const ROLE_TO_FIELD = REFERENCE_FIELDS.reduce((acc, f) => {
  acc[f.role] = f.key;
  return acc;
}, {});
