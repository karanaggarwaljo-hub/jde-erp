/**
 * The shop's letterhead, as printed on the paper one the owner sent (January 2027): GSTIN and phones
 * in the corners, the name in its own lettering, what the shop deals in, and the address between two
 * lines. What it says comes from Settings → Companies (lib/letterhead.ts); a detail that is not
 * filled in there is left out.
 */

import type { ReactNode } from 'react';
import WhatsAppIcon from '@/components/WhatsAppIcon';
import { NAME_ART } from '@/components/sales/letterhead-art';
import { letterheadText, type LetterheadCompany } from '@/lib/letterhead';

const CSS = `
.lh { color:#3b3554; font-family:Arial, Helvetica, sans-serif; font-weight:700; text-align:center; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
.lh-top { display:flex; justify-content:space-between; align-items:flex-start; font-size:13px; line-height:1.3; }
.lh-phones { text-align:right; }
.lh-phones { white-space:nowrap; }
.lh-phones svg { display:inline-block; vertical-align:-2px; margin-right:4px; }
.lh-name { display:block; width:66%; height:auto; margin:-8px auto 0; }
.lh-name-text { font-size:30px; line-height:1.15; margin:-6px 0 0; text-transform:uppercase; }
.lh-name-text span { text-transform:none; }
.lh-deals { font-size:15.5px; line-height:1.3; margin:9px 0 9px; }
.lh-address { font-size:16.5px; line-height:1.3; border-top:1.6px solid #3b3554; border-bottom:1.6px solid #3b3554; padding:5px 8px 6px; }
.lh-ref { display:grid; grid-template-columns:1fr auto 1fr; align-items:end; gap:16px; margin:16px 0 18px; }
.lh-ref > div { color:#3b3554; font-family:Arial, Helvetica, sans-serif; font-weight:700; font-size:13px; white-space:nowrap; }
.lh-ref > div:last-child { text-align:right; }
.lh-ref b { display:inline-block; min-width:110px; padding:0 6px 1px; text-align:center; color:#000; border-bottom:2px dotted #3b3554; }
.lh-ref b:empty { min-width:150px; }
.lh-blank { min-width:640px; }
@media screen { .lh-blank { min-height:1040px; } }
`;

export default function Letterhead({ company }: { company: LetterheadCompany | null | undefined }) {
  const text = letterheadText(company);
  return (
    <header className="lh">
      <style>{CSS}</style>
      <div className="lh-top">
        <div>{text.gstin && `GSTIN : ${text.gstin}`}</div>
        <div className="lh-phones">
          {text.phone && <div><WhatsAppIcon size={13} />{text.phone}</div>}
          {text.secondPhone && <div>M : {text.secondPhone}</div>}
        </div>
      </div>
      {text.drawnName
        ? <svg className="lh-name" viewBox={NAME_ART.viewBox} fill="currentColor" role="img" aria-label={text.name}><path fillRule="evenodd" d={NAME_ART.d} /></svg>
        : text.name && <div className="lh-name-text"><span>M/s </span>{text.name.slice(4)}</div>}
      {text.dealsIn && <div className="lh-deals">Deals in : {text.dealsIn}</div>}
      {text.address && <div className="lh-address" style={text.dealsIn ? undefined : { marginTop: 10 }}>{text.address}</div>}
    </header>
  );
}

/** The letterhead's "Ref. No." and "Date" lines, with what the paper is between them. Left empty,
 *  they are lines to write on. */
export function LetterheadRef({ refNo, date, children }: { refNo?: string; date?: string; children?: ReactNode }) {
  return (
    <div className="lh-ref">
      <div>Ref. No. <b>{refNo}</b></div>
      <div>{children}</div>
      <div>Date <b>{date}</b></div>
    </div>
  );
}

/** One empty sheet, as the shop's printed paper: the letterhead and the two lines, and nothing else
 *  (the owner, January 2027). On screen it is shown at the height of the paper it prints on. */
export function PlainLetterhead({ company }: { company: LetterheadCompany | null | undefined }) {
  return (
    <div className="lh-blank">
      <Letterhead company={company} />
      <LetterheadRef />
    </div>
  );
}
