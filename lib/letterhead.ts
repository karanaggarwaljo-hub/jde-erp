/**
 * What goes on the shop's printed letterhead (components/sales/Letterhead.tsx), from the company's
 * own details in Settings → Companies. The owner sent the paper letterhead they use for quotations
 * (January 2027) and asked for every quotation made in the ERP to be on it, with the new address.
 * Nothing is fixed here but the drawn name, so a change in Settings changes the letterhead. Pure.
 */

export type LetterheadCompany = {
  name?: string | null;
  gstin?: string | null;
  address?: string | null;
  contact_phone?: string | null;
  second_phone?: string | null;
  deals_in?: string | null;
};

export type LetterheadText = {
  /** "M/s Name", for companies without a drawn name. */
  name: string;
  /** The paper letterhead's own lettering is Jai Durga Enterprises'; no other company prints it. */
  drawnName: boolean;
  gstin: string;
  phone: string;
  secondPhone: string;
  dealsIn: string;
  address: string;
};

const clean = (value: string | null | undefined) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** The address on one line: its lines joined with commas, without doubled or trailing punctuation. */
export function addressOnOneLine(address: string | null | undefined): string {
  return String(address ?? '')
    .split(/\r?\n/)
    .map((line) => clean(line).replace(/[\s,]+$/, ''))
    .filter(Boolean)
    .join(', ')
    .replace(/[\s,.]+$/, '');
}

/** An Indian mobile as the letterhead prints it, ten digits together; anything else as typed. */
export function letterheadPhone(phone: string | null | undefined): string {
  const digits = clean(phone).replace(/\D/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : clean(phone);
}

export function letterheadText(company: LetterheadCompany | null | undefined): LetterheadText {
  const name = clean(company?.name).replace(/^m\/s\.?\s*/i, '');
  return {
    name: name ? `M/s ${name}` : '',
    drawnName: name.toLowerCase() === 'jai durga enterprises',
    gstin: clean(company?.gstin).toUpperCase(),
    phone: letterheadPhone(company?.contact_phone),
    secondPhone: letterheadPhone(company?.second_phone),
    dealsIn: clean(company?.deals_in).replace(/^deals\s+in\s*:?\s*/i, ''),
    address: addressOnOneLine(company?.address),
  };
}
