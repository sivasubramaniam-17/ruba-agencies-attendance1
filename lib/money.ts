// Round to 2 decimals (paise) to keep currency math stable.
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// Indian currency formatting, e.g. ₹1,50,000.00
export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n || 0);
