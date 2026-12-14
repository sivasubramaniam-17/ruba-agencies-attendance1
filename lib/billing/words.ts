// Indian-system number-to-words (lakh/crore), with paise. Pure, no dependency.
const ones = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
  "Seventeen", "Eighteen", "Nineteen",
];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function twoOrThree(n: number): string {
  let str = "";
  if (n > 99) {
    str += ones[Math.floor(n / 100)] + " Hundred ";
    n = n % 100;
  }
  if (n > 19) {
    str += tens[Math.floor(n / 10)] + " ";
    n = n % 10;
  }
  if (n > 0) str += ones[n] + " ";
  return str;
}

function wholeToWords(num: number): string {
  if (num === 0) return "Zero";
  let str = "";
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  if (crore) str += twoOrThree(crore) + "Crore ";
  if (lakh) str += twoOrThree(lakh) + "Lakh ";
  if (thousand) str += twoOrThree(thousand) + "Thousand ";
  if (num) str += twoOrThree(num);
  return str.trim();
}

// e.g. 21671.26 -> "Rupees Twenty One Thousand Six Hundred Seventy One and Twenty Six Paise Only"
export function amountInWords(amount: number): string {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);
  let words = `Rupees ${wholeToWords(rupees)}`;
  if (paise > 0) words += ` and ${wholeToWords(paise)} Paise`;
  return `${words} Only`;
}
