# Changelog

All notable changes to JDE ERP, in plain language, newest first.

## 2027-01-02 — Daily Sales: write down every sale, with a bill or without one

You asked for a place to record all your sales, as some are made without giving a bill.

- **A new screen in the menu, Daily Sales.** Pick the item, type the quantity and price, say how it was
  paid (cash, UPI / bank, or not paid yet), and save. The customer's name is optional when it is paid.
- **The day's list shows every sale**, with a bill or without one, and what it adds up to: the total, cash,
  UPI, and what is still to get. Yesterday, this month or any other day can be opened too.
- **A sale without a bill gets its own number** (CS-1001, CS-1002…), so your bill numbers are not used up.
- **Make bill** turns it into a proper bill under your own bill number, if the customer asks later.
- **It is a real sale everywhere else:** it takes the parts out of Stock and counts in the Day Book, the
  customer's balance, profit and GST.

## 2027-01-02 — Customers: change the name, and add one from a quotation

You said there was no way to add or change a customer's name.

- **On a quotation**, beside the customer box: **New** adds a customer (only the name is needed), and
  **Edit** changes the one you have chosen.
- **On the Customers page**, there is an **Edit** button beside each name, and the name can now be
  changed there. It used to be a small pencil past the right edge of the screen.
- **A new name changes everywhere at once:** the customer's earlier bills, payments, quotations, job
  cards and cheques. What they owe does not change. A cancelled bill keeps the name it was issued with.
- **Two customers cannot have the same name**, because their bills could not be told apart.

## 2027-01-01 — Quotations: add items not in Stock, no customer name needed, and a plain letterhead

You asked to add an item on the quotation itself when it is not in Stock, not to be forced to choose a
customer, and to print the letterhead plain.

- **New item button on the quotation.** Type the name and price, then choose: **Add to Stock &
  quotation** saves it as a part as well, and **Only on this quotation** just prints it. The same
  choice appears when a search finds nothing.
- **Fixed:** the quotation already offered a one-off line for an item not in Stock, but saving it always
  failed.
- **The customer is optional.** With no name, the quotation prints without the "To" part.
- **A bill still needs a customer**, because the amount goes on their account. Press Convert on a
  quotation with no name and it opens for you to choose one.
- **Plain letterhead.** A button on the Quotations page prints your letterhead with nothing on it: your
  details, and empty "Ref. No." and "Date" lines, like your printed paper. Write on it by hand, or save
  it as a PDF.
- **Items stay in the order you typed them** when a quotation becomes a bill.
- **Also fixed on bills:** a one-off line on a bill opened again had a stray dash before its name. It
  could also make a job card's labour go on its draft bill twice.

## 2027-01-01 — Quotations: printed on your letterhead

You sent your letterhead and asked for every quotation made in the ERP to be on it, with the new
address instead of the old one.

- **Every quotation now prints on the letterhead**: your shop name in its own lettering, GSTIN, both
  mobile numbers, "Deals in" and the new address. It is redrawn from your copy, so it prints sharp.
- **Ref. No. and Date fill themselves in** from the quotation.
- **The address comes from Settings → Companies.** Change it there and the letterhead changes. The
  second mobile number and the "Deals in" line have their own boxes there too.
- A draft says DRAFT on the paper. The line about stock and balances no longer prints, as it meant
  nothing to a customer.

## 2027-01-01 — Quotations: Convert makes the bill again

You pressed Convert on a quotation and the ERP showed "could not finish that".

- **What went wrong:** the step that turns a quotation into a bill did not pass on whether GST is added
  on top of the prices or already inside them, and a bill cannot be saved without that. It failed for
  every quotation, and saved nothing when it did.
- **It is fixed:** the bill takes this from the quotation, along with its parts, discount and total.

## 2026-12-30 — Security: tighter checks after a full security check

You asked for a full security check of the ERP, and then to fix what it found.

- **Owner-only screens are checked twice.** Settings, staff, companies and backups are checked when the
  address is opened, and again by the page behind it.
- **The software the ERP is built on is up to date** (Next.js 16.5.3), with the photo and other
  packages the live ERP uses. None of them has a known problem now.
- **Photos are only taken from the ERP's own storage.**
- **The old shop's tables from July are closed to the public.** Nothing in them was deleted, and
  nothing uses them.
- **The website's search and visit counts have a limit**, so nobody can fill the ERP with junk.

Nothing changes in how you work.

## 2026-12-25 — Bills: only the PDF goes to WhatsApp

You said you do not want the message, only the PDF.

- **The message is gone.** The WhatsApp button now sends the bill's PDF and nothing else.
- **One press:** the green icon opens the share list by itself. Choose WhatsApp, then the customer.
- If WhatsApp is not in that list, press **WhatsApp is not in the list?** to download the PDF. With the
  customer's mobile number typed, their chat opens too, empty, for the PDF to be attached.

## 2026-12-25 — Bills: send a bill on WhatsApp

You asked for an icon to share a bill from the ERP straight to WhatsApp.

- A green **WhatsApp icon** is now on every bill in **Sales**, next to Print. It is also in the bill's
  view window and at the top of its print page.
- The window has the **message ready**: the customer's name, bill number, date, amount, and what is
  paid or still to pay. Change it if you like.
- **Send the PDF on WhatsApp** (phones, and computers that can share files): choose WhatsApp, then the
  customer, and the bill goes as a PDF.
- **Open the chat**: type the customer's mobile number and WhatsApp opens on them with the message
  typed. The PDF downloads at the same time, to attach there. WhatsApp does not let any website
  attach a file by itself this way.
- The number can be **saved for the customer**, so it is filled in next time.
- Nothing is sent until you press send in WhatsApp. A draft cannot be sent: confirm the bill first.

## 2026-12-24 — Bills: the GST follows the customer's state

You showed a bill for a Himachal Pradesh customer printing CGST + UTGST when it should be IGST.

- **What went wrong:** the bill was first saved as a draft for Walk-in Customer. A walk-in has no
  GSTIN, so the bill took the shop's own state, Chandigarh. When the customer was changed to one with
  a Himachal Pradesh GSTIN (02…), the bill kept Chandigarh, so the tax was split as for a sale inside
  Chandigarh.
- **That bill is corrected:** its place of supply is now Himachal Pradesh (02), so it shows IGST @
  18%. Its total is unchanged. Print it again for the corrected copy; the Google Drive copy updates
  by itself.
- **From now on:** changing the customer on a bill makes the place of supply follow the new
  customer's GSTIN again. A state you pick by hand still counts while that customer stays on the
  bill.
- **A warning** now shows on the bill when the place of supply is not the state of the customer's
  GSTIN ("…GSTIN is from Himachal Pradesh (02), but the place of supply is Chandigarh (04)…"), with a
  button to use the GSTIN's state. It shows even when More options is folded.
- Every other bill was checked: all match their customer's GSTIN state.

## 2026-12-22 — Customers: click a customer to see all their bills

You asked for the same bills window on the Customers page.

- On **Customers**, each customer's name is now a link, in the customer list and in the follow-up
  list at the top. Clicking it opens a window with **every bill for that customer**, newest first:
  the date, bill number, amount, what was received, what is still to receive, and whether it is Paid,
  Part paid, Unpaid, Settled (with the amount let go), Draft or Cancelled.
- At the top: how many bills, the total sold, the total received and what is **still to receive**.
  Drafts and cancelled bills are listed but not added in.
- **Click a bill to see its parts** and the GST on it. **View** opens the bill to see or print it.
- **Money received** opens the payment window for that customer straight from here.
- The Suppliers window and this one are now the same window, so they look and work alike.

## 2026-12-22 — Suppliers: click a supplier to see all their bills

You asked for a window with all the bills of a supplier when you click on them.

- On **Suppliers**, each supplier's name is now a link. Clicking it opens a window with **every bill
  from that supplier**, newest first: the date, the purchase number, **their bill number** (and its
  date), the amount, what is paid, what is still to pay, and whether it is Paid, Part paid, Unpaid or
  Not received yet.
- At the top: how many bills, the total bought, the total paid and what is **still to pay**.
- **Click a bill to see its parts**: part number, name, quantity, rate and amount, and the GST on it.
- **Open** shows the scanned or attached bill, where one was kept.
- **Pay** opens the payment window for that supplier straight from here.
- On a phone each bill is a card, so the amounts are not cut off.

## 2026-12-21 — Parts Lookup: a JCB tag on every part

You asked for the JCB tag on every part in Parts Lookup.

- Every part now carries a yellow **JCB** tag, in Boxes and in List, and the price list's name has it
  too.
- **Searching with "jcb" in front now works**: "jcb boom seal kit" or "jcb 332/Y7055" find the same
  parts as without it. The JCB price list's descriptions rarely say JCB, so these used to find nothing.
- **See photos** searches under the list's brand.
- The brand belongs to the price list. Your current list is JCB. A new list is tagged by its file name
  (a file called "CAT price list" becomes CAT) and JCB otherwise; **Change brand** beside the list's
  name sets it by hand.

## 2026-12-19 — Recording money received: the button says why it is waiting

You could not record ₹26,365.92 received against RKCPL LTD's bill 805: Record Payment stayed grey.

- Record Payment needs the **amount received** to match what is **applied to the bills**, to the
  paisa. The window now always says what is missing: no amount yet, nothing applied yet, an amount
  not applied (for example ₹26,366 received against ₹26,365.92 due), or more applied than received.
  When the two differ, a button sets the amount received to what is applied.
- **Typing only into a bill's Apply box is now enough:** Amount Received fills itself with what is
  applied. Typing your own amount still works; clear it to go back to following the bills.
- A bill's balance is shown with its paise (₹26,365.92, not ₹26,366), so the figure you copy is the
  real one.

## 2026-12-19 — No date, time or page title at the top of a printed bill

You asked why "12/19/26, 10:38 AM … JDE ERP — Jai Durga Enterprises" printed at the top of the bill.

- That line, and the web address and page number at the bottom, are added by the browser (Edge or
  Chrome) in the page margin. Bills, the office copy, a month's bills and quotations now print with
  **no page margin**, so the browser leaves them out. The bill keeps a 10 mm white border of its own,
  and still fits on one A4 sheet.
- The light grey strip that could show under the bill when "Background graphics" is ticked is gone:
  printed pages are white all over.
- If the line still shows, in the print window choose **More settings → Margins: Default** (or untick
  **Headers and footers**).

## 2026-12-17 — Parts from a bill that prints only codes get proper names

You asked "what is this" about a part named `JCB-3DX-2021-22-STAB-400/03292-045-065-PR`.

**What happened.** The KRISHNA HYDRAULICS bill (PO-1013) prints its NOK seal kits only as codes. Four
of its lines were new to your Stock, so four parts were made with the code as both their name and
their part number.

**Fixed now.** Each code holds the JCB number of the kit, and your JCB price list confirms each is a
seal kit, so the four are now set up like your other seal kits:

| Was | Now |
|---|---|
| JCB-3DX-2021-22-STAB-400/03292-045-065-PR | **400/03292 Stabilizer Seal Kit (3DX 2021-22)** |
| JCB-3DX-2021-22-BKT-336F1480-060-085-PR | **336/F1480 Bucket Seal Kit (3DX 2021-22)** |
| JCB-3DX-2021-22-BOOM-336F1477-060-105-PR | **336/F1477 Boom Seal Kit (3DX 2021-22)** |
| JCB-3DX-EXTRA-LIFT-336/F1985-PR | **336/F1985 Loader Lift Seal Kit (3DX Xtra)** |

- Category Seals, HSN 4016, and Fits filled in. The supplier's code is kept as an **other number** on
  each, so the next KRISHNA bill with that code finds the same part.
- Each change is in the Log Book. Their selling price is still the same as cost: set your price.

**From now on**, when a scanned bill has an item that is only a code with a JCB number in it, the new
part is named the same way, using the JCB price list in Parts Lookup. A code without a JCB number,
or one the price list does not know, is kept as it is rather than guessed.

## 2026-12-17 — Groq reads bills again

You sent a screenshot: "No AI service could answer: Groq no longer offers the model it is set to use,
Z.ai (GLM) could not be reached, Google could not be reached."

- **Groq:** Groq retired the picture-reading model the ERP used (Qwen 3.6) on 14 September 2026,
  so every bill photo or PDF sent to Groq had been failing. It now uses Groq's replacement, **Qwen
  3.8**, which reads bills the same way. Groq is the quickest of your free AIs, so scans should
  rarely fail now when Google is busy.
- **GLM (Z.ai):** its free picture model sometimes says "temporarily overloaded" for a moment. The
  ERP now waits 2 seconds and asks once more before moving on.
- **Google** was simply overloaded at that moment ("high demand"); nothing to change on our side.
- A PDF bill is now read up to its first **3 pages** (the most Groq's model accepts at once).

## 2026-12-17 — A PDF bill scans even when Google's AI is busy

You sent a screenshot: scanning a PDF bill said "Reading a PDF needs Google's AI, and it is not
available right now". Google had not answered in time, and the other AI services cannot open a PDF.

- **The ERP now turns each page of a PDF into a picture before scanning it**, in your browser, in
  under a second. The AI reads the pictures, so when Google is busy, Groq or GLM reads the bill
  instead, exactly as they already did for a photo of a bill.
- Up to 4 pages are read, together, as one bill.
- The PDF itself is still what is kept as the bill, in Bills & Invoices and Google Drive.
- The same applies to **Stock → upload a list** when the list is a PDF.
- Only if a PDF cannot be drawn in the browser does the scan fall back to Google alone, and then
  the old message (take a photo instead, or try again in a few minutes) still appears.

## 2026-12-16 — Type a customer's GST number and their details fill in

You asked for the customer's details to fill in on the bill from their GST number, as other billing
software does.

- **On a bill**, under Customer, there is a new box: **Or type the customer's GST number**.
  - A customer you have **already saved** is chosen at once, with their address, and the place of
    supply follows their state.
  - A **new** GST number opens **Add Customer Account** with the number filled in. The **name, Bill
    To address (with state and PIN code) and GST status** then fill in by themselves from the GST
    records. Press **Save Customer** and the customer is on the bill.
  - A mistyped number says so straight away.
- **On the Customers page**, the GST number is now the first box of Add a customer, and fills in the
  rest the same way. If that GST number is already saved for another customer, it says so instead,
  so you don't add the same customer twice.
- Only boxes that are still empty are filled, so nothing you typed is lost. The GST records' legal
  name is used; **Use the trade name** swaps in the shop name when they have one.
- A GST number that is **cancelled or suspended** in the GST records is shown in yellow, with a
  warning to check before giving a GST bill.
- **What it costs:** the details come from gstinapi.in, a GST data service. It gives up to 75 free
  lookups (no card needed), then packs from ₹199 for 250. One lookup is used only for a new GST
  number; a saved customer, a mistyped number or a failed lookup uses none. The form shows how many
  free lookups are left, and each lookup is written in the Log Book.
- **To switch it on:** add the key from gstinapi.in in Vercel as `GSTIN_API_KEY`, then redeploy.
  Until then, everything else above works and the name and address are typed by hand.

## 2026-12-16 — Local names in Parts Lookup, and editing a listing that is on the website

**Parts Lookup: local names.** You asked for a way to give parts the names they are called by locally.

- Every part in Parts Lookup has an **Add local name** button. Type the name customers and mechanics
  use, such as "kamani" or "bucket wala pin", in English or Hindi, and press **Add**. A part can have
  up to 10 names, and you can remove one with its ×.
- The **search finds the part by its local names**, so typing "bucket wala" finds the part you named
  that. The names show on the part as **Also called**, in both Boxes and List view.
- The names are kept by part number, so they **stay when you upload a new price list**.
- Adding or removing a name is recorded in the Log Book.

**Website Catalog: editing a live listing.** You said there was no way to edit a part that is
already on the website. The editor always allowed it, but it did not look that way.

- In the Website Catalog list, **Open** is now **Edit**, and the part's name opens it too.
- On a listing that is live, a note says that you can change anything and press **Save and update
  website**. The website shows the change within a minute, with no need to unpublish it first.
- In **Stock**, a part's window now shows **On your website** with an **Edit website listing**
  button when it has a listing.

## 2026-12-15 — Parts Lookup: a photo link on every part

You asked for a link to the part's photos, so you can recognise a part quickly.

- Every box in **Parts Lookup** now has a **See photos** link. It opens Google Images in a new tab,
  searched for "JCB", the part number and its description (for example "JCB 811/50483 PIVOT PIN
  50X250MM").
- **List** view has a new **Photos** column with the same link.
- If you stock the part and have added your own photo to it in Stock, that photo is shown in the box
  as well.

## 2026-12-15 — Parts Lookup: the JCB price list as a reference

You asked for a lookup to find any part in the JCB price list, kept as a reference and not added to Stock.

- **New screen: More → Parts Lookup.** Upload the price list once with **Upload a price list** (the
  JCB Dealer Price List Excel file). Every part in it is kept, all 87,675, only as a reference:
  nothing goes into Stock, bills or reports.
- **Search** by part number, written any way (332/Y7055, 332-y7055), or by words, even where the list
  runs them together ("pivot pin" finds PIVOTPIN). An exact part number comes first.
- **Filter** by part type (Filters, Seals & Gaskets, Pins & Bushes and so on), by machine
  (backhoe loader, excavator, telehandler...) and by **Fits the 3DX** or **Older 3D (check)**.
- Each part is shown in its own **box**: part number, description, part type and machine, MRP,
  dealer price, GST and HSN, a **Fits 3DX** tag, and whether you already stock it ("3 in stock",
  "In your list, 0 left" or "Not stocked"). **List** shows the same as a table.
- When JCB sends a new list, upload it the same way: it replaces the old one only once it has fully
  loaded, so a failed upload never leaves the screen empty.

## 2026-12-14 — Freight paid separately, shared over the items

You asked for a way to enter freight by hand when it is not on the bill, shared among the items by
their value.

- The scanned-bill review screen has a new box: **Freight paid separately, not on this bill (₹)**.
- The amount is **shared over the items by their value** and added to each part's cost in Stock.
  For example, ₹350 on items worth ₹2,100, ₹1,300 and ₹100 adds ₹210, ₹130 and ₹10.
- It is **not added to what you owe the supplier**: the bill's total and the supplier balance stay
  as the bill says. Under the items: "+ Freight paid separately ₹350 = these parts cost ₹4,480 in all".
- Freight printed **on** the bill still goes in **Freight / other charges on this bill**, which is
  added to the bill's total with GST.

## 2026-12-14 — Scanned bills read discounts and freight

You found that a scanned bill's discount was not read, so the ERP's total was quite different from
the bill's.

- The scan now reads **each item's discount** (Disc %, or a lower amount printed for the line), a
  **discount on the whole bill** (cash or trade discount), and **freight or other charges**.
- Each part's cost in Stock is its rate less its discount, less its share of the bill discount,
  plus its share of freight, plus GST. So the purchase total matches the bill.
- On the review screen: a **Disc %** box on every item, and **Discount on the whole bill** and
  **Freight / other charges** boxes above the items. Under the items: Items, Discount, Freight,
  Before GST, GST and Total, with **"✓ Matches the bill's total"** or how much it differs.

## 2026-12-14 — What to Order starts empty

You asked for the What to Order list to be empty, with only the parts you add on it.

- The list no longer fills itself with every part that is out of stock or running low. Type a part
  name or number in the box to add what you want to order.
- **Add what is running low** is still there as a button, for when you do want those parts.
- Your saved list was cleaned up once: the parts you had **ticked** were kept and the unticked ones
  removed. Press **Clear** to empty it completely.

## 2026-12-14 — Scanned bills now include GST

You noticed that a scanned bill did not add GST to the items' prices. The scan read each rate as
printed (before GST), so the purchase total was short of the bill, the supplier balance was short by
the GST, and the GST was never recorded.

- The scan now also reads the bill's **GST rate**, whether its rates are **before GST or already
  include it**, and the bill's **grand total**.
- As you chose, **each part's cost in Stock includes the GST you pay**: ₹1,200 + 18% goes in as
  ₹1,416. The purchase total is the bill's total with GST, which is what you owe the supplier.
- The GST is also saved on the purchase (for example "including ₹630 GST"), so you have the figure
  for your GST return.
- On the review screen, above the items: **GST on this bill** (No GST, 5, 12, 18, 28%) and **Rates
  printed on the bill are: Before GST / Already include GST**. Each line can have its own rate (a
  bill can mix 18% and 28%) and shows its cost with GST.
- The total is checked against the total printed on the bill: "✓ Matches the bill's total", or how
  much it differs, so a wrong rate is caught before saving.
- If the scan cannot see any GST, a supplier with a GSTIN is taken as 18% added on top, and one
  without a GSTIN as no GST. Check it on the review screen.
- Purchases already recorded (PO-1011) are not changed.

## 2026-12-13 — Free GLM (Z.ai) added as an AI backup

You asked for a free Chinese AI as good as Gemini. Zhipu's GLM "Flash" models on Z.ai are free and
can read photos, so they are now a backup.

- **What it does:** writes report summaries and advice with glm-4.7-flash, and reads supplier bill
  **photos** with glm-4.6v-flash. It does not read PDF bills and does not make pictures; those stay
  with Google Gemini.
- **Where it sits:** after Gemini and Groq, before Cerebras. If Claude's key is added, Claude still
  goes first.
- **To switch it on:** make a key at z.ai (API keys), then in Vercel → jde-erp → Settings →
  Environment Variables add `ZAI_API_KEY` with that key, and redeploy. Until then nothing changes.
- **Good to know:** bills and figures sent to it go to Z.ai's servers (a Chinese company). The
  free models take one request at a time, so when busy the ERP simply moves on to the next service.

## 2026-12-13 — AI: a service out of credit no longer slows every answer

You asked whether all the AI services are working. Checked in Vercel on 13 December at about 9:50 PM:
Groq answers; Google (Gemini) was briefly overloaded (Google's side, temporary); Cerebras says
"payment required" (its free use has ended); Claude and OpenRouter have no key yet.

- Cerebras's "payment required" reply was not recognised, so the ERP asked Cerebras first on every AI
  request and waited for it to refuse. An account out of credit is now set aside for 10 minutes at a
  time, like one that has used up its free allowance, so the working services answer straight away.

## 2026-12-13 — HSN codes filled in automatically

You asked why new parts always had a blank HSN code, and for it to be filled in automatically.

- **Every new part now gets an HSN code**, however it is added: Stock → Add a part, New part on a
  bill, a scanned purchase bill, or an uploaded list. If you leave the HSN box blank, the box shows
  the code it will save, with the reason under it (for example "Filled in: usual code for
  filters"). Type over it to use your own code.
- How it is worked out, from your own parts first:
  1. the same part already in Stock;
  2. your parts with a similar name ("Boom Tube (2006)" takes 8412, like your "boom tube 3dx");
  3. a word in the name (filter 8421, bearing 8482, seal 4016, oil 271019, pump 8413, bolt/nut
     7318 and so on), checked against the part's category;
  4. the code most of your parts in that category use;
  5. otherwise 8431, the usual code for JCB machine parts.
- Checked against your 344 parts that already had codes, it agreed with your code (first 4 digits)
  84% of the time. Most differences were parts you had coded two different ways.
- The 7 parts added this week without a code were filled in: SP-00295 Planetary Gear Complete Set
  8483, SP-00296 and SP-00299 KPC Kit 8431, SP-00297 BKT Pin bush kit 8431, SP-00298 KING PIN KIT
  8431, SP-00302 SERVO API CK 4 15l 271019, SP-00303 Boom Tube (2006) 8412.
- These are best guesses. Ask your accountant to confirm the codes on your best-selling parts once.

## 2026-12-13 — Add a new part while making a bill

You asked for a quick way to add a part that is not in Stock yet, without leaving the bill.

- When the search box on a bill finds nothing, it now offers **Add “…” to Stock**. Press it, or just
  press **Enter**. A **New part** button above the search box does the same at any time.
- A small form opens with what you typed already filled in: a leading part number (like GN-U107)
  goes in Part number and the rest in the name. Only three things are needed: the **name**, the
  **selling price**, and **how many you have now** (count the ones on this bill too). Cost price,
  HSN code, brand and category are optional. A blank part number gets the next SP- number.
- **Add to Stock & bill** saves the part in Stock, with its cost as its first batch so profit is
  right from its first sale, and puts it on the bill at that price. The bill stays open where you
  left it, and the part is found by search from then on.
- A part already in Stock is named instead of added twice ("32/925694 is already in Stock as Fuel
  filter 3DX"), so you can pick it from the list instead.
- **Bill it as a one-off line** is still there for something you will never stock (like a
  service charge). It moves no stock and is not saved as a part.

## 2026-12-13 — AI: no paying twice for one answer

You asked to cut the AI's token use.

- **Claude is no longer raced.** When an AI answer took more than a few seconds, the ERP started a
  free service alongside it and used whichever finished first. If the free one won, Claude's work
  was thrown away but still paid for. Now Claude is given its full time; a free service only steps
  in when Claude actually fails (busy, out of credit, or no answer), and then at once.
- **Token use is logged per feature** in the server log (Vercel → Logs, search "[ai] anthropic"),
  e.g. "purchase_document: 2,710 in, 1,402 out", so the real figures can be checked against the
  estimate. What you are billed is on the Usage page at console.anthropic.com.

## 2026-12-13 — Claude Haiku as the main AI

You asked to add Claude Haiku, so the AI stops failing when the free services run out.

- The ERP can now use **Claude Haiku 5.5** (Anthropic). Once its key is added, it answers **first**
  for everything: bill scans (photos and PDFs), part details, blog articles, report summaries and
  advice. It is paid, so there is no daily free limit to run out.
- The free services (Google Gemini, Groq, Cerebras, OpenRouter) stay as **backups**: if Claude is
  busy or out of credit, the next one answers by itself. **Photos are still made by Google Gemini**
  (Claude does not draw).
- Rough cost at your usage: a few rupees a month for text and bill scans (about ₹0.11 a scan).
- **To switch it on** (one time): create a key at console.anthropic.com (add a little credit under
  Billing), then in Vercel → your ERP project → Settings → Environment Variables add
  `ANTHROPIC_API_KEY` with that key, and redeploy. Until then everything works exactly as before.
- If every service fails, the message now names Claude too, and says to top up its credit when
  that is the reason.

## 2026-12-13 — What to Order: tick the parts to order

You said you couldn't choose which items on What to Order to add and which not.

- Each part on the requirement sheet now has a **tick box**, and the box at the top ticks or
  unticks them all. An unticked part stays on the sheet (greyed) for another day but is left out
  of this order: Print, WhatsApp, Copy and Make purchase use only the ticked parts, and the count
  and rough cost below the list follow them ("2 of 3 parts ticked · 17 pcs · about ₹9,150").
- **Order from:** type or pick the supplier next to Make purchase. Before, Make purchase stayed
  greyed out unless every part on the sheet named the same supplier, or one was picked in "Show".
  When all the ticked parts name the same supplier, it is filled in for you.
- What you tick is remembered on this computer, like the rest of the sheet.

## 2026-12-12 — HSN codes from scanned bills

You asked for the HSN code of every scanned item.

- **HSN has its own column** on the Record Purchase from File screen, next to each item. It used
  to be a small box tucked under the item.
- **The scan reads more HSN codes.** It reads each line's HSN/SAC column, and when the bill prints
  HSN only in its tax summary at the bottom with a single code for the whole bill, it uses that
  code for every line. Codes are kept as digits ("8431.49.90" becomes 84314990).
- **Hints on each line:** a part you already have shows its own HSN ("Your part has 8708"); a
  new item with no HSN says "Not on the bill; type it"; a code that isn't 4, 6 or 8 digits is
  flagged.
- When you record the purchase, **new parts are created with their HSN code**, and a part you
  already have gets the bill's HSN only where its own is blank. An HSN you entered yourself is
  never replaced.

## 2026-12-12 — Choose which items on a scanned bill to add

You asked for a way to pick which items from a scanned bill get added and which don't.

- Each item on the **Record Purchase from File** screen now has a **tick box**. Untick anything
  you don't want in stock: freight, an item you returned, a line the scan misread.
- The box at the top of the column ticks or unticks every item at once.
- An unticked item shows **Not added**. It isn't counted in the total or the balance to the
  supplier, isn't checked for problems, and isn't recorded.
- Below the list it says how many items will be added ("2 of 3 items will be added"), and the
  message after saving says how many were left off.

## 2026-12-12 — Scanned bills now read the supplier's phone and email

You said scanning a bill did not pick up the supplier's number and email.

- **Scan a bill** now also reads the supplier's **phone number** and **email** from the bill's
  letterhead or footer (theirs, not yours). If several numbers are printed, the first is used.
- They show on the review screen in **Supplier phone** and **Supplier email**, where you can correct
  them before recording.
- When you record the purchase they are saved to the supplier: on a new supplier straight away, and
  on an existing one only where its phone, email or GSTIN is still blank. Anything you typed for a
  supplier before is never replaced. The message after saving says what was added.

## 2026-12-12 — Supplier categories, editing suppliers, and linking bill items by hand

You said you couldn't add a supplier's category, and that a scanned bill should let you pick the
right part when the supplier calls it something else.

- **Supplier category:** type any category you like (e.g. "Hydraulic hoses"). Suggestions show the
  categories you've already used plus common ones (JCB parts, Hydraulics, Seals, Bearings…). It was
  a fixed list of six car-part names before.
- **Edit a supplier:** each supplier now has an **Edit** button for category, phone, email, GSTIN
  and credit terms. The name stays as it is, because purchases and payments are filed under it.
  Adding a supplier whose name already exists now says so instead of making a second one.
- **Scan a bill → "Pick from my parts":** a line that matches nothing in Stock now has a **Pick
  from my parts** button. Search your parts the same way as on a bill and choose the right one.
  A matched line has **Wrong part? Pick another**, and "Same part?" has **Pick another** too.
- **The ERP remembers it:** when you record the purchase, it keeps what *that supplier* calls the
  part. Their next bill matches that line by itself ("you linked this supplier's name for it
  before"). It is per supplier, so one supplier's wording never changes how another's bill reads.
  A part number printed on the bill still counts first.

## 2026-12-10 — Job Cards fixed and filled out

You said the job card was broken, with features missing. Fixed and added:

- **More details on each job:** customer phone (filled in from the customer), hour meter reading,
  mechanic, date promised, estimate given, labour charges, and work done.
- **Labour goes on the bill:** when you press **Bill & take payment**, the labour charge is added
  to the job's bill as its own line, "Labour / service charges (JOB-1004)".
- **Overdue jobs:** a job past its promised date shows **Overdue**, and a note at the top says how
  many there are.
- **Print job card:** a full A4 job card with your shop's name, the machine, complaint, work done,
  parts and labour, and signature lines for the customer, the mechanic and the shop.
- **Repair done** asks what work was done. A ready job then has **Tell customer on WhatsApp**
  (machine, work done, parts + labour) and **Call**.
- **Search** by job number, customer, machine number, phone or mechanic.
- **Estimate vs actual:** each job shows parts + labour against the estimate given.
- **Cancel job** now works when parts are on it: the draft bill is deleted with it and the parts go
  back in stock. Before, it told you to go and delete the bill in Sales first.
- **Fixed:** a job whose bill was deleted (like JOB-1004) now says so plainly, and "Add parts"
  starts a fresh bill.
- **Fixed:** opening a job's bill straight from its link, or after refreshing the page, could say
  "That job card was not found".

## 2026-12-10 — Reports fixed

You said Reports had things that didn't make sense. Fixed:

- **Profit was wrong:** every part you have sold went into stock with a cost of ₹0, so Reports
  counted the whole sale as profit. Now a sale from ₹0 stock counts as "cost not known", and Reports
  says which parts need a cost price, with an **Add cost prices** button. Once you add a part's
  cost price, its past sales use it (marked as an estimate). Same on Profit by Part.
- **Revenue vs. Costs** now compares sales before GST with costs, like for like (it compared sales
  with GST against costs without it).
- **GST:** input tax credit counts only purchases actually received. If purchases carried more GST
  than sales, it shows the credit carried forward instead of ₹0.
- **GST tab → GSTR-1 summary for your CA:** sales split into B2B (buyers with a GSTIN) and B2C, and
  an **HSN-wise summary** (quantity, taxable value, IGST, CGST, SGST/UTGST per HSN code), worked out
  from the bills as printed. Sales on parts with no HSN code are flagged.
- **Sales tab:** every bill in the period (25 at a time, then Show all), each opening the bill;
  dates written out; what is still owed; Paid / Part paid / Unpaid; and **Top customers**.
- **Stock Value:** blank categories read "No category", sorted by value, and it says how many parts
  in stock have no cost or sale price (they count as ₹0), with an **Add prices** button.
  "Expected Margin" is now "Profit if all sold".

## 2026-12-10 — Your bank details on bills

You asked for the shop's bank details on the bill, in a separate box.

- **Settings → Companies → Edit → Bank details on bills:** bank name, account number, IFSC code and
  branch. The IFSC is checked as you type (4 letters, a 0, then 6 letters or digits).
- Every bill then prints a **Company's Bank Details** box of its own, under the grand total:
  account name (your company), bank name, account number, IFSC and branch. Both copies print it,
  and the saved PDF is redrawn with it.
- Leave the account number blank to keep the box off the bill.

## 2026-12-09 — Margin is now profit on cost

You said the margin was the wrong calculation: a part bought at ₹1,200 and sold at ₹8,500 showed
85.9%.

- **Margin is now profit ÷ cost**, the way the shop counts it. That part shows **608.3%** (₹7,300
  profit on ₹1,200). It used to be profit ÷ sale price.
- **Changed everywhere margin shows:** Stock (each part and the average at the top), Change prices &
  stock, the part's own page, the part form, Reports → Profit, and each customer's profit.
- **"Price from cost"** (Change prices & stock → Change many prices at once) now adds that percent on
  top of the cost: a part that cost ₹800 with 25% sells for ₹1,000. Above 100% is allowed.
- No prices or costs were changed; only how the percentage is worked out.

## 2026-12-09 — E-way bills from the bill page

You asked what to do when a bill needs an e-way bill, and asked for the ERP to make it easier.

- **When it's needed:** a bill over Rs. 50,000 (GST included) whose goods leave in a vehicle. The bill
  page now says so in a yellow box when such a bill has no e-way bill number yet. Mohali, Zirakpur
  and Panchkula are other states, so the limit always applies there.
- **Make e-way bill** opens a panel on the bill. Check the vehicle number (taken from "Dispatched
  through" when it is written there) and the two PIN codes (taken from your address and the
  customer's when they end with one). Distance can be left blank; the site works it out.
- **Download e-way bill file**, then on ewaybillgst.gov.in go to e-Way Bill → Generate Bulk, choose
  the file and press Upload & Generate. Nothing has to be typed into the site again.
- **Type the 12-digit number back** in the panel and press Save number. It prints on the bill under
  E-Way Bill No., and the saved PDF is redrawn with it.
- The panel also lists every value the e-way bill carries (from, to, value, tax, HSN codes), so it
  can be typed by hand if the site ever refuses the file. It says plainly what is missing first: a
  PIN code, a part without an HSN code, a bill older than 180 days, or a cancelled bill.
- Bills of Rs. 50,000 or less show only a small "E-way bill" button, for when a customer asks for one.

## 2026-11-24 — Bills: part numbers optional, and three lines taken off

You asked for part numbers on bills to be optional, and for some lines to come off the bill.

- **Part numbers on bills** is a new choice in Settings → Companies → Edit: print every part number
  (as before), print only real part numbers, or don't print part numbers. "Only real" leaves off the
  codes the ERP made up for parts added without their real number (like BKT-P127); 164 of your 263
  parts have one of those. The part's name is always printed.
- **Taken off every bill:** "This is a computer generated invoice." and the "Received / Balance due"
  line under it.
- **Place of Supply and State Code** under Bill To and Ship To are taken off too, except where GST
  rules ask for them: a sale to another state, and a sale of Rs. 50,000 or more to a customer
  without a GSTIN. Those bills still show them.
- Bills you have already made follow all of this when they are next opened, printed or saved as PDF.

## 2026-11-21 — A fourth AI service: OpenRouter

You asked to add another AI company as a backup.

- The ERP can now use **OpenRouter** as well as Google (Gemini), Groq and Cerebras. One OpenRouter
  key reaches many companies' AI models, several of them free.
- It is a **backup only**: the ERP asks it last, when the other three have failed or used up their
  free allowance for the day. It never goes first, so it never slows anything down and its small
  free allowance is kept for when it is needed.
- Free models on OpenRouter come and go, so the ERP tries a short list of good free ones in turn,
  passing over any that has gone or is busy. It writes text only (articles, descriptions,
  summaries); photos still need Google.
- **To switch it on:** make a key at openrouter.ai (Keys), then in Vercel open your ERP project →
  Settings → Environment Variables, add `OPENROUTER_API_KEY` with the key, and redeploy.

## 2026-11-21 — Blog: schedule posts, and see who visits your website

From the blog audit, items 1 and 9.

**Schedule a post**
- In a post, **Schedule…** (next to Publish) asks when it should go on the website, in India
  time; it suggests tomorrow at 9 in the morning. Press **Schedule** and the post appears on
  jd-enterprise.com by itself at that time, within a minute. Write several posts in one sitting
  and schedule them a few days apart.
- A scheduled post shows **Scheduled** with its time in the Blog list and the editor. Until then
  it is not on the website, in the website's list of articles or in the sitemap. **Publish now**
  puts it on straight away; **Cancel schedule** makes it a draft again.

**Website visits** (under More)
- A new screen shows how many times each page of your website was opened, and how many WhatsApp,
  call and share taps each page brought, for the last 7, 30 or 90 days: totals, visits per day,
  every blog post and product with its own numbers, and where visitors came from (Google,
  WhatsApp, typed in and so on).
- Built into the ERP as you chose: no outside account and no cookies. Only the counts are kept,
  never anything about who visited. Search engine robots are not counted.
- Counting starts when the website update is live.

## 2026-11-20 — Blog: photos in one press, fuller articles, share on WhatsApp

From the blog audit.

- **Photos in one press.** In **Photos for this post**, each photo now has **Generate photo**: the AI
  makes it here from its prompt in about half a minute, with the same Gemini image service as the
  Website Catalog, and it goes into the post. **Make all photos** makes every missing one in turn.
  **Generate again** (it asks first) makes a new one in place of a photo you do not like. Upload
  photo is still there for photos you make elsewhere or take yourself.
- **Fuller articles.** Your first posts were written by the backup AI at about half the length you
  asked for (about 550 words of 1,000). Drafts are now always started with Gemini, which writes the
  fuller article, and given 25 seconds before the backup is asked. A draft that still comes back
  well short is sent back once to be filled out, keeping its headings.
- **Share on WhatsApp.** A published post has **Share on WhatsApp** in the editor and in the Blog
  list. WhatsApp opens with the title, summary and link ready; pick a customer, a group or a
  broadcast list. **View on the website** now opens the post on jd-enterprise.com.
- After publishing or saving a published post, the website shows it within a minute.

## 2026-11-20 — Blog: every new post in a different format

You asked for each new blog post to come out in a different format.

- **Write a new post** now has **4. What kind of article?** with ten formats: Complete guide,
  Step-by-step, Checklist, Mistakes to avoid, Fault finder, Myths and facts, Comparison, How it
  works, Quick tips and Buyer's guide. The AI lays the article out in that shape: a checklist has
  tick boxes to follow at the machine, a fault finder starts with a table of symptoms, causes and
  what to check first, myths and facts puts each myth against the truth, and so on.
- **You do not need to choose.** The writer opens with the format your recent posts have not used
  already chosen, marked **Up next**. No two posts in a row share a format, and all ten are used
  before any comes round again. Tap another format if you want something else.
- Articles can now have **tick-box checklists** and **tables**, on the ERP's pages, in the preview
  and on jd-enterprise.com. If you edit an article by hand: `- [ ] item` makes a checklist item, and
  a table is `| Heading | Heading |`, then `| --- | --- |`, then one row per line.
- The Blog list shows each post's format under its machine, the editor shows "Written as: …", and
  the website shows it on the card and above the title, for example "BACKHOE LOADER · CHECKLIST".
  Posts written before this read as a guide, as before.

## 2026-11-20 — Website Catalog: remove a listing's photo

You asked for a way to remove the photo on a Website Catalog listing.

- Under the listing's photo there is now **Remove photo**. It asks once, then takes the photo off.
  The listing shows "Needs Image" again, and you can choose or generate a new photo.
- On a listing that is **on the website**, Remove photo is not offered. A published listing must
  always have a photo, the same rule as before publishing. To change it, upload or generate a new
  photo (it replaces the old one), or unpublish the listing first and then remove it.
- After **1. Choose Product Photo**, a **Clear** button next to "… is ready." lets you drop the chosen
  photo before you press Generate, if you picked the wrong one. It saves nothing.

## 2026-11-20 — Blog: upload the photos, and they go into the post

You asked for an upload button so the photos you make go into the blog post in the right place.

**Uploading**
- In **Photos for this post** (beside the post), each photo now has an **Upload photo** button.
  Make the photo from its prompt, press Upload photo and choose it. It shows straight away as a
  small picture, with **Replace photo** and **Remove** under it.
- The **cover photo** appears at the top of the post, under the title, on the post's card in the
  list of guides, and in the preview when someone shares the link on WhatsApp.
- Every other photo appears **after the section it belongs to**, for example after "What to check
  every day". Each photo has a **Where it goes** box listing the sections of your article, so you can
  move a photo, or put it at the end.
- If you change a section's heading so a photo no longer has its section, that photo goes to the
  end of the article instead of disappearing. Its box says so.
- **Add your own photo** adds a real photo you already have, such as a part on your shelf. It goes
  at the end, or becomes the cover if the post has none yet.
- Each photo has an **Alt text** box, one line saying what it shows, for Google. The AI fills it in;
  change it if your photo shows something else.
- Big phone photos are made smaller before they are uploaded, so they load quickly on the website.
- **Make new photo prompts** never removes a photo you have uploaded. Only the prompts that don't
  have a photo yet are replaced.
- **Preview** shows the photos exactly where the website will put them.

**What the public sees:** only the photos you uploaded and their alt text. The photo prompts never
appear on the website or in the feed for jd-enterprise.com.

No change to the database was needed. The photos are stored in the same place as your Website
Catalog photos, in their own folder.

## 2026-11-19 — Blog: the AI writes articles (and photo prompts) about backhoe loaders, rock breakers and excavators

You asked for something that writes new blog posts on all the topics around JCB backhoe loaders,
rock breakers and excavators. It is under **More → Blog**.

**Writing a post**
- Press **Write a new post**. Choose the machine: Backhoe loader, Rock breaker, Excavator, or Parts
  & general.
- Choose a topic. There are 50 ready topics, such as "Why rock breaker chisels break, and how to
  make them last longer" or "Excavator undercarriage care". Topics you have not written yet are at
  the top; written ones are marked **Written**. Or type your own topic.
- If you want, add a note the article should say, for example "we keep chisels and bushes for most
  breakers in stock". Choose Short, Standard or Long, and press **Write the post**.
- The AI writes the first draft in about a minute, in plain English, with headings, steps, safety
  notes and a few common questions at the end. It is saved as a **draft** straight away.

**Checking and publishing**
- The draft opens in an editor. Change the title, the summary that Google shows, the web address,
  the article or the questions. **Preview** shows it exactly as the website will.
- A yellow box, **Check before publishing**, lists what the AI was not sure about (for example a
  greasing interval that depends on the model). It is only for you and never appears on the website.
- Press **Publish** when you are happy. Nothing goes on the website before that. You can take a post
  off the website again at any time, or delete it.
- The AI is told never to make up pressures, part numbers, prices or phone numbers, and never to
  claim you are an authorised dealer. Your phone number and a link to your parts catalog are added
  under every post by the ERP itself, from your company details.

**Photos for each post**
- With every draft the AI also describes the photos the post needs: one **cover photo** and two or
  three photos for inside the article, each saying which section it goes after.
- Each one is a ready prompt for an AI image tool such as Gemini or ChatGPT. Press **Copy prompt**,
  paste it into the tool, and it makes that photo. **Copy all** copies every prompt at once.
- Every prompt asks for a realistic photo of a plain yellow machine with **no logos, brand names or
  writing**, so the photos never show a maker's badge you don't own.
- Each photo also comes with **alt text**: one line saying what it shows, for Google. Keep it with
  the photo when you put it on the website.
- Changed the article? Press **Make new photo prompts** to get a fresh set that matches it.
- The photo prompts are only for you. They never appear on the website.

**On the website**
- Published posts appear at **/blog**, with a list of all guides and a page for each, and are added
  to the sitemap so Google finds them. Each page has a "Need parts for your machine?" box.
- jd-enterprise.com can show them too: the ERP now offers them at /api/public/blog, the same way it
  already offers your catalog. Showing them on jd-enterprise.com needs a small page added to that
  website's own code.

The blog keeps its posts in one new table in the database (`scripts/blog-posts.sql`), added on
19 November with your go-ahead, plus one column for the photo prompts
(`scripts/blog-photo-prompts.sql`). Neither changed anything that already existed. If posts ever cannot be
loaded, the Blog screen says so and does not let you write, rather than looking empty.

## 2026-11-15 — Prices, stock and bills made simple

You said two things were hard. Prices keep changing, and uploading stock and prices was difficult.
And making a bill, cancelling one and taking goods back was too complicated. Both are changed.
Nothing was removed: every figure is worked out the same way, and no record was touched.

**Change prices & stock (new screen)**
- Stock has a new button, **Change prices & stock**. Home has it too, as **Change prices**.
- It is one list of all your parts. Each part has three boxes: **Stock, Cost, Sale price**. Type the
  new number in any box. A changed box turns yellow and shows what it was.
- Press **Enter** or the down arrow to go to the same box on the next part, like a column in Excel.
  **Esc** puts a box back.
- Nothing is saved until you press **Save changes**. The bar under the list always says what will
  change ("3 parts changed: 2 sale prices, 1 stock count"). **Undo all** puts everything back.
- The margin on each part updates as you type. A part that would sell at or below its cost is shown
  in red, and the bar says how many there are before you save.
- **Change many prices at once:** raise or lower sale prices by a percentage, or set each sale price
  from its cost to keep a margin you choose. Round to the nearest ₹1, ₹5 or ₹10. It works on the
  parts shown, so pick a brand or category first to change only those. It only fills in the boxes;
  you still look them over and press Save changes.
- Tabs at the top show only the parts with **no sale price**, or the ones selling **at or below
  cost**, so they are easy to fix.
- Each part is saved exactly as its own Edit form saves it, so the Log Book shows each change.

**Upload a stock or price list (one step now)**
- Stock → More → **Upload a stock or price list**, or **Upload a stock list** on Home.
- Step 1: **Download my stock & price list**. It is a spreadsheet of all your parts with their
  stock, cost, sale price and MRP. Change the numbers in Excel and save it.
- Step 2: upload it. A supplier's price list, a photo or a PDF works too.
- The ERP then shows one screen: how many parts will be **updated**, how many **new** parts will be
  added, and which rows are left alone and why. Each change is shown as old → new.
- Before, an uploaded file could only change cost prices, or add new parts. It could not update
  stock or sale prices of parts you already had. Now one file does all of it, with one button.
- **An empty box in the file changes nothing.** It is never read as zero. If the file would set a
  part's stock to 0, the screen warns you first.
- Tick boxes let you leave out Stock, Cost, Sale price or MRP for the whole file. Use this when a
  supplier's quantity column is not your stock.
- Numbers typed with commas or ₹ ("1,250", "₹ 1250") are now read correctly. They used to be read
  as nothing.
- When one part number is kept in two brands, the Brand column says which one. If it is missing,
  that row is left alone instead of guessing.
- The three older jobs (cost prices only, add everything as new, fill in part numbers) are still
  there under **Do something else with this file**.

**Return or cancel a bill (one window instead of three)**
- A bill's **⋯** menu had Return goods, Cancel this bill and Delete. It now has one entry,
  **Return or cancel**. Sales has a **Return or cancel a bill** button at the top, and so does Home.
  From those you first pick the bill: type its number, the customer, or a part on it.
- The window asks **What happened?** with two answers:
  - **Goods came back.** Press − / + for how many came back, or **Return everything**. Tick
    "Damaged" for anything that can't be sold again. The window shows exactly how much comes off the
    bill, how many pieces go back into stock, and any money to give back.
  - **Cancel the whole bill.** It shows what goes back into stock, what the customer no longer owes,
    and any money to give back. The bill keeps its number, marked cancelled.
- **The reason is one tap** ("Wrong part", "Damaged or faulty", "Wrong customer"…). "Other" lets you
  type your own.
- If a bill can't be cancelled, the window says why **before** you type anything. For example:
  "Money was received on this bill afterwards (RCPT-1004). Reverse that payment first."
- There is no second "are you sure?" box any more.
- Delete is still possible, as a small link ("deleted completely") for a bill made only as a test.
  A draft's menu says **Discard draft**.
- If only a price, quantity or customer is wrong, the window offers **Edit the bill** instead.

**Making a bill**
- The form is titled **Make a bill**.
- "Payment Received" was a drop-down. It is now three buttons under the question **Has the customer
  paid?**: Paid in full, Part paid, Not paid yet.
- Discount on the whole bill, GST rate, place of supply and dispatch details are folded under
  **More options**. Most counter sales never touch them. A bill that already uses one opens with
  them showing.
- The totals box is shorter. It leaves out lines that only said ₹0.
- The total and the Create Invoice button stay at the bottom of the window while you scroll.

**The bills list**
- Two columns are gone (Units and Discount), so the list fits the screen. Both are still shown when
  you open the bill.
- A parked draft used to show "Paid". It now shows **Draft**.
- **New quotation** moved from the top of Sales to the Quotations tab (**Create Quotation**).

**Home**
- Nine buttons in three rows: selling (Make a bill, Money received, Return or cancel a bill), buying
  (Buy stock, Pay a supplier, Add an expense), and stock (Find a part, Change prices, Upload a stock
  list).

**Fixed on the way**
- Uploading the parts worksheet as new parts could fail with a database error, because the file's
  "Old label" column was sent along as if it were part of the part. It is no longer sent.

**How this was checked.** There is no test login for the live ERP, so every new screen was clicked
through in a real browser against a stand-in copy with made-up parts and bills: typing prices,
saving, a save that fails halfway, downloading and uploading the list, returning goods, cancelling,
discarding a draft, and a phone-sized screen. 66 new automated tests cover the sums and the rules,
including the return amount, which is worked out the same way the database does it. Your real data
was not touched, and no change to the database was needed.

## 2026-10-27 — Cheques made simple: give several cheques for one big payment

You said adding a cheque was hard. You also pay big supplier bills with several cheques, and the ERP
allowed only one cheque per payment. Both are fixed.

**Giving cheques**
- The Cheques page has two new buttons: **Give cheques** and **Cheque received**. You no longer have
  to find the "Paid by cheque" tick inside another screen.
- **Give cheques** opens one simple window: pick the supplier (each one shows what you owe), the
  amount, and then your cheques. Each cheque has its number, the date written on it and its amount.
- **Several cheques for one payment:** press **Add another cheque**, or let the ERP split the amount
  for you. Press 2, 3, 4 or 6 and it makes that many equal cheques, dated a month apart (or a week,
  15 days, or all the same date). The last cheque takes any rupees left over.
- Cheque numbers fill in from your cheque book when it is on the Cheques page (More → Cheque books),
  using the next unused leaves. Without a book, type the first number and the rest count on from it.
- Under the cheques the window says whether they add up to the amount. If they don't, it says by how
  much, and it won't save until they do.
- All the cheques are saved together, or none at all, so a half-saved payment can't happen. Pressing
  Save twice doesn't pay twice.
- Each cheque is its own line in the Cheques list, with its own date. Mark each one Cleared when it
  is paid. **If one cheque bounces, only that cheque's amount is owed again.** The others stay paid.
- If you have no bank in the ERP yet, type your bank's name once in the window and it is added.

**Paying a supplier the usual way** uses the same window. Pay on a supplier's row, and "Pay a
supplier" on Home or in the Day Book, all open it. It asks "How did you pay?" with two big choices,
**Cash, UPI or bank transfer** or **Cheque**. From Home it now asks which supplier straight away,
instead of sending you to find the supplier's row.

**Cheque received** opens the Money received form, where you tick "Received by cheque", and brings
you back to the Cheques page afterwards.

## 2026-10-26 — A part can have several part numbers, and the same part can be kept in several brands

You said two things made adding parts hard. Some parts have more than one part number, but the ERP
took only one. And you sell the same part in different brands, but the ERP refused a second part
with the same number. Both are fixed.

**Several part numbers for one part**
- When you add or edit a part, there is a new box, **Other part numbers**. Type the numbers with a
  comma between them (for example `32/925694, FS19505`). The form shows the list it will save. A
  number typed twice, or the part's own number again, is left out.
- A part is found by **any** of its numbers. That works in the Stock search, when you make a bill or
  buy stock (typing or scanning), on What to Order, and in the Merge window. The list says which
  number it found the part by.
- In the Stock list, a part's other numbers show small under its part number. Its window shows them
  at the top as "Also known as".
- When you **scan a supplier's bill**, a part is recognised by any of its numbers. If the bill prints
  a number the part doesn't have yet, it is added to the part's other numbers. Your own part number
  is never replaced.
- When two entries of one part are **merged**, the kept part also keeps the other entry's numbers,
  unless that number was only a made-up SP- code.
- The Google Drive **Parts list** sheet has a new column, Other numbers.
- **Your website** shows a part's other numbers under "Also known as", and customers can search it
  by any of them. They are read straight from Stock, so they are always the same as in the ERP.

**The same part in several brands**
- As you chose, each brand is **its own item, with its own stock, cost, price and photo**. Two items
  can now share a part number when their brands are different. The same number twice in the **same**
  brand is still refused, so nothing gets entered twice by mistake.
- To add one, open the part's **⋯** menu (or its window) and choose **Add another brand**. The form
  copies the name, part numbers, category, fitment, HSN, rack and reorder level. You only type the
  brand, the price and how many you have.
- A part's window has a new section, **This part in other brands**: a small table of each brand with
  its stock and price, and a button to open each one.
- **Making a bill:** when you type or scan a number kept in two brands, the ERP doesn't pick one.
  It shows both brands, each with its price and stock, and you choose. On the bill line the brand is
  written next to the part, so you can see which one you are selling.
- **Scanning a supplier's bill:** the brand on the bill picks the right item. If the bill has no
  brand, you get one button per brand, plus "A new brand". A new brand you don't stock yet becomes a
  new item of its own, with the same number.
- **Merging** two different brands now shows a warning first. Merge is for one part entered twice;
  two brands of a part should stay apart.

Nothing in your existing parts changed. Your 258 parts all keep their numbers and brands exactly as
they were.

## 2026-10-26 — A simpler ERP: big buttons on Home, a short menu, plain words

You said the ERP had become cluttered and asked for it to be easy enough for a school child. Nothing
was removed that you use: every screen is still there, every figure is still worked out the same
way, and no record was changed. Things were moved and renamed so the common jobs are obvious.

**Home (the first screen)**
- Opens with six big buttons: **Make a bill, Money received, Buy stock, Pay a supplier, Add an
  expense, Find a part.** The first five open their form straight away and bring you back to Home
  once you save. Find a part opens Stock with the cursor already in the search box.
- Below the buttons are four figures: **Sold today, To collect, To pay, To reorder.** Click one to
  open the screen behind it. To collect and To pay count only money actually owed; an advance paid
  is shown on its own line, not as "₹-4,000".
- Then **Needs attention** (bills unpaid for over 30 days, parts out of stock, parts running low),
  then your activity calendar, kept big as you asked.
- The eight number boxes, the long low-stock list and the recent-activity table are gone. The
  low-stock list is still on Stock and What to Order, and the day's activity is in the Day Book.

**The side menu**
- One short list, no headings and nothing to open: Home, Day Book, Sales, Purchases, Expenses,
  Stock, Customers, Suppliers, Reports.
- The screens used now and then are together under **More**: Job Cards, Bills & Invoices, Cheques,
  What to Order, Log Book, Website Catalog. More opens by itself when you are on one of them.
- Rows are a little bigger and easier to click.
- **Inventory is now called Stock**, and **Stock Planning is now What to Order**. Messages that
  mentioned "Inventory" now say "Stock". The web addresses are unchanged, so old bookmarks work.

**Every screen**
- The three to five big number boxes at the top of Stock, Sales, Purchases, Expenses, Customers,
  Suppliers, the Day Book and Supplier Bills are now **one short line under the title**, with the
  same numbers. Point at a number to see how it is worked out. The warning strips that repeated
  those numbers are gone.
- Small grey labels above titles ("ACCOUNTS RECEIVABLE", "PROCUREMENT", "STOCK CONTROL" and so on)
  are gone, and titles are plain: "Sales Management" is now Sales, "Expense Management" is
  Expenses, "Supplier & Vendor Directory" is Suppliers, "System Settings & Administration" is
  Settings.
- The same words are used everywhere a job starts: Make a bill, Money received, Buy stock, Pay a
  supplier, Add an expense. The Day Book's buttons use them too. On Purchases, "Import from File"
  is now **Scan a bill**. On Sales, the "Credit Notes" tab is now **Returns**. On Suppliers, "Pay
  Vendor" is now **Pay**.
- On Customers, the "Collections to review" box is now called **Who owes you money**, and it only
  appears when somebody does.

**Rows with fewer icons**
- A bill on Sales used to end in up to seven small icons. It now shows **View** and **Print**, plus a
  **⋯** button that lists the rest in words: Edit, Return goods, Open the saved PDF, Cancel this bill,
  Delete. If one of them can't be used, it is greyed out and says why (for example "Goods were
  returned against it").
- A part on Stock shows **Edit** and **Photo**. Merge with a duplicate and Delete are under **⋯**.
- Stock's title row has one button, **Add a part**. Part photos, Import from a file and Download
  parts worksheet are under **More**.

**Analytics is now a tab on Reports**
- As you chose, Analytics is no longer a screen of its own. Reports has a new **AI Advice** tab with
  the AI business insights, the five parts holding the most money, and stock value by category.
- The AI reorder box was dropped: What to Order already does that job, from your real sales.
- Reports tabs have plainer names: Sales, Stock Value, GST, **Unpaid Bills** (was "Aging"), AI
  Advice. Inside Unpaid Bills, "Receivables Aging" is now "Customers who owe you" and "Payables Aging"
  is "Suppliers you owe".
- The old Analytics address opens Reports on AI Advice.

## 2026-10-26 — Fixes from the full operation audit

An audit of every part of the ERP found 22 real bugs. None had damaged the real company's data yet:
its stock, balances and bills all checked out. All 22 are now fixed.

**Money and numbers**
- **Profit was shown too high.** Profit & Loss counted the GST on bills as profit. It now shows sales
  with GST, less the GST collected, giving net sales, and works profit out from net sales. The same
  goes for the CSV.
- **A payment or a return could be recorded against a draft bill,** such as a job card's bill while
  the machine is still in. That left the customer's balance wrong. Both are now refused, and drafts
  no longer appear in Receive Payment. The Return button is hidden on drafts.
- **Drafts were counted as sales and as money owed** on the Dashboard, Customers (including WhatsApp
  reminders), Reports aging and the AI summary. A draft now counts for nothing until it's confirmed.
- **Parts imported from a file with stock** now get that stock as an opening batch, so cost of goods
  and stock value are right.
- **Editing a bill can no longer undo a payment.** If a receipt was recorded against the bill on
  another computer, or the edit would cut the bill below what was paid, the save is refused with a
  message saying which receipt to check. What the customer owes is now worked out by the database
  from the saved bill.

**Other fixes**
- **The GST summary** in Reports now splits output tax by each bill's place of supply: IGST for other
  states, and CGST + SGST, or UTGST for Chandigarh. The GST CSV does too.
- **Start fresh** now also clears job cards and the cheque register, all in one step. Supplier bill
  files are kept.
- **A job card whose bill was cancelled** can be billed again.
- **Mark Received** can't put the same goods into stock twice.
- **Changing the stock count in Edit Part** sets the count you typed, even if a sale was made
  elsewhere while the form was open.
- **Changing a part's cost price** no longer rewrites the cost of goods that came from a purchase.
- **The receivables aging CSV** includes every debt, not just the chosen period's.
- **Payment Terms says "Settled"** on a bill closed for less than its total.
- **The nightly backup** no longer skips a night after a manual backup.
- **"This month" on Bills & Invoices,** a cancelled cheque's date and the AI summary now use India
  time.
- **A job card's parts total** says "GST included" when the bill's prices include GST.
- **Two computers saving a bill at the same moment** no longer clash on its number.

**Security** (ahead of adding staff logins)
- **A website photo** can only be put on your own company's listing.
- **The general save route** can no longer set stock or what a customer or supplier owes. The unused
  route that adjusted them directly was removed.
- **Bills now check** that their customer and parts belong to the company.
- **20 old `erp_` tables** from an earlier version of the app were open to any signed-in session. They
  are now locked. Their data is untouched, and nothing uses them.

## 2026-10-24 — Change a part's photo from where you'd look for it

Changing a part's photo was possible, but only from inside the part's detail window or the photos
screen. Now:

- **Edit** on a part has a **Photo** section at the top: **Take new photo**, **From gallery**, or
  **Remove**. It saves straight away, and the old photo file is deleted.
- Every part's row in **Inventory** has a **camera** button beside Edit, to add or change its photo.
- The **Part Photos** screen (formerly Add Photos) says how to change a photo: choose **All parts** and
  find the part.

## 2026-10-23 — One-off lines (like labour) can be saved

"Bill it as a one-off line", for something not in Inventory such as repair labour, added the line
but then refused to save the bill with "doesn't match a part in Inventory". A one-off line is now
marked as one when it's added, or when a bill that has one is opened again, so bills, drafts and
quotations with labour or other one-off lines save. They move no stock.

## 2026-10-23 — Job Cards for repair jobs

For a machine in for repair over a few days, where the customer takes parts meanwhile and pays for
everything at the end.

- **Transactions → Job Cards → New job card:** the customer, the machine (e.g. JCB 3DX), its number,
  the complaint and the date it came in.
- **Add parts** each time the customer takes something. The bill form opens with that job's own
  bill, kept as a **draft**: the parts come off your free stock, but nothing is billed yet. Every
  day's parts go on the same bill.
- **Repair done** marks the machine as ready.
- **Bill & take payment** opens the same bill. Add the labour if you charge it, set Payment
  Received, and confirm. That makes one tax invoice for the whole job, and the job moves to **Billed**.
- The invoice shows the job in **Other Reference**, e.g. "Job JOB-1001, JCB 3DX PB65 AB 1234".
- **In the shop** lists the machines still in, the longest-waiting first, with how many days
  each has been in, its parts and their value so far.

**Also fixed:** a bill, purchase, expense or payment recorded between midnight and 5:30 am was
dated the day before, because the date was taken in UK time. It now uses India time on every
screen, and the Dashboard's "today" does too.

## 2026-10-23 — Payment Terms shows what was paid

"Payment Terms" on every invoice said **Credit**, even on a bill paid in full, because the bill form
saved every sale as Credit. It now follows what was received on the bill:

- **Paid** when it is paid in full (or how, such as Cash or UPI, on older bills that recorded it);
- **Part paid** when some was received;
- **Credit** when nothing was received yet.

When a credit bill is paid later, its printed copy says Paid from then on.

## 2026-10-23 — A bigger tax box on invoices

The box beside the amount in words (discount, taxable value, CGST/SGST or IGST) now has larger
text and more room around each line, on the printed invoice and in its PDF. Saved PDFs are
redrawn this way the next time they're opened.

## 2026-10-22 — "GST included" bills now add up on paper

A bill whose prices include GST printed the goods total with the tax already inside it (₹12,000.00),
then the taxable value and the tax under it (₹10,169.49 and ₹1,830.51), then a grand total of
₹12,000.00 again. The figures were right, but it read as if the tax was added on top.

Such bills now print as Tally does: each price and amount **before GST**, so the page adds up
downwards. Goods ₹10,169.49, plus IGST @ 18% ₹1,830.51, makes the Grand Total ₹12,000.00. The
total, the tax and what the customer owes are unchanged. Saved PDFs are redrawn this way the next
time they're opened.

## 2026-10-22 — Less tax detail on invoices

The invoice no longer prints the HSN-wise tax table (HSN/SAC, Taxable Value, Rate, Amount, Total
Tax Amount) or the "Tax Amount (in words)" line under the grand total. They repeated what the tax
lines already show.

- The **tax** still shows beside the amount in words: CGST + SGST/UTGST, or IGST, with the rate.
- **Each item still has its HSN code** in the goods list, which is what GST requires on a bill.
- Where the goods total doesn't already show what the tax is charged on, a **Taxable value** line
  is added above the tax. That's after a discount or return, or when prices include GST.
- **Saved PDFs** are redrawn this way the next time they're opened.

## 2026-10-22 — Stock Planning is now a simple requirement sheet

Stock Planning was hard to use: three day settings, and no way to add a part or change how many to
order. It's now one list, the **Requirement sheet**.

- **It starts filled in** with what is out of stock or running low, and how many of each to order.
- **Add any part** by typing its name or number. Change a quantity with − and +, or type it. Remove
  a line with ×. Fill in or change who it comes from.
- **One setting:** how long the suggested amounts should last (2 weeks, 1 month or 2 months).
- **Use it:** **Print** it as a plain sheet (part no., description, qty, remarks), send it on
  **WhatsApp**, **Copy** it into a message, or **Make purchase** to open a purchase from that
  supplier with everything filled in.
- **Show** picks one supplier's parts when the sheet has several.
- **It's remembered** on this computer until you clear it. **Add what is running low** brings in
  anything new that has run low since.

The **Not selling** tab (formerly Dead stock) still shows parts that haven't sold, now picked by
2, 3 or 6 months.

## 2026-10-22 — Dispatch details on invoices

The boxes beside the invoice number used to print empty: Disp Through, Terms of Delivery,
Destination, Other Reference and E-Way Bill No. You can now fill them in.

- **Where:** on the bill form, open **Dispatch details** (optional, folded away until you need it).
  Fill in any of the five; anything left blank stays blank on the invoice.
- **Changing them later:** edit the bill on the Sales page. On a bill that already has some, the
  section opens by itself.
- **Printing:** they appear on the printed invoice and in its PDF. A long "Terms of delivery" wraps
  onto more lines.

## 2026-10-22 — IGST for a company without a GSTIN

A bill to another state showed **CGST + SGST** instead of **IGST** when the company had no GSTIN
in Settings. The app reads the shop's own state from its GSTIN, so with no GSTIN it couldn't tell
the sale was going out of state.

- **Settings → Companies → Edit** now has a **State** box (where "Currency" used to be). With a
  GSTIN it fills in by itself; without one, you choose it.
- **The bill form** now says "Add your GSTIN or state in Settings" when it can't decide.

The test company (bkgkj) now has its state set to Chandigarh, so its bill INV-1019 to Himachal
Pradesh shows IGST @ 18%. Jai Durga Enterprises has a GSTIN, so its bills were always right.

## 2026-10-22 — Invoices fill a full A4 page

A bill now fills the whole A4 sheet, like a Tally invoice, instead of stopping halfway down. The goods
columns run down the page, and the totals, tax summary and signature sit at the bottom.

- **Print** is set to A4 automatically. On screen the invoice is shown in the shape of an A4 page,
  so what you see is what prints.
- **The saved PDF** is a full A4 page too. Older bills' PDFs are redrawn this way the next time
  they're opened.
- **A long bill** still continues onto more pages, as before.
- **On a phone**, the invoice keeps its A4 shape and scrolls sideways instead of squashing its
  columns.

## 2026-10-21 — Fuller letterhead on invoices

The top of every tax invoice can now also carry your **website**, your **MSME (Udyam) number**
and your **IE Code**, modelled on the letterhead of the reference bill. Fill them in under
**Settings → Companies → Edit**. Anything left blank stays off the invoice, and PAN stays off as
you chose. The letterhead now reads, top to bottom:

- the company name and address;
- Phone, E-mail and Website;
- GSTIN and state;
- MSME (Udyam) No. and IE Code.

The Phone and Email boxes in Settings were labelled "Quote Request". They're now just **Phone** and
**Email**, because they print on invoices too.

## 2026-10-21 — Cancel an invoice, and a Bills & Invoices page

**Cancel an invoice.** Each issued bill on the Sales page now has a **Cancel** button (⊘). Under
GST a bill is cancelled rather than deleted:

- **It keeps its number** and stays on record, marked **Cancelled**. It has its own **Cancelled**
  tab on the Sales page, with its amount struck through.
- **Its items go back into stock**, and the customer no longer owes it.
- **You give a reason**, which is kept with it and shown in the Log Book.
- **Printing it, or opening its PDF**, shows the bill exactly as issued, stamped **CANCELLED** with
  the date and reason.
- **It's refused** while a payment, a short settlement or a return is recorded against the bill;
  undo those first. A parked draft is deleted, not cancelled.

**Bills & Invoices** (new, under Transactions): every bill in one place, by This month, Last month
or All, with a search box:

- **Invoices issued:** each invoice's number, date, customer, amount and status, with **View**
  (to print) and **PDF**.
- **Supplier bills:** every purchase with its supplier bill uploaded, with **Open**, and **Drive**
  when it's in Google Drive. Tick **Show purchases with no bill** to see which still need one.

**Fixed on the way:**

- The **Reports** page counted parked **drafts** as sales; it no longer does. Cancelled bills
  aren't counted either, there or on the Day Book and customer pages.
- **Older bills** that didn't store their GST rate printed "CGST @ 0%". They now show the real rate,
  worked out from the tax.

## 2026-10-21 — UTGST for Chandigarh, and IGST by place of supply

**UTGST.** Your shop is in Chandigarh, a Union Territory, so a sale inside Chandigarh is now
charged **CGST + UTGST**, not CGST + SGST. The tax summary column says **UT Tax**. The same applies
in Ladakh, Lakshadweep, Andaman and Nicobar, and Dadra and Nagar Haveli and Daman and Diu. Delhi,
Puducherry and Jammu and Kashmir keep SGST, as the GST law says.

**Place of supply on every bill.** Under the GST rate there is now a **Place of supply** box:

- It fills itself in: the customer's state from their GSTIN, or Chandigarh for a counter sale.
- Change it when the goods go elsewhere, e.g. **Punjab** for a buyer from Punjab with no GSTIN.
- A different state charges **IGST**; the same state charges **CGST + UTGST**. The bill says which
  as you type.
- It's saved with the bill and printed on the invoice as Place of Supply. The total doesn't
  change, only how the tax is split.

## 2026-10-21 — The invoice, in the layout you showed

Based on the Ganpati Auto Traders bill you sent, every invoice, printed and as its PDF, now has:

- **"Tax Invoice (Invoice Under Rule 46 of the GST Tax Rules, 2017)"** at the top, then your name
  large across the page, with address, phone, email, and GSTIN with your state.
- **Bill To | Ship To | invoice details** side by side. The details are Invoice No., Date
  (21-Oct-2026), Payment Terms, Disp Through, Terms of Delivery, Destination, Other Reference and
  E-Way Bill No.
- **Goods:** Sr. No., Description of Goods (part number underneath), HSN, Qty, Price, Unit (Pcs) and
  Amount, with a Disc. % column only when a line has a discount. Then the **Total**.
- **Amount in words** beside the returns, discount and GST lines, then a shaded **GRAND TOTAL**.
- **HSN/SAC tax summary**, the tax amount in words, **Terms & Declaration**, and **For, JAI DURGA
  ENTERPRISES / Authorised Signatory**.

As you asked, **PAN, IRN, Ack No., Narration and bank details are not printed**. The bank fields
have gone from Settings too. Amount received and balance due still show under the invoice.

## 2026-10-21 — Invoices now print in Tally style

Every sales invoice, printed and as its saved PDF, now looks like a Tally GST **Tax Invoice**:

- **The top:** your company with address, GSTIN, state and state code, phone and email.
  Beside it, the invoice details grid: Invoice No., Dated (21-Oct-26), Mode/Terms of Payment, and
  Tally's other boxes.
- **Buyer (Bill to):** the customer, with GSTIN, state and code when they have one.
- **The goods table:** Sl No., Description of Goods (with the part number under it), HSN/SAC,
  Quantity, Rate, per (Nos), Disc. % and Amount.
- **Under the goods:** returns, the bill discount, then **CGST and SGST**, or **IGST** when the
  buyer's GSTIN is from another state. A counter sale counts as your own state.
- **The total, in words:** "INR Twelve Thousand Thirty Six Only", in lakhs and crores.
- **HSN-wise tax summary:** taxable value, Central Tax and State Tax (or Integrated Tax), and the
  tax amount in words.
- **The bottom:** your PAN, the declaration, your bank details, "for Jai Durga Enterprises /
  Authorised Signatory", and a space for the customer's seal and signature.

Your state and PAN come from your GSTIN. Each line's HSN code comes from the part, so fill in HSN
codes on your parts to have them printed. In **Settings → Companies → Edit** you can now add
your **bank name, account number, IFSC and branch**, and change the declaration if you like.

Under the invoice, the amount received and balance due still show, as before. Saved PDFs are
redrawn in the new style the next time they're opened.

## 2026-10-21 — Backups kept in Google Drive, a parts catalogue in Drive, and an easy way to add part photos

**Every night, a backup into your Google Drive, kept for good.** All of Jai Durga Enterprises'
records are saved compressed in your Drive, under **Backups / year / month**, one file a night.
They're small (about 70 KB each today, roughly 25 MB a year), so years of them use almost none of your 5 TB. The ERP's own
backup is still kept for 7 days as before; this one never expires.

**A parts catalogue in your Drive.** Your Drive now has a **Parts catalogue** folder with:

- **Parts list**, a Google Sheet with every part: part number, OEM number, name, brand,
  category, what it fits, sale price, MRP, cost price, stock, minimum stock, location, HSN, and a
  link to its photo. It's rewritten every night when anything has changed. Edit parts in the ERP,
  not in the sheet.
- **Photos**, every part's photo named by part number and name (e.g. "911-12400 - bkt main
  pin.jpg"). A new photo goes in the moment you add it. A changed photo replaces the old one, and a
  removed photo goes to the Drive's Bin.

The 30 parts that already had pictures, and the sheet, are already there.

**Add Photos** (new button on the Inventory page). It goes through your parts one by one, parts in
stock first, showing each part's details:

- Tap **Take photo** to open the phone camera, or **From gallery**.
- Check the picture, then tap **Save & next**. **Skip** and **Back** move without saving.
- A bar at the top shows how many parts have a photo. **Without a photo** shows just those still
  missing; **All parts** lets you change any photo.

## 2026-10-19 — "When can I date a cheque?" fixed and made plain

You said its dates were too late, its sales figure looked wrong, and it was confusing. It now
works from three figures you can see and change:

- **Money in your bank today.** It now asks for this. Before, it quietly assumed ₹0, which is why it
  suggested dates weeks away.
- **Money coming in per day,** filled in from your sales over the last 30 days and shown in rupees
  (e.g. "Your sales brought in ₹89,778 in the last 8 days"). Change it to your real figure. It no
  longer guesses by weekday, which one big sale could throw off.
- **The cheques already given and received,** as before.

The answer is one line: "✅ You can date it today", or "Date it Wed, 21 Oct or later". Under it is
the sum: "₹25,000 in the bank + ₹22,444 from sales = ₹47,444, enough for ₹40,000". The calendar
squares no longer show "~ sales".

## 2026-10-19 — The Cheques page, made simple

You said the Cheques page felt complicated, so it's been rearranged. Nothing was taken away.

- **Two figures at the top:** **You have to pay** and **You will receive**, each with how many
  cheques and when the next one is due. Click either to see just those cheques.
- **One list, soonest first:** every cheque still to clear, given and received together. Each row
  shows the date and how many days are left, who it's to or from, the number and the amount (red
  to pay, green to receive).
- **One button per cheque:** **Cleared** (or **Returned** for a security cheque). Bounced, Stop
  payment and Edit are in the **⋯** next to it.
- **Upcoming · Calendar · Past:** Past holds cleared, bounced and cancelled cheques.
- **The planner asks for less:** just the amount and, optionally, the supplier. The bank figure and
  earliest date are one click away, and the explanation sits under "How is this worked out?".
- **Things you rarely use** (cheque books, cancelling a spoiled leaf, security cheques) are in the
  **More** menu at the top right.

## 2026-10-19 — Cheque calendar, and "when should I date this cheque?"

A new **Calendar** tab on the Cheques page.

**Every cheque on its date.** Each day shows what you've given (red, −) and received (green, +)
on the date written on the cheque. Upcoming days also show "~ sales": the money a usual day of
that weekday brings in. Click a day to see its cheques. Arrows move between months.

**When should I date a cheque?** Type the amount, and optionally who it's for, what's in the bank
today, and the earliest date you'd like:

- **From your sales:** it suggests the earliest date the cheque will be covered, from that day on,
  by money coming in. That money is what your sales actually brought in, by weekday, over the last
  12 weeks, plus cheques you've received that are due. It allows for every cheque you've already
  given. The suggested day is marked on the calendar. If it's never covered in the next 90 days,
  it says how much more is needed.
- **From your earlier cheques:** for a supplier, it shows how many days ahead you usually date their
  cheques and how often you pay them. It says when the next payment is due, and whether your usual
  date would be covered.
- **Based only on real figures:** it says how many days of history it uses. With "in the bank
  today" left blank, it starts from nothing, which errs on the safe side.

## 2026-10-19 — Cash & Bank removed; cheques stay

At your request, **Cash & Bank is gone.** The page is gone, and so are the drawer and bank
balances, statements, drawer count and transfers. The "paid by / which account" choice on every
payment screen is gone too.

**Cheques work as before, more simply:**

- **On every payment screen** (billing, Receive payment, Pay supplier, purchases, returns) there is
  now one tick box: **Paid by cheque** (or **Received by cheque**). Tick it to enter the cheque's
  number and date, and it goes into the cheque register by itself. Leave it unticked and nothing
  else is recorded.
- **Cheques you give** are drawn on your bank. Name the bank when you add a cheque book on the
  Cheques page; no separate setup is needed. With one bank it's picked for you, and the next leaf
  number is filled in.
- **Cheques you receive** have a box for the customer's bank (optional).
- **Expenses** have their Payment Mode list back (UPI, Cash, Bank Transfer, Cheque). Choosing
  Cheque asks for the cheque's details.
- **Bounced or stopped** cheques still undo the payment they made.
- **The "short this week" warning is gone.** It needed the bank balances Cash & Bank kept.

Nothing of yours was lost: Jai Durga Enterprises had no Cash & Bank entries yet.

## 2026-10-19 — Bills with goods returned now add up

When a customer returns goods, the ERP lowers the bill's discount, GST and total, but keeps the
lines as they were sold. So the printed bill and its saved PDF showed lines that did not add up to
the total.

Now, under the lines, such a bill shows **Less goods returned** with the credit note numbers
(e.g. SRN-1003) and the amount, then **Subtotal after returns**. The discount, GST and total
follow from that, so every figure adds up. Bills without returns print exactly as before.

Saved PDFs of bills with returns are redrawn the next time they're opened.

## 2026-10-18 — Cheques: every cheque given and received, cheque books, and bounces done properly

A new **Cheques** page (in the menu, under Money & reports, next to Cash & Bank).

**Every cheque is in one register.** When you choose **Cheque** on Pay supplier, on a purchase, on
an expense, on Receive payment or at billing, the cheque is entered here by itself. The **Given**
and **Received** tabs show for each cheque:

- the number and bank;
- the date written on it, with how many days until it's due (or how many days overdue);
- who it went to or came from, what it paid, the amount and its status.

**What needs your attention:**

- **Not yet cleared, Due this week, Post-dated and Bounced** totals at the top.
- **A red warning when a bank account won't cover the cheques due this week.** It names the
  account and how much you're short, so you can put money in before a cheque is presented.
- Filter by status, and search by number, name or payment.

**Bounced or stopped cheques now undo the payment.**

- **Before:** a bounced cheque to a supplier still counted as paid, so the ERP showed you owing
  less than you did.
- **Now:** marking a cheque **Bounced** (or **Stop** for one you gave) undoes the payment it
  made, so the supplier is owed again, or the customer's bills are owed again.
- **What stays:** the cheque stays in the register marked "Payment undone".
- **Cash & Bank:** its Bounced button does the same.

**Cheque books.** Add each book with its first and last leaf number. Then:

- **Next number filled in:** paying by cheque from that bank fills in the next unused number for
  you.
- **The book's page** shows every leaf: used, cancelled or still free.
- **Cancel a spoiled leaf** (written wrongly or torn) so the numbers move on and the book shows
  why.

**Security cheques.** You can record a cheque you've given or taken as a guarantee. It doesn't
change any balance; mark it **Returned** when you get it back.

**Clean-up:**

- Deleting a payment, expense or bill marks any of its cheques still waiting to clear as
  cancelled, with the reason.
- Start fresh clears the register; your cheque books stay.
- Every change is in the Log Book under "Cash, bank & cheques".

## 2026-10-18 — Stock Planning: what to reorder, and what isn't selling

A new **Stock Planning** page (in the menu, under Money & reports) has two lists.

**Reorder.** Parts that need ordering, worked out from how fast each one **actually sells**:

- **What each row shows:** pieces billed over the last 90 days, how many days the stock on the
  shelf lasts at that pace, and how many to order.
- **When a part appears:** when its stock won't last the supplier's lead time, or it falls to its
  own "reorder at" level.
- **How much to order:** enough for the lead time plus the days you want covered (7 and 30 days
  to start; change them at the top of the page and they're remembered).
- **Most urgent first:** out of stock, then fewest days left.
- **Grouped by supplier:** parts are grouped by who you last bought each from, with the last
  price paid. **Draft purchase** opens the Purchases form already filled in with that supplier
  and every part and quantity. Check it, adjust it, and save.

**Dead stock.** Parts in stock that haven't sold in 90 days (or never sold since they came in):

- **What each row shows:** the stock, what it cost you, when it last sold, and how long it's
  been idle.
- **At the top:** the total money tied up.
- **To act on it:** offer them at a discount, return them, or stop reordering them.

Drafts aren't counted as sales. Stock with no record of when it came in and no sale is left off
the dead-stock list rather than guessed at.

## 2026-10-18 — Credit limits, and payment reminders on WhatsApp in one tap

**Set how much each customer may owe.** On the Customers page, the gauge button on a customer
sets their **credit limit**. You can also set it when adding a new customer. Leave it blank for
no limit; nothing changes for anyone until you set one.

- **While billing:** once the bill would bring them to 80% of their limit you see a yellow note,
  and a red warning when it takes them **over**. Saving a bill that goes over asks you first, so
  it only happens on purpose. Bills that lower what they owe never ask.
- **In the customer list:** a customer over their limit shows **Over limit**, and every customer
  with a limit shows how much of it is used.

**Payment reminders on WhatsApp.** In **Collections to review** on the Customers page, each
customer with a mobile number has a **WhatsApp** button. It opens WhatsApp with a polite reminder
already written: the total due and every open bill with its date and amount, oldest first.
Nothing is sent until you press send in WhatsApp. The AI-drafted reminder also has an **Open in
WhatsApp** button now.

## 2026-10-18 — Cash & Bank: know where every rupee is

A new **Cash & Bank** page (in the menu, under Money & reports) shows how much is in the cash
drawer and in each bank account **right now**, and every rupee in and out.

**Every screen that takes or pays money now asks how.** Choose Cash, UPI, Card, Bank transfer or
Cheque, and which drawer or bank account it went through. It remembers your last choice, so most
of the time there's nothing to click. This covers:

- billing when the customer pays at the counter;
- receiving a payment later;
- refunds on a customer return;
- recording a purchase that's paid, and paying against a purchase later;
- paying a supplier;
- logging an expense.

**On the Cash & Bank page:**

- **A card for each account** with its balance. Click one to see its statement (Today, Last 7
  days, This month, All, or dates you pick) with money in, money out and a running balance.
- **Count the drawer** at the end of the day. Enter the cash you counted and it tells you if
  you're over or short; it then records a correction so the book matches the drawer.
- **Move money:** cash taken to the bank, or cash drawn from it.
- **Put money in / Take money out / Bank charges.**
- **Cheques waiting to clear**, with **Cleared** and **Bounced** buttons. A cheque only counts in
  a balance from the day it clears.
- **Not placed in an account:** payments and expenses recorded before this existed, or a UPI
  payment taken before you added your bank account. Pick where each went and it joins that
  account.
- **Add bank account:** give it a name, its balance, and the day you start counting from.

**To start:** open Cash & Bank, press the ⚙ on **Cash drawer**, and enter the cash in the drawer
today. Then add your bank account(s) with today's balance.

**What else changes:**

- **Deleting** a bill or undoing a return removes its money from the book too, so nothing is
  counted twice.
- **Start fresh** now clears the cash book along with the bills. Your accounts stay.
- **The Log Book** has a new "Cash & bank" kind for counts, transfers, cheques and the rest.
- **Only the owner** can see balances. Staff still choose the account when they take a payment.

## 2026-10-18 — See what every part really earns and what it has cost you

**Reports → Profit by Part** shows what each part earned in the period you pick:

- **What each row shows:** how many were sold, the sales, what those pieces cost you, the profit
  and the margin.
- **Grouping:** switch between **by part**, **by category**, **by brand**, **by customer** and
  **by supplier**. By supplier, a sale of stock bought from two suppliers counts toward each in
  proportion.
- **Sorting and finding:** sort by most profit, most sales, most sold, lowest margin or highest
  margin; search; and **Download (Excel)**.
- **Colours:** a margin under 10% is marked amber and a loss red.

The figures are real, not estimates:

- **Sales** are what customers were charged **before GST**, after line and bill discounts, less
  returns.
- **Cost** is what you actually paid for the pieces that were sold, from the purchase batches
  they came out of.
- **Returned goods:** goods returned in good condition go back on the shelf and stop counting. A
  damaged return keeps its cost, because you paid for a part you can no longer sell.
- **Lines with no recorded cost** (for example a line typed in by hand) are counted in sales but
  never treated as pure profit, and the report says how many there are.

**Each part's window** now shows **what it has earned** (last 90 days and all time, with profit
and margin, and who buys it most) and **what it has cost you**:

- every batch you bought, with the date, supplier, supplier bill number, quantity, how much is
  still in stock, and the price;
- the last price and how it compares with the time before, with a warning when the price has gone
  up 5% or more;
- the average you've paid, and what the stock on the shelf cost;
- when more than one supplier has sold it to you, each supplier's latest price side by side, with
  the cheapest marked.

**Fixed: the P&L's gross profit for a chosen period.** It was setting every sale ever made
against just that period's costs. It now uses only the period's own sales.

Since the fresh start, Jai Durga Enterprises has no purchases or bills yet, so these screens
will fill in as you record purchases (with what you paid) and make bills.

## 2026-10-12 — Supplier bills and invoices kept in your Google Drive, and a Log Book of everything

**Supplier bills are kept now.** Before this, a bill you uploaded on the Purchases page was read
by the AI and then thrown away: the ERP kept the purchase but not the bill. Now:

- **Bills are kept.** A bill you scan is kept, and once you record the purchase it is attached to
  that purchase.
- **Bill / Attach bill buttons.** On the Purchases list, a purchase with a bill has a **Bill**
  button, which opens it on any phone or computer signed in to the ERP. Any purchase without one
  has **Attach bill**: pick a photo or a PDF. Phone photos are made smaller first.
- **Unused scans are cleared.** A bill read by the AI but never recorded as a purchase is cleared
  after a week.

**Everything goes to your Google Drive.** In **Settings → Google Drive** you connect the ERP to
your Google account once. After that:

- **Where files go:** every supplier bill and every sales invoice PDF is saved to a folder called
  **JDE ERP - (company name)**, sorted by year and month:
  - "Supplier bills / 2026 / 10 October / PO-1023 - Sharma Traders - Bill 4471 - 2026-10-12.jpg"
  - "Sales invoices / 2026 / 10 October / INV-1018 - Walk-in Customer - 2026-10-12.pdf"
- **Opening them:** from the Google Drive app on your phone, or from the ERP as before.
- **What the ERP can see:** only the files it made itself, nothing else in your Drive. Your Google
  key is stored sealed and never shown.
- **Invoice changes:** when an invoice changes (a payment, an edit), its PDF in Drive is replaced,
  not copied. A deleted invoice's PDF goes to Drive's Bin, where you can bring it back for 30 days.
- **If something goes wrong:** with no internet, Google busy or Drive disconnected, files wait in the
  ERP and go across on their own that night. There is also a **Send waiting files now** button.
- **One-time setup:** Google only lets an account's owner allow an app into its Drive. Settings
  shows the steps (about five minutes, in the same Google project as your Gemini key).

**The Log Book** (in the menu, under Money & reports) lists everything done in the ERP, with:

- **What each entry shows:** the exact time (India time), who did it and which device it came from
  ("Chrome on Windows", "Chrome on Android phone").
- **Finding things:** filter by day or date range, by kind (sales, purchases, parts, expenses,
  bills and Drive, website, sign-ins, backups) and by person, or search for a bill number, part or
  name. **Download (Excel)** saves exactly what you filtered.
- **New things it records:** sign-ins and sign-outs, wrong passwords for your staff's accounts,
  staff invites, quotations, bills read by the AI, supplier bills attached and opened, invoice PDFs
  opened, files saved to Google Drive, backups taken and downloaded, website photos, and which
  company the website shows. Everything recorded before (sales, purchases, payments, stock, parts)
  is still there.
- **Nobody can change it:** it is written by the server as things happen, and no screen can edit
  or delete it.
- **Where it moved:** it replaces the old Audit Logs tab in Settings.

## 2026-10-12 — Every invoice saved as a small PDF you can open from any device

**Every sales invoice is now saved as a PDF automatically**, the moment you save the bill, in the
ERP's own private storage. Nothing to click and nothing to remember.

- **Open it from anywhere.** On the Sales page every invoice has a **PDF** button next to Print, and
  an open invoice has a **Saved PDF** button at the top. It works on any phone, tablet or computer
  signed in to the ERP. Nobody who is not signed in can open it.
- **Very little space.** A one-page invoice is about 2 KB, so the free storage holds hundreds of
  thousands of them. Each invoice has exactly one file, replaced when the bill changes, so copies
  never pile up.
- **Always up to date.** If a bill changes after it is saved (a payment comes in, it is edited or
  settled), its PDF is drawn again the next time you open it, and every night anyway. Delete a bill
  and its PDF is deleted too.
- Amounts in the PDF read **"Rs."** instead of "₹", because the built-in PDF fonts have no ₹ sign
  and adding a font would make every file many times bigger.

**Why a bill would not save, now said on screen.** After the fresh start every part's sale price is
empty, so a part comes onto a bill at ₹0 and the bill cannot be saved. Before, the Save button just
went grey. Now the bill names the part in red: *"Type a rate for … — it has no sale price yet, so
this bill is ₹0 and cannot be saved."* Type the rate on the line and Save works.

## 2026-10-02 — Start a company fresh, keeping the parts list and the suppliers

You stopped using the ERP for a while and wanted a clean start without typing the parts in again.
**Settings → Data Backups → Start fresh** does that for the company you are working in:

- **Cleared:** stock goes to 0 on every part, and cost price, sale price and MRP are cleared.
- **Deleted:** every sales bill, quotation, credit note, payment received, settlement write-off,
  purchase, purchase return, payment to a supplier and expense, and every customer.
- **Kept:** every part's name, part number, what it fits, brand, category and photo; your
  suppliers, with what you owe them set to zero; your website listings; the audit log, staff logins
  and company details.

The card shows exactly how many of each before you confirm. **You type the company's name to
confirm**, so it cannot happen by a mis-click. **A full backup is taken first**, and if the backup
fails nothing is changed. The clearing itself happens all at once or not at all, and is written to
the audit log.

**Bill numbers never repeat.** Every bill, purchase, receipt, credit note and other document number
now carries on from the highest one ever used. After a fresh start your next bill is INV-1017, not
INV-1010 again, so no number a customer already holds is ever given to someone else.

## 2026-09-25 — Click a part's photo to see it large, and set its fitment right there

**Click the photo in a part's window and it opens full size** over everything, with the part's
name underneath. Click anywhere, press Esc or use the × to close it.

**"Fits" now has its own button.** Press **Add fitment** (or **Change**), type the machines, and press
Save — no need to open the full Edit form, where the same thing is called "Fits which machines".
While you type, it offers the ways your shop already writes machines, so "JCB 3DX" stays spelled
one way and searches find it.

**Your website listing follows.** When you change a part's fitment, its Website Catalog listing takes
the new wording too — but only if the listing still said the same as the part, or nothing. If you
wrote something different for the website on the Website Catalog page, that is left exactly as it
is, and the window tells you so.

**Some parts' websites already knew their fitment.** Eight parts had a fitment on their website
listing but none on the part itself (kpc pin bush kit, loder kit and mrv say "JCB 3DX", for
example). Their window now shows what the website says, and Add fitment starts from it.

## 2026-09-24 — "Stock on the shelf" reads plainly

Opening a part showed a "Stock on the shelf" table with its headings run together
("LeftOfCost each") and rows like "0 4" that nobody could read.

- **Each row now says how many of that batch are on the shelf, like "2 of 2"**, where the batch
  came from ("Opening stock", or the purchase number), the date it came in, and what each one cost.
  A line above explains it: the oldest batch is always sold first, at the cost it came in at.
- **Batches that are used up are no longer listed as rows of 0.** One line underneath says how many
  there are. The "0 of 4" row on FIL-K04 was an opening count of 4 corrected to 2 a minute later, not
  four sales — the old table had no way to tell you that.
- **The Sold and Bought tables in the same window, and the three tables in Import from file, were
  just as cramped.** All of them now look like every other table in the app.
- **Dates in that window read "6 Aug 2026"** instead of "2026-08-06".
- **Across the whole app, headings over number columns now sit on the same side as the numbers.**
  They were left-aligned over right-aligned figures on every table.

## 2026-09-24 — Everything the audit found, fixed

Following the audit, with every decision about your own records made by you.

**Your records**
- **INV-1013's return was counted four times.** The two parts were removed from the invoice *and*
  three identical return notes were saved (SRN-1003, 1004 and 1005, ₹3,500 each). The three notes
  are gone, so the Day Book no longer shows ₹10,500 of returns that never happened. The invoice
  stays ₹13,000 and the stock was already right (67 plantary grari, 28 big pinion bearings).
- **STEARING COUPLING 3DX is 0, not −1**, as you counted. The one sold on INV-1014 is now recorded
  as coming from stock at its ₹250 cost.
- **petro green greas 18kg is back.** It was deleted in August while 43 were still on record, so
  that stock had silently dropped out of your books. It is back as PET-G52 with the 20 you counted,
  at ₹1,850 each.
- **Two unnamed leftovers cleared** — records of 1 and 7 units from parts deleted before September.
- **13 opening stock batches that were saved at ₹0 now carry their part's own cost price**, so your
  stock value and profit figures count them properly. The four parts with no cost price at all are
  left for you to fill in.
- **HSN codes filled in for 247 parts by part type** — bearings 8482, filters 8421, gears and
  shafts 8483, seals 4016, oils and greases 271019, hydraulic cylinder parts 8412, other machine
  parts 8431, and so on. Show them to your accountant. Four parts are left blank because their names
  don't say what they are: da wear, dollor, jcb shelf and om.

Every one of these left an entry in the audit trail, with a copy of anything removed.

**So it can't happen again**
- **Selling a part that isn't in stock now warns you first**, naming the part, how many are on the
  shelf and how many you're selling. Press OK and the sale goes through as before — the counter is
  never stuck. It also warns when parking a draft and when turning a quotation into an invoice.
- **A part that has been bought, sold or quoted, or still has stock, can't be deleted.** That is
  how petro green grease went missing. The ERP says why and points you to Merge for a part entered
  twice, which works exactly as before.
- **Deleting a company now removes everything that belonged to it**, instead of leaving its stock
  records, sales lines, returns and payments behind.
- **New passwords are checked against the public list of passwords leaked in data breaches.**
  Supabase only offers this on its paid plan, so the ERP does it itself, for free. Your password is
  never sent anywhere — only the first five characters of a scrambled version of it.
- Five missing database indexes added.

**Corrections to the audit report.** Leaked-password protection is not a free Supabase switch, as
the report first said: it is a paid feature, replaced by the check above. And returning more than
was sold was already blocked; the INV-1013 notes were saved before that rule existed.

## 2026-09-24 — Security patch found by an audit of the ERP

**The website software had two published break-in holes.** The ERP ran Next.js 16.3.0, which has two
critical, publicly listed faults that let a stranger with no login run their own commands on the
server — one of them in the picture-handling part that the Website Catalog photos use. Updated to
16.3.6, where both are closed, along with two smaller faults in the photo and ID libraries. Nothing
in the ERP works differently.

**Your ERP could be loaded inside another website.** The site sent almost no protective instructions
to the browser, so another site could load the ERP invisibly inside itself and collect clicks from
someone already signed in. The site now refuses to be embedded anywhere, stops the browser
second-guessing the type of an uploaded file, keeps page addresses (an invoice address names a
customer) from being handed to other sites, and turns off camera, microphone and location access it
never uses.

## 2026-09-23 — Merging a part no longer loses its photo

When you merge a part that was entered twice, the part you keep already takes any detail it is
missing from the other entry: brand, compatibility, prices and so on. It did not take the photo, so
a photo on the removed entry was lost.

**Now the photo comes across too.**

- **If the part you keep has no photo of its own, it takes the other entry's.** The merge window
  shows that photo before you confirm.
- **If both have a photo, the part you keep keeps its own.** The merge window says so, and shows
  the other photo that will be deleted. The file is deleted too, so it does not sit in storage
  unused.
- A Website Catalog picture is never deleted by a merge. It still moves with its catalogue entry,
  as before.

## 2026-09-23 — "Not added yet" shows every part, not just the first 50

The **Not added yet** tab on the Website Catalog stopped at 50 parts and said "Showing the first 50
of 235 — search to find a specific part". **It now lists all of them**, in one list that scrolls
inside the page the same way Inventory does, with the column headings staying in view as you
scroll. The Live and Not live tabs scroll the same way. Search still narrows any tab.

## 2026-09-23 — The Website Catalog shows one list at a time: live, not live, or not added

The Website Catalog screen showed every catalog entry, live and draft mixed together, and under that
every Inventory part not yet in the catalog, more than 230 rows. It was too cluttered to see what
was actually on the website.

**Now there are three tabs at the top, each with a count:**

- **Live on website:** exactly what customers can see right now. The screen opens here.
- **Not live:** entries you started but have not published, and anything taken down. Open one to
  finish it and publish it.
- **Not added yet:** Inventory parts that have no website listing. Add one to start a draft.

**One search box works on whichever tab is open**, and the counts on the tabs follow your search,
so you can see at a glance where a part is. Part numbers are found however they are written:
"331/34392" finds "331-34392", the same as in Inventory.

If nothing is live yet, the screen opens on the first tab that has something in it, so it never
opens on an empty list. Nothing about publishing itself has changed.
## 2026-09-23 — The menu button sits where the company name was

**The company name in the top bar is now a menu button**, as asked.

**Press it to hide the side menu**, which gives the whole width of the screen to the page you are
on — useful on Inventory. Press it again to bring the menu back. Your computer remembers which way
you left it. On a phone it slides the menu in and out, exactly as before.

**The company moved into your own menu**, behind your name at the top right. It shows which company
you are working in, and if you keep more than one, you switch between them there. Your name and
role are shown there too, which a phone had no room for anywhere else.

The Dashboard still prints the company name and address under its heading.

## 2026-09-23 — A photo beside every part

You wanted to see what a part looks like next to its name, so you can tell parts apart at a glance.

**Every part in Inventory now has a picture box before its name.**

- **Adding a photo is one click.** Click the camera box beside a part and choose a photo. On a
  phone you can take one there and then. It is shrunk before it is sent, so a big phone photo
  uploads quickly and the list stays fast.
- **Click a part's photo, or its name, to open the part.** The photo is shown large at the top,
  whole rather than cropped, with **Change photo** and **Remove photo**.
- **The same picture shows while billing.** On a sale or a purchase, the parts list beside the
  search box shows each part's picture, so the right one is easy to pick.
- **Your 12 parts that already have a published Website Catalog picture show it straight away.**
  Your own photo always takes its place once you add one, and the part window says which picture
  you are looking at. A catalog picture you have not published is never shown as the part, because
  it may have been made by AI and nobody has checked it.

Adding, changing and removing a photo are each written to the audit log. Nothing else about a part
changes when its photo does.

## 2026-09-23 — Click a part to see everything about it

Finding out what a part fits, what it cost, who bought it last and what else you could sell in its
place meant looking in four places. **Now click a part's name in Inventory** and it all opens in one
window:

- **What it fits**, right at the top, in big letters.
- **The numbers that matter:** how many are on the shelf, what that stock is worth batch by batch,
  what the next sale of it will cost you, what you sell it for, and the margin between them. Plus
  MRP, OEM number, HSN, where it is kept, and what it has sold and cost you in total.
- **Other parts you could use instead**, each with the reason it is suggested — it carries the same
  number, it is the same part written twice ("Pinion seal" and "Pinion seal (orignal)"), or it is
  the same kind of part for the same machine. Click one and that part opens, so a customer's "what
  else have you got" takes two clicks.
- **Every batch on the shelf:** when it was bought, how many are left of how many, and at what cost.
- **Sold and Bought:** the recent bills and purchase orders naming this part, with the customer or
  supplier, quantity and rate.

**Nothing is guessed.** Every figure comes from your own records, and a part with no purchase batch
says so plainly, because a sale of it is costed from the cost price you typed rather than a real
purchase. Parts for different machines are never offered as substitutes for each other: "charging
pump 3D" and "charging pump 3DX" stay separate.

## 2026-09-23 — Filling in part numbers from a file is four times faster, and the count stops going backwards

You imported a 26-row file through Inventory → **Import from File** → **Fill in part numbers &
details**. Every part was saved correctly, but the button counted **"Updating 0 of 26", then "3 of
23", then "7 of 19", then "17 of 9"** — the total shrinking as it went — and the whole run took
about two and a half minutes.

**What was happening.** After saving each part, the app read your entire parts list back from the
database and worked the plan out again from scratch. A part that had just been given its real
number no longer needed anything, so it dropped out of the plan, and the "of 26" was counted from
whatever was still left rather than from what you pressed Apply on. That re-reading is also what
made it slow: every part cost one save **plus** a full re-read of every part you own.

**Now, when you press Apply:**

- **The total is fixed at that moment.** It counts 1 of 26, 2 of 26, all the way to 26 of 26.
- **The plan on screen stays exactly as you approved it** until the run finishes. The rows, the
  ticks and the "52 of 52 details" line no longer shift under you while parts are being saved.
- **The whole dialog is locked while it runs** — every tick box, both column pickers and the
  "what should this file do?" buttons — so a half-finished run can't be changed underneath itself.
- **Parts are saved a few at a time** instead of one after another, and your parts list is read
  once at the end instead of after every part. On a 26-part test the same import went from **2
  minutes 9 seconds to 33 seconds**.
- **If something goes wrong partway you are still told exactly how many parts were saved** before
  it stopped, and the dialog then shows just the ones still to do, so pressing Apply again picks up
  the rest.

**Update cost prices from a file got all of the same fixes**, since it counted down the same way
and re-read the whole list after every part too.

Nothing about what gets written has changed: stock, cost and selling price are still never touched
by "fill in part numbers", a blank cell still erases nothing, and a corrected number another part
already holds is still held back. Checked end to end in a browser against a test company: 26 parts,
52 details, every one correct in the database afterwards, with stock and prices untouched.
## 2026-09-14 — Merge a part that was entered twice

"bkt main pin" and "PIN (12400)" are the same part, entered twice. One entry showed 20 on the shelf
and no sales. The other showed 5 sold to jasspal and **−5 in stock**, because nothing had ever been
bought under that entry. Neither number was true. The sale was also costed at a guess, since its
entry had no stock to take a cost from. There was no way to fix this in the ERP.

**Every part in Inventory now has a Merge button**, between Edit and Delete. Click it on one entry
and find the other. You see exactly what the single part will look like before anything changes:

- **The stock adds up.** 20 and −5 become 15.
- **Every sale, purchase, return and quotation moves** to the part you keep, so its whole history is
  in one place. Printed invoices keep the name and number they were printed with.
- **You choose which part number stays** when the two have different ones. A real manufacturer's
  number is suggested over a code the ERP made up.
- **The name never changes.** The part you keep keeps its own name. You can keep either entry.
- **Blank details are filled in** from the other entry, such as brand, compatibility and sale price.
  Anything the kept part already has stays as it is.
- **Sales made while the stock showed below zero get their real cost.** Those 5 pins were costed at
  ₹390, a guess. They now carry the ₹440 the pins on the shelf cost, and the shelf shows 15 left.

The other entry is then removed. A merge cannot be undone, so the dialog says so, and each merge is
written to the audit log.

## 2026-09-14 — The parts worksheet can now correct names, not just part numbers

You asked whether a file of real part numbers, compatibility and correct names could update the
existing inventory. It could only do part of that. The Inventory import called **Fill in part
numbers & details** filled in blank fields and swapped made-up codes for real numbers, but it
**never changed a part's name**, and it **never replaced compatibility** that was already written.
Worse, because it found each part by its name, a row with the name spelled correctly — "Big Pinion
Bearing" where the ERP says "big pinion beraing" — matched nothing and was skipped.

**Now, when you import the parts worksheet you downloaded from Inventory:**

- **Each row is matched by its Old label**, the code the part carries in the ERP today. That code
  names exactly one part, so a row still finds its part after you correct both the name and the
  number. For the few parts that already had a real number, the row is matched by that number.
- **The name, part number, brand, category and compatibility become what you wrote.** Every change
  is still shown as old and new before anything saves, ticked by default, and you can untick any.
- **A blank cell never erases anything.** Leave a cell empty and that field stays as it is.
- **A corrected part number that another part already has is held back**, with the other part
  named on screen. The rest of that row still goes through. Before, a clash like that stopped the
  save partway, with some parts changed and some not.

**Only your own worksheet gets this.** A supplier's invoice imported the same way still never
renames a part and still leaves existing compatibility alone, because a supplier describes a part
in its own words.

**Renaming does not break anything that happened before it.** Invoices you already printed keep the
name they were printed with. But reopening an old invoice or quotation to edit it now still links
each line to its part, so stock moves correctly. And the "last billed at" and "last paid" prices on
the sale and purchase screens are still found for a renamed part. Both of those would have quietly
stopped working the moment a part was renamed.

**Checked against all 252 of your real parts.** The worksheet was built from them, saved as a file,
read back and planned. Every one of the 252 can be renamed. A worksheet imported without any edits
changes only the 8 part numbers it pre-filled itself from numbers already written inside part names,
such as 803149/10 from "big pinion beraing 803149/10".

**One practical tip.** The import reads the first tab of a spreadsheet. If your corrections are on
another tab of a Google Sheet, use **File → Download → Comma-separated values**, which saves just the
tab you are looking at.

## 2026-09-14 — Everyday Activity is the big card on the Dashboard

**The Sales vs Purchases chart is gone** from the Dashboard, as asked.

**Everyday Activity now runs the full width of the page** where the chart used to be, with much
bigger squares that stretch to fill the card, every weekday named down the side, and larger figures
in the tiles above. It always shows the last six months. On a phone it starts at the latest weeks
and you can swipe back to older ones.

**Days before your first record are drawn as plain outlines**, not as quiet days, because the books
didn't go back that far yet. "Quiet days" now counts only from your first record, so it no longer
counts days before you started using the ERP.

Critical Low Stock now sits below it at full width, unchanged otherwise.

## 2026-09-14 — Sales, Purchases and Expenses share one menu row

The Day Book's buttons now start a sale, a purchase or an expense directly, so three separate rows
for them in the side menu had become clutter.

**They are now one row, Transactions**, under Daily work. Click it and Sales, Purchases and Expenses
open beneath it; click it again to close them.

**It opens by itself when you are on one of the three**, including an invoice inside Sales, so the
highlighted screen is never hidden. If you close it there, the Transactions row takes the highlight.

Nothing else moved. Money & reports now holds Reports and Analytics.

## 2026-09-14 — Recording from the Day Book takes one click

Recording from the Day Book was harder than it should have been. Its three buttons were small, grey
and jammed against the text above them, and each one only took you to another screen, where you had
to find and press the right button again. Nothing brought you back to the Day Book to see the entry
you had just made.

**"Record something" is now the first thing on the page**, with five large buttons: New sale, Money
received, New purchase, Pay a supplier and Expense. Money received and Pay a supplier are new here,
and they are the two things a day book is most often used for.

**Each button opens its form straight away.** New sale opens the invoice form, Money received opens
the payment form, New purchase opens the purchase form, and Expense opens the expense form.

**Saving brings you back to the Day Book**, where the new entry is already in the list. A new invoice
still opens its printable copy in a new tab, the same as before.

**Pay a supplier shows only the suppliers you still owe**, with a note to press Pay Vendor on the one
you paid, because a payment needs a supplier before it can be entered.

Using Sales, Purchases, Expenses or Suppliers directly works exactly as before. They only open a form
and return to the Day Book when you arrive from one of these buttons.

## 2026-09-14 — Part numbers and codes look like the rest of the app

Part numbers, invoice and order numbers, GSTINs and other codes were shown in a typewriter-style font
inside a bordered grey box. It looked out of place next to everything else on the screen.

**They now use the app's normal font**, a little bolder and darker so they are easy to pick out, in a
softer box without the border. Digits still line up in a column, so a list of part numbers is as easy
to scan as before. This applies everywhere these codes appear, not only in Inventory.

**"(internal)" is now a small "Internal" label beside the part number** instead of grey text squeezed
inside it. It still marks a code this app made up rather than the manufacturer's number, and pointing
at it still explains that.

The HSN code column in Inventory uses the normal font too.

## 2026-09-14 — The whole inventory on one page, and Website Catalog back in the menu list

**Inventory is one scrolling list.** It used to show 25 parts at a time with page buttons. Now every
part is on one page. The table scrolls inside a box the height of your window, so the column headings
stay at the top while you scroll, and the sideways scrollbar is always on screen instead of hundreds
of rows further down. Search, the category filter and the In Stock / Low / Out of Stock tabs work
as before, and the bottom of the table says how many parts are showing.

**Website Catalog scrolls with the rest of the side menu again.** It had been pinned at the bottom
beside Settings, which took room away from the list on a smaller screen. It is back in the list
under its own Website heading. Only Settings and Sign Out stay pinned at the bottom.

## 2026-09-14 — The top bar lines up with the menu, and shows which company you are in

**The two bars now meet in one straight line.** The top bar was 60 pixels tall and the header of the
side menu beside it was 64, so their bottom edges were 4 pixels apart right at the corner of the
screen. Both are the same height now.

**The empty left side now shows the company you are working in.** Since each person chooses their own
company, this is the only place outside Settings that says which one a screen is showing. If you can
open more than one company, click the name to switch. As in Settings, switching changes what you see,
not what anyone else sees. Staff who work in a single company see the name without the switch.

**The icons on the right are tidier.** Search and notifications sat far apart, followed by a "divider"
that had no width, so it drew nothing and only added empty space. The icons are closer together now,
and a real thin line separates them from your name.

**Your name and role highlight when you point at them**, so it is clear they open a menu. Pointing at
the search and notification icons now says what they are, and search mentions Ctrl+K.

## 2026-09-14 — The side menu is tidier

The side menu had grown untidy: four headings, one of them ("Online") sitting over a single item,
two marks for the page you are on, a Sign Out that was permanently red, and two icons for Sales and
Purchases that looked almost the same.

**Three groups instead of four.** Daily work (Dashboard, Day Book, Inventory, Sales, Purchases),
Customers & suppliers, and Money & reports. Nothing moved inside Daily work, so the screens you use
at the counter are exactly where they were.

**Website Catalog moved down beside Settings.** Choosing what the public website shows is something
done now and then, not part of the day, and it no longer needs a heading of its own.

**One highlight for the page you are on.** The row is tinted. It used to also carry a separate amber
bar that sat slightly apart from the tint, so the two marks competed.

**Sign Out is a plain row until you point at it**, then it turns red. Always red, it was the loudest
thing in the menu while being the option used least.

**Purchases now shows a truck and Expenses a wallet.** The old shopping bag for Purchases was close
to the same shape as the shopping cart for Sales, and on a tablet-width screen, where the menu shows
icons only, the icon is the only way to tell them apart. Hovering over an icon there now shows the
screen's name.

The menu is also shorter overall, so it has less need to scroll on a small or zoomed-in screen, and
when it does, the scrollbar is thin instead of a hard grey line down its edge.

## 2026-09-12 — Credit notes can be seen and undone, which is what the duplicates needed

The day book showed three identical ₹3,500 credit notes against INV-1013. Fixing them turned out
to need something that did not exist: **there was no way to undo a credit note, and no screen that
even listed them.** They were counted, never shown. That is why one mis-click on 3 September sat
in your data for nine days.

**New Credit Notes tab on Sales.** Every credit note you have written, newest first, with the
invoice it came from, when it was written, the reason, and what was credited. Where two or more
sit against the same invoice for the same amount, the row says so:

> 3 credit notes on INV-1013 for the same ₹3,500 — the goods may have been put back more than once

**And an Undo button.** It takes the returned goods back off the shelf and removes the credit note.
It refuses if the goods are no longer there to take, because putting that right is a stock decision
and not something an undo should force.

**Whether the invoice goes back to its original total depends on one thing**, and this is the part
that had to be got right. Editing an invoice rebuilds every line from scratch. A credit note
written before an edit no longer has any bearing on that invoice's total, because the edit already
rewrote it. So undoing such a credit note corrects the stock and leaves the invoice alone, and
tells you it did. Undoing a normal one puts the invoice total, the paid amount and the customer's
balance back exactly as they were.

Getting that backwards would have turned INV-1013 — ₹13,000, which kareem has paid in full — into
a ₹16,500 invoice with ₹3,500 apparently outstanding. All four of your credit notes are in that
edited state, so it is not a rare case.

**Proved on your own data before shipping.** A credit note was created and then undone on INV-1010
inside a transaction that was rolled back. The invoice went ₹5,500 → ₹0 → ₹5,500, stock went 14 →
15 → 14, and the paid amount and status came back unchanged. Undoing SRN-1005 was rehearsed the
same way: stock dropped from 28 to 27 and 67 to 65 as it should, and INV-1013 and kareem's balance
were correctly left untouched.

**What is still on your data, waiting for you.** SRN-1004 and SRN-1005 are the duplicates. Undo
them from the new tab and the stock lands where it should be:

| Part | Shows now | After |
|---|---|---|
| big pinion beraing 803149/10 | 28 | 26 |
| plantary grari | 67 | 63 |

Keep SRN-1003 — that is the one genuine return. Nothing about the money changes: INV-1013 is
billed ₹13,000, kareem has paid ₹13,000, and his balance is zero, which is already correct.

## 2026-09-12 — New: a Day Book, showing every transaction of the day in one place

You keep recording a sale on Sales, a purchase on Purchases and an expense on Expenses, exactly
as before, and each of those screens still shows only its own. What was missing was the other
half — somewhere to stand at the end of a day and see everything that happened together. That is
now **Day Book**, second in the menu under Dashboard.

**What it shows.** Every sale, payment received, purchase, payment to a supplier, expense, credit
note and settlement, newest first, grouped under the day it happened on. Today by default, with
one-click Yesterday, Last 7 days and This month, or any two dates you pick. Tap a type to see only
those. Sale numbers open the invoice.

**The important part: two columns, kept apart.**

- **Value** is what the document is for. A ₹13,000 sale on credit is a ₹13,000 sale.
- **Money in** and **money out** are what actually moved that day. That same credit sale moves
  nothing until the customer pays.

This matters more than it sounds. Your invoices record the amount paid against them, and that
figure grows as payments come in later — so a sale of ₹13,000 collected a week afterwards reads
as "₹13,000 paid" on the sale *and* ₹13,000 on the receipt. Counted naively, the same money would
appear on two different days and the week's takings would be double what you took. The day book
subtracts what was allocated later, so the sale shows what you actually took at the counter and
the rest appears on the day it truly arrived, counted once.

A balance you settle off shows its value with no money either way, because none arrived. A credit
note taken off a customer's account costs nothing; one refunded in cash shows as money out.
Drafts are left out entirely — nothing has been billed yet.

**Checked against your real data.** Running it over Jai Durga Enterprises gives 14 transactions
across two days, ₹76,562.75 billed, ₹66,350 actually received, ₹4,440.70 paid out. kareem's
₹13,000 correctly appears twice — as a sale on 1 September with nothing in the money column, and
as a receipt on 3 September for the full amount.

**It also makes the duplicate credit notes visible.** Three identical ₹3,500 returns against
INV-1013 sit next to each other on 3 September, which is the problem reported on 4 September. They
are now impossible to miss in a way a list of returns buried on the Sales screen never was.

## 2026-09-12 — Supplier Invoices is a real screen now, and a bill can't be paid twice

The Supplier Invoices tab in Purchases has said "matching isn't available yet" since the app was
built. Everything it needed was already being recorded. It had just never been put side by side.

**Purchases now record the supplier's own bill number.** There is a box for it on the purchase form,
and the AI reads it off a scanned bill along with everything else. This is the thing that was
missing: the app knew a purchase as PO-1010, but not as the supplier's bill number 4471 — so it had
no way to tell that the bill in your hand was one already recorded.

**The same bill cannot be recorded twice for the same supplier.** Try it and it says which purchase
it already is. Until now the only protection was recognising the identical scanned file, so the same
bill photographed again, or typed in by hand, went straight through as a second purchase and a
second amount owed. The same number from two *different* suppliers is still fine, because that is
normal.

**The tab now checks every bill against what arrived and what was paid**, showing side by side: what
the supplier billed, what the item lines add up to, anything credited back for goods returned, what
has been paid, and what is still owed. It flags a bill where something does not add up — no bill
number recorded, billed but never marked received, paid more than the bill, no item lines, or lines
that do not add up to the total. Every figure comes off a recorded document; nothing is estimated,
and where two documents disagree it says so rather than quietly picking one.

On your own records it shows ₹37,670 billed across two purchases, ₹4,441 paid, ₹33,230 still owed —
the same ₹33,230 that JAIN AUTO SALES shows as a balance — and flags both purchases for having no
bill number, since neither was recorded with one.

**One thing it says plainly rather than pretending:** a purchase is either received or not. Taking
one bill in two separate deliveries is not something the app records yet, so the screen checks each
bill as a whole and says so at the bottom.

## 2026-09-12 — The AI now tells you which service failed, and why, and stops giving up early

Two real faults in how the app falls back between the three AI services.

**One service's retired model no longer takes the feature down.** When a service replies "I don't
have that model any more", the app was treating it as its own mistake — and since its own mistakes
fail the same way everywhere, it stopped asking anybody else. So a model name going out of date at
one service could break scanning, or suggestions, or the daily briefing, while two perfectly healthy
services sat there untried. It now moves straight on to the next one, and sets that service aside
for an hour rather than asking it again every time.

**Error messages now name the service and say what actually happened.** If any one service was out
of free usage, the message said "Every AI service is at its usage limit right now — please try again
in a few minutes." So a failure where Google was out of allowance and Groq's key was wrong told you
to wait, when waiting would never have helped. Now you get, for example:

> No AI service could answer: Google has used up its free usage for now, Groq rejected the key it
> was given.

When they genuinely are all out of usage, it still says so. When every key is being rejected, it
names the three settings to check. Nothing is invented and nothing is generalised from one service
to all three.

**The PDF warning now lives in one place.** Only Google can read PDFs — the other two services read
photos only. That warning was written out separately on the two screens that scan documents, which
is two chances for the next one to be built without it. It is one shared message now, and it says
plainly that photographing the document is the way round it.

## 2026-09-12 — Reports can now be asked about a month, not just about everything

Reports added up every record ever entered. There was no way to ask what August made, or whether
September was better. The screen was honest about it — it said "Records on file: 1 Aug – 3 Sep" —
but honest is not the same as useful when the question is how last month went.

**There is now a period along the top: This month, Last month, This quarter, This financial year,
All time, or your own dates.** Profit & Loss, Sales Summary and GST all follow it.

**Quarters and financial years are the Indian ones**, April to March. "This quarter" in September
means July to September, which is what a GST return means by it.

**Each headline figure now says how it compares with the period before.** Revenue, cost of goods
sold, gross profit and net result each carry a line like "+18% on the 30 days before". The
comparison is always the same length of time immediately before, so a 31-day month is never
compared against a 28-day one and the difference called a trend. Where there is nothing honest to
compare against, it says nothing rather than inventing a percentage.

**Two tabs deliberately ignore the period, and now say so.** Stock Valuation is what is on the
shelf today, and Aging is what is owed today however far back it was billed. Filtering either by
report period would quietly drop older debt from the very figure meant to surface it.

**A period with nothing in it says so plainly**, and tells you what dates you do have records for,
so an empty month is never mistaken for a broken screen.

**The exported CSV covers the same period as the screen**, says the period in its first row, and
carries the dates in its filename. Before this, the file always covered everything, so a download
taken from a month's report quietly disagreed with the report it came from.

## 2026-09-12 — Switching company no longer switches it for everybody else

Which company you are working in was a single setting shared by the whole installation. There was
one row in the database marked "active", and every screen, on every computer, read that same row.

That was fine while the ERP ran on one PC in the shop. It stopped being fine the day it moved to a
web address with real logins for different people. If you switched company while someone else was
halfway through entering an invoice, their next save went into the other company's books — and
nothing on their screen changed to warn them.

**Your company is now your own.** It is remembered per person and per browser. Switching moves
what you see and nothing else. The Settings screen says so plainly: the company you are in reads
"You are in this one", and the others offer "Switch to this" instead of "Set Active".

Two smaller things that came with it:

- **Staff only see companies they can actually open.** The switcher used to list every company in
  the database to anyone signed in, including ones they would be refused if they picked them. An
  owner still sees all of them.
- **Deleting a company now asks you to switch away from it first**, rather than checking the old
  shared flag. Same protection, but it now means what it says.

Nothing about your data changed. The old shared setting is still there, used only as the starting
point for someone who has never chosen, and by the nightly backup, which runs with nobody signed in.

## 2026-09-11 — A damaged return no longer goes back on the shelf to be sold again

Fifth block of work from the outside audit. When a customer brought something back, it went
straight into sellable stock whatever state it was in. A cracked casting returned on Monday was
available to sell to somebody else on Tuesday, counted in your stock figure, counted in the stock
valuation, and offered up by the part picker on the next invoice. The return form asked for a
quantity and a reason, and there was nowhere to say the part was broken.

**The return dialog now asks what condition each line came back in.** Two choices per line:

- **Can be sold again** — exactly what happened before. The goods go back into stock, into their
  original purchase batch at their original cost, and the customer is credited.
- **Damaged, do not restock** — the customer is credited in full, the same money as before, but the
  goods never re-enter sellable stock.

It is per line, not per return, because one customer can bring back two good filters and one
cracked housing in the same visit.

The confirmation box now tells you which way each half will go before you commit, and the message
afterwards says how many units were kept out of stock. Nothing about the money changes: a damaged
return credits the customer exactly as a resellable one does.

Every return already recorded stays as it was, counted as resellable, because that is what the app
did at the time and pretending otherwise would be rewriting history.

## 2026-09-11 — One part number now means one part

Fourth block of work from the outside audit. Five of your internal codes each named more than one
part. The worst was **SP-239**, which named five completely different things: a brake plate, a
hydraulic pump shaft, a shovel rod, a slew tube and a stabiliser ram assembly. Looking a part up
by that code could not tell you which one you meant.

**The cause.** When the app invents a code for a part that has none, it was counting the parts on
screen and adding one. A count is not a sequence. Delete a part, or work from a filtered list, and
the next code lands on one already in use. Two screens did it — Inventory and the purchase
importer — so both produced collisions. This is the same mistake that was fixed for invoice and
purchase order numbers in August: those are now worked out by the database from the real highest
number, and part numbers now are too.

**What changed for the 15 parts caught in this.** Each one that was sharing a code has been given
its own. The part holding the most stock kept the original code, since that is most likely what
the code has come to mean on your shelf; the others were renumbered from SP-00259 upwards. Every
one of those changes is in the new Audit Logs tab, saying what the code was and what it became, so
if you recognise an old code you can still find where it went.

**What changed going forward.**

- The database refuses a second part with the same number, so this cannot happen again from any
  screen, import or scan.
- **Part Number is no longer a required field.** Leave it blank and you get the next free code
  automatically. Typing the supplier's real code is still better, and still wins.
- A purchase that arrives with a code you already stock is now matched to that part instead of
  creating a second one beside it.
- Importing a spreadsheet that repeats a code, or reuses one you already have, now tells you which
  codes and which rows, and imports nothing, rather than quietly creating duplicates.

**Also fixed while in here:** adding a part used to be two separate saves — the part, then its
opening stock. If the second failed, you had a part whose stock count had no purchase history
behind it, which made every cost and margin figure for it guesswork. It is now one save that
either completes or does nothing.

## 2026-09-11 — Enter no longer saves a half-typed form, anywhere in the ERP

The sale and purchase screens got this last week. Every other form that records something still
had the old behaviour, so this closes it everywhere at once.

**What was happening.** A browser turns Enter in any text box into a click on the Save button.
That is right on a login screen. On a form where you are filling in a customer, a part, an expense
or a payment, it means that pressing Enter to move on saved whatever was filled in so far. On the
Add Customer box — which opens in the middle of writing an invoice — Enter after typing the name
saved a customer with no phone, no GSTIN and no address, attached to a real sale.

**Now, on every form that records something:** Enter does nothing to the form, and **Ctrl+Enter
saves**. Every one of those forms says so in its footer. Enter on a button still clicks it, and
Enter in an address box still makes a new line, because those already worked.

The forms covered are the sales invoice, quotation, purchase, add customer, add supplier, add or
edit part, record expense, and receive customer payment. Login, password reset and the public
enquiry form are deliberately left alone — there, Enter meaning "done" is the whole point.

**One extra thing on the Add Part screen.** It now warns when the part number you are typing is
already on another part:

> **SP-258** is already on 2 other parts: STEARING COUPLING 3DX, DIPPER ROD 3DX. Saving this makes
> 3 parts share one number, so scanning it can no longer tell them apart — every sale and purchase
> will stop and ask which one was meant.

This is not hypothetical. SP-258 is on three different products in your catalogue right now, which
is exactly why scanning it makes the sale and purchase screens stop and ask. The warning does not
block you, and it ignores punctuation, so "sp258" and "SP-258" are recognised as the same number.
## 2026-09-11 — Settings now records who changed what, instead of saying it doesn't

Third block of work from the outside audit. The Settings screen has had an "Audit Logs" tab since
the app was built, and all it ever said was that nothing was being recorded. Nothing was. If an
amount, a stock count or a price changed, there was no way to find out who changed it, when, or
what it had been before.

**Every change to money, stock or records is now written down as it happens**, with the name and
email of the person signed in when it happened. That covers: creating, editing and deleting an
invoice; receiving and reversing a customer payment; settling an invoice short; recording a
purchase, marking it received, and paying it; paying a supplier; taking goods back from a customer
or sending them back to a supplier; logging an expense; adding, editing or deleting a part,
customer, supplier, staff account or company; importing parts from a file; and any direct
adjustment of a stock count or a balance.

Where a figure changed, the entry says what it was as well as what it became — editing an invoice
records the old total next to the new one. The Audit Logs tab shows all of it, newest first.

Three things worth knowing:

- **It starts from today.** Nothing that happened before 11 September 2026 was ever recorded, so
  the log begins empty and fills up from your next sale onwards.
- **Nothing can edit it.** Entries are written by the server as each change is saved. No screen in
  the app can change or delete one, including the Audit Logs tab itself.
- **Only the owner can read it.** It records what everybody did, so it is not something every
  staff login should be able to open. It is also included in the nightly backup, so a restore
  brings the evidence back with the data.

## 2026-09-10 — Reports was telling you the wrong profit, and a tax nobody had charged

Second block of work from the outside audit. Both of these are on the Reports screen, and both
produced confident numbers that were not true.

**Profit is now measured against what the goods actually cost.** The screen took everything bought
in the period and called it the cost of what was sold. Those are different things. Buying a load of
stock made the shop look less profitable the moment the stock arrived, and selling something bought
two months ago looked like pure profit. What every sale really cost has been recorded all along,
batch by batch, against each line of each invoice — nothing new had to be captured, it simply was
not being used.

On your own records: sales of ₹76,563, and the old screen showed a gross margin of ₹38,892 by
subtracting ₹37,670 of purchases. The goods on those invoices actually cost **₹31,845**, so the
gross profit was **₹44,718**. Roughly ₹5,800 of profit the screen was not showing you.

Where a line has no recorded cost — usually something typed in by hand with no part behind it — the
screen now says "Not known" instead of a figure. A wrong profit is worse than no profit, because it
is the kind of number somebody acts on. It also says how many lines are missing a cost and on how
many invoices, so it can be fixed.

**The GST summary was reporting tax that was never charged.** It took every invoice total, divided
it by 1.18, and reported the difference as GST collected — regardless of what the invoices said. Not
one of your seven invoices charges any GST at all, and neither purchase order records any. The
screen was nonetheless reporting **₹11,679** of output tax, which would be a serious thing to carry
into a return.

It now adds up only the tax the documents themselves record, and says plainly when that is nothing.
Where tax is recorded it also shows on how many documents, so a partial picture is visible as one
rather than reading as a complete return. The note about CGST/SGST being a guess at supply within
the state is still there, alongside a new one: returned goods are not adjusted here.

**The Profit & Loss and GST spreadsheet exports were changed the same way**, so the CSV and the
screen can no longer disagree. The Stock Valuation export now uses the shared valuation too. The
plain-English summary above each report is now told which figures are unknown, and instructed never
to describe profitability or tax from them — it previously read the made-up gross margin back as
healthy trading and a strong mark-up.

## 2026-09-10 — Recording a purchase works the same way, and warns you about the money

The purchase form had every problem the sale form had. Click "Add Item Row", click the part box,
type the full catalogue label exactly. The part number alone found nothing, a barcode scanner
found nothing, and a scanner's Enter went to the Save button — which on this screen does not just
save a wrong document, it puts stock on your shelves.

**It is now the same box.** Scan or type, Enter, scan or type, Enter. Same search: the part number
in any punctuation, the name, loose words in any order, the brand. The same part scanned twice
becomes quantity two. Enter cannot save the form; Ctrl+Enter does.

A part you have never bought before can still just be typed in, and it is added to Inventory when
you save, exactly as before.

**What is different from the sale screen is what it tells you about the money.** Three things,
none of which stop you saving:

- **"You sell this at ₹650 — buying at ₹3,900 loses money on every one."** Buying above your own
  selling price is the one mistake at this desk that costs you on every single unit, for as long
  as the stock lasts. It is now said before you save, in red.
- **"900% more than the ₹390 you paid on PO-1004."** Every line is compared against what *that
  supplier* last charged you for *that part*. This catches a supplier quietly raising a rate, and
  it catches a typed extra zero, which look identical until someone checks. Anything more than
  20% out is flagged, in either direction, because a dropped digit looks exactly like a bargain.
- **"No cost entered — this stock would be valued at nothing."** A zero-cost line opens a stock
  batch worth nothing, and then every sale drawn from it reports the whole sale value as profit.

Each line also shows what the part sells for, how many are on the shelf, and what this supplier
last charged, with a one-click button to use that rate again.

## 2026-09-10 — Acting on the outside audit: money, stock and the doors left open

An independent review of the ERP was done on 9–10 September. It found real problems. This is the
first block of work on them: the ones about money going astray, stock being valued three different
ways, and screens quietly showing figures they could not actually stand behind. Two of its findings
turned out to be already fixed since it was written; the rest of its list is still ahead.

**Paying a supplier is now one action, not a chain of them.** Recording a payment used to send one
message per unpaid purchase order and then a separate one to reduce what that supplier is owed. If
the connection dropped halfway, some orders were marked paid while the balance stayed exactly where
it was — and pressing the button again made it worse rather than better. It is now a single
transaction: either the whole payment lands, or none of it does. Pressing the button twice records
one payment, not two, however slow the line is.

There is also a record of the payment itself now. Until today, paying JAIN AUTO SALES ₹33,000 left
no document anywhere saying that had happened — only its side effects on other paperwork. Each
payment is now kept with its date, amount, and which bills it covered, oldest first, the same way
money coming in from customers has always been kept.

**Only the plain things can be edited plainly.** There is a general-purpose door into the database
that the screens use for straightforward edits — a customer's phone number, a part's price. Two
kinds of record were fenced off from it; everything else was not. That meant a purchase order could
be marked paid without a rupee moving off what the supplier was owed, or an invoice total changed
without the customer's account following it. That door now only opens for the plain things: parts,
customers, suppliers, staff, companies and the website catalogue. Everything that a sale, purchase,
payment or return produces goes through its own path, which moves the stock and the balances along
with it. Nothing you do on any screen changes; this is about what was possible, not what was
happening.

**Stock is worth one number now, and it is a truer one.** Inventory and the Dashboard said your
stock was worth ₹31,08,287. Reports and the CSV export said ₹31,53,256. Both were wrong in the same
way: they picked one price and applied it to every piece on the shelf. A part bought ten at ₹100
and later ten at ₹200 is worth ₹3,000, but valuing all twenty at the older price reports ₹2,000.
Every screen now values each batch at what that batch actually cost, and they all say ₹31,22,534.

Where a batch was entered without a price, those pieces fall back to the part's cost price rather
than being called worthless — stock is never free, a missing price is just a missing price. Two
parts on file show negative stock (PIN (12400) at −5 and STEARING COUPLING 3DX at −1); those now
count as nothing rather than as a negative amount of money.

**Goods cannot be returned against an invoice whose history is broken.** Four returns, on INV-1011
and INV-1013, no longer point at the invoice lines they came off — the result of invoices being
edited before that was stopped. Because of it, the return window believes nothing has ever been
returned on those two invoices and would happily let the same goods come back again. It now refuses
and says why. The database itself also now refuses to create a return line pointing at nothing, or
to delete an invoice line that goods came back against, so this cannot happen again from any
direction. The four damaged returns are left exactly as they are: what physically came back is a
question about the shop, not about the software.

**Screens no longer show figures they could not load.** If a read failed, the Dashboard and Reports
carried on and drew whatever had arrived. Nothing broke, no warning appeared, and the totals simply
came out smaller — which looks exactly like a quiet month. Both screens now say plainly that the
records could not be loaded, and show nothing rather than something misleading.

**Reading a table no longer stops at a thousand rows.** Requests for a table were capped at 1,000
rows without saying so. Nothing is near that today, so no figure changes — but the day it would
have started quietly leaving stock out is an ordinary day of trading, not something anyone would
have noticed.

Also: an invoice now records whether its prices included GST as part of saving it, rather than in a
second message afterwards that could fail on its own. And the new supplier payment records are in
the daily backup.
## 2026-09-10 — Billing a sale is now one box: scan, Enter, scan, Enter

Reported: recording a sale is boring and confusing, and does not work like a proper ERP.

**It was slower than writing the bill by hand.** For every part you had to click "Add line", click
into the part box, and type the full catalogue label exactly — "SP-258 - STEARING COUPLING 3DX",
character for character. Typing just the part number found nothing. Typing the name found nothing.
A barcode scanner found nothing, and worse, the Enter a scanner sends at the end of every scan
went to the Save button and could save the invoice with one line on it.

**There is now one box at the top of the invoice.** Scan or type, press Enter, and the part is on
the bill. The box empties itself and keeps the cursor, so the next part starts immediately. You
can bill a whole invoice without touching the mouse.

**Finding a part now works the way you would say it out loud.**

- The part number in any form. `p0012400`, `P00-12400` and `P00 12400` are the same part, because
  that is how it is written on the box, on the supplier's invoice, and by whoever is typing.
- The name, or part of it. "stearing" finds it.
- Loose words in any order. "bearing pinion" finds BIG PINION BEARING 803149/10.
- The brand. "SKF" lists everything you stock of theirs.

Each result shows the part number, the name, the brand, **how many are on the shelf**, the rate,
and — when the sale is to a named customer — **what that customer paid for it last time**. Parts
you have none of still appear, marked "none on shelf", because ordering something in is a normal
sale here.

**Scanning the same part twice now means quantity two**, not two identical rows. And where three
different products share one number, as SP-258 does in your catalogue, Enter deliberately refuses
to guess: the list stays open until you pick one with the arrow keys. Billing whichever sorted
first is exactly the mistake that reaches a customer.

**Three things it now tells you before you save, not a month later in a report:**

- **"Only 5 on the shelf, 9 being billed"** — you can still do it, it just says so.
- **"None on the shelf — this will show as negative stock until a purchase is recorded"** — this
  is precisely what happened to two parts on 1 September and went unnoticed until now.
- **"Below cost of ₹390"** — when the rate you typed is under what the part cost you.

None of these blocks the save. Selling at a loss to clear stock and selling ahead of a delivery
are both real decisions; being told is the point, being stopped is not.

**And the rate you charged this customer last time sits on the line, with a one-click button to
charge it again.** That is the question actually being asked at the counter, and until now the
only way to answer it was to go and find the old invoice.

**Enter can no longer save an invoice by accident.** It adds a part, always. Ctrl+Enter is the
deliberate save, and it is written on the form.

**Quotations got the same box**, since they are priced from the same catalogue and turn into an
invoice unchanged.

## 2026-09-09 — Housekeeping: the Inventory screen split up

No change to how anything works — this is the three pop-up windows on the Inventory screen moving
into their own files, the same tidy-up Sales and Purchases have just had. Nothing you click behaves
differently: the add and edit part window, the "are you sure you want to delete this part" box, and
the import-from-file window all look and act exactly as before, down to the wording.

The Inventory page is now 1,091 lines instead of 1,699. The add/edit part window is 307 lines of
its own, the import window 425, and the delete confirmation 39. The shapes those windows share with
the page — what a part looks like, what is typed into the form, what an imported file holds — moved
to one small file, so there is one definition of each rather than a copy per screen.

Tidying it also turned up seven things the page was still fetching but no longer using now that the
windows have moved out. Those are gone.

That is all three of the big screens done.

## 2026-09-09 — Housekeeping: the Purchases screen split up

No change to how anything works — the same treatment the Sales screen just had, applied to
Purchases. Four windows moved out into files of their own: "Record Purchase from File" (the review
screen for a scanned or uploaded supplier document), the manual "Record Purchase" form, "Return
items to supplier", and "Record Payment". Nothing you click behaves differently.

The Purchases page is now 1,060 lines instead of 1,388, and the four windows are 579 lines between
them. The shapes Purchases shares with those windows — a payment status, a purchase order, an
order's item line, a part in the "type a part" list, and what the review screen decided about each
line read off a document — moved to one file, so there is one definition of each rather than a copy
per window.

The move turned up three things the page was still importing but no longer using anywhere; those
are gone.

## 2026-09-09 — Housekeeping: the Sales screen split up

No change to how anything works — this is the invoice write/edit window moving into its own file
so the Sales screen stops being one 2,000-line page. Nothing you click behaves differently.

The Sales page is now 1,694 lines instead of 2,029, and the invoice form is 433 lines of its own.
The shapes the sales screens share — a payment status, an invoice line, a part in the "type a part"
list — moved to the one file that already held the others, so there is one definition of each
rather than a copy per screen.

Inventory and Purchases get the same treatment next.

## 2026-09-09 — Housekeeping: one rule per calculation, and two real fixes fell out

Tidying the three biggest screens. In doing it, two genuine faults turned up that the duplication
had been hiding.

**Your invoice totals were being stored with extra decimals.** Invoice INV-1005 sits in the
database as ₹5002.624 — three decimal places in a money column. The invoice screen and the
quotation screen each had their own copy of the same arithmetic, and only the quotation one
rounded properly at each step. They now share one tested calculation, so a total is a real
two-decimal amount. Invoices already saved are untouched.

**Inventory showed a 100% margin on parts you have no cost for.** The average margin at the top of
the screen deliberately skipped those parts, because averaging them in reports a profit nobody
earns — but each row printed the fictional 100% anyway, so the two disagreed. A part with no
recorded cost now shows a dash, and hovering says why.

Also removed: two calculations on the Sales screen that nothing was reading, and the third copy of
the "how much of this was paid" rule, which now exists once and is shared by Sales and Purchases.

Twenty-three new automated tests cover the money arithmetic and the margin rules — the two places
where a mistake costs real money. 209 passing in total.

## 2026-09-09 — Your backups were missing five tables, including credit note lines

You asked me to confirm the backups actually work. They run, they are real, and they were
incomplete.

**The daily snapshot is genuinely running.** Seven nightly files in storage, the newest from
yesterday evening, about 810 KB each, and the one I opened contained 944 products, 735 stock
batches, 16 invoices and 42 invoice lines. Not an empty shell.

**But it was backing up 20 of your 25 tables.** Missing: the line items of every quotation, the
line items of every credit note, both purchase-return tables, and the record of who was let off
what when an invoice is settled. Every document *header* was there, so the file was the right
shape and roughly the right size — which is exactly why nobody spotted it.

**What that would have cost you today.** Restoring yesterday's backup would have brought back your
five credit notes as empty headers: the notes exist, the items on them do not. Eight rows, gone.
The other four tables happen to be empty right now, so nothing else was at risk yet — but the
settlement feature that went live on Friday writes to one of them, so the next settlement you
recorded would have been the next thing not backed up.

**Why it happened.** The backup job was walking the list of tables the *browser* is allowed to
read. A table could therefore only get into a backup by also being published to the app's API —
so five tables that no screen reads were never in any snapshot ever taken. Those are now two
separate lists, which is what they always should have been: what the app may read, and what a
restore needs. Tonight's backup will carry all 25 tables.

**And a check so it cannot happen again quietly.** `npx tsx scripts/backup-coverage-check.ts`
opens the newest snapshot and compares every table in it against the live database. It found the
fault when I pointed it at yesterday's file, and it passes against the fixed job. There is also
now a written-down list of the two things deliberately *not* backed up — stored AI answers, and a
queue of already-sent events — so "left out" is always a decision somebody made rather than
something nobody noticed.

## 2026-09-09 — Live data check: balances and payments clean, two parts showing negative stock

Alongside the backup work, I checked the real Jai Durga Enterprises data now that you are actually
recording sales in it — seven invoices, the most recent on 3 September.

**What is correct.** All three customer balances match their invoices to the paisa: jasspal
₹7,026, Teja ₹3,186.75, kareem ₹0. The one payment recorded, RCPT-1001 for ₹13,000, is fully and
correctly applied. Every invoice line has a cost recorded against it, so profit figures work.

**What is wrong: two parts show negative stock.** STEARING COUPLING 3DX shows −1 and PIN (12400)
shows −5. Both were sold on 1 September on invoices INV-1014 and INV-1012, and neither had ever
been recorded as bought — there is no purchase for them anywhere in the system, so the sale pushed
the count below zero.

This is not corruption; it is the ERP letting you sell something you never recorded buying, which
for a trading business is often exactly what happens. The cost was taken from the part's own cost
price rather than a real purchase batch (₹250 and ₹390), so your profit figures on those two sales
are estimates rather than audited numbers, and they look sensible.

**What I need from you:** did those parts physically exist and just never get entered as a
purchase, or were they ordered in for the customer? If it is the first, recording the purchase
will put the stock right and give those sales a real cost. I have not changed anything, because
guessing at stock is worse than the wrong number sitting there where you can see it.
## 2026-09-09 — Housekeeping: one set of ageing rules instead of two

No new features here, and nothing you do changes. This is tidying that removes a way for the app
to start contradicting itself.

**The "how overdue is this money" rules existed twice** — once for the Reports screen and once
for the spreadsheet you export from it. Same four buckets, same boundaries, written out separately
with nothing keeping them in step. Change one and the exported file would quietly disagree with
the report it came from — the kind of thing nobody notices until two numbers are side by side in
front of a customer. There is now one set of rules that both use, and the spreadsheet's column
headings are built from the same list as its columns, so they cannot fall out of line either.

**A real fault fixed on the way.** Ageing was measured against your computer's local clock while
invoice dates are plain calendar dates. In India that is a five-and-a-half hour gap, so a bill
could change bucket depending on what time of day you opened the report, and one exactly 30 days
old could land on either side of the line. It is now counted in whole calendar days, so the same
bill gives the same answer whenever you look.

Also: the one remaining code warning is gone, a duplicated "is this a made-up part number" rule
now exists once instead of twice, and five helpers that were only ever used inside their own file
are no longer offered to the rest of the app.

Twelve new automated tests cover the ageing rules, including one that asks the same question in
the morning and at night and requires the same answer. 176 tests passing.

## 2026-09-05 — Settling an invoice is one step now, and tells you what you made

Reported: the settlement system is wrong, it has to be simple enough to just record, and it should
never show how much I lost — it should show how much money I made.

**Both were fair.** Settling a customer who paid less than the invoice took two jobs on two
screens: record the cash on the payments modal, then come back to the invoice and open "Settle for
less" to type the shortfall as a separate write-off. You had to do the subtraction yourself, the
only number you were ever asked for was the one you were losing, and the button said **Write It
Off**.

**Now it is one dialog and one number — the money in your hand.** Open the invoice and press
**Settle & close**. It asks "How much is <customer> paying now?", and does the rest itself:
records that cash as a real payment against the invoice, then closes whatever is left so it stops
showing as owed. If they already paid everything they were going to, leave it at 0 and it just
closes the balance, exactly as before.

**And it leads with what the sale earned.** The dialog now works out the true cost of the goods on
that invoice from the actual batches they were sold from, and shows **"You made on this sale
₹—"** as the headline, with the money received and what the goods cost underneath. The amount
settled off is still on screen — agreeing to it is the whole point, so hiding it would be hiding a
real decision — but it is a quiet line under the result, never the headline, and never the figure
you type. The confirmation reads "INV-1011 settled and closed — ₹40,000 received on this sale.
Profit on it: ₹8,000."

**What has not changed, deliberately.** Your books are untouched. The invoice still keeps the total
it was issued for, only money that actually arrived is counted as received, and the settled-off
amount is still recorded separately with its reason and its audit row. The framing changed; not
one number did.

**Two honest limits.** If the cost of any line on the invoice was never recorded, no profit figure
is shown at all rather than a flattering guess — the missing cost would otherwise be counted as
zero and the whole sale value reported as profit. And if the payment goes through but closing the
balance fails, it says so plainly, tells you the money is safe and not to enter it again, and
leaves the dialog set up to finish just the part that didn't.

## 2026-09-04 — Fixed: the same goods could be returned over and over

Reported: the sales return isn't working as planned.

**It wasn't, and it had already gone wrong on your data.** Invoice INV-1013 (kareem) carries three
identical returns — SRN-1003, SRN-1004 and SRN-1005, the same two items, ₹3,500 credited each
time. Stock was handed back three times for what was almost certainly one physical return.

**Why.** The check that stops you returning more than you sold works by remembering which line of
the invoice each return came from. Editing an invoice throws its lines away and builds new ones,
so the earlier returns were left attached to nothing and the check reset to "nothing returned
yet". The edit also wiped the reduction the return had made to the invoice total — so the return
appeared to vanish, which is presumably why it was done again. And again.

**Now: an invoice with goods returned against it can no longer be edited or deleted.** The Edit
and Delete buttons grey out and say why, and the database refuses as well, so it cannot be worked
around. This is the same rule already used for an invoice settled for less. If you genuinely need
to change one, delete the return first — a deliberate act rather than an accident.

**A second fault fixed at the same time, before it could bite.** A return on an invoice you had
settled for less would have handed the forgiven amount back to the customer as credit. Measured on
your own data and undone: settling Teja's invoice short left them owing ₹0, and returning one item
then moved their balance to **−₹3,186.75** — exactly the amount that had been written off. It now
stays ₹0. Nobody has hit this, because you have no settled-short invoices yet.

**What still needs you, and I can't answer it from here:** stock was credited back three times.
The ERP currently says 67 "plantary grari" and 28 "big pinion beraing 803149/10". If those goods
came back once, the real figures are 4 and 2 lower. Count them and tell me — correcting stock on a
guess would be worse than the bug.

## 2026-09-04 — Quotations can now be parked as drafts, like sales do

Sales got this on 1 September, after you reported that opening a draft to change it billed the
customer. Quotations never got it, and they had the same problem in a quieter form: **every
quotation you saved was finished the moment you saved it.** There was no half-way state. A quote
you were still pricing sat in the list looking exactly like one you had agreed, and the Convert
button next to it would turn it straight into a real invoice — moving stock and putting the money
on the customer's account.

Now a quotation works the way a sale does:

- **Save as Draft** parks it. Come back to it as often as you like — change parts, prices,
  discounts, the GST setting, the customer — and press **Save & Keep as Draft** each time. It stays
  a draft.
- **Confirm Quotation** is the separate, deliberate step that finishes it. Only then is it ready to
  print for the customer or turn into an invoice.
- A draft **cannot be converted.** The Convert button is greyed out on it and says why, and the
  database refuses it as well, so it can't happen by any route.
- A confirmed quotation **cannot be pushed back to a draft** — same rule as a live invoice. Change
  it, or start again.

The Status column now reads **DRAFT**, **FINAL** or **CONVERTED** in those words. One small
correction while doing this: a draft used to be labelled EXPIRED once its "valid until" date passed.
That was wrong — a draft was never given to anybody, so there is nothing to expire. Drafts now
simply read DRAFT; only a confirmed quotation can go expired.

**Nothing about the money changed.** Saving a quotation still never touches inventory or any
customer balance, whichever button you press — that only ever happens on conversion, exactly as
before. Checked against the live database and undone immediately: a quote for 2 x ₹100 plus GST at
18% saved as a draft at ₹236.00, re-saved as a draft at ₹354.00 after changing the quantity to 3,
then confirmed. Stock stayed at 300 and the customer's balance at ₹0.00 through all three saves,
and moved only when the confirmed quote was converted — stock to 297, balance to ₹354.00. Trying
to convert it while it was still a draft was refused, and so was trying to turn the confirmed one
back into a draft. You had no saved quotations at all, so nothing existing was touched.

## 2026-09-04 — New: a parts worksheet, for fixing part numbers away from the desk

Most of your part numbers are codes this app invented from the first letters of the name —
`AIR-F90`, `STI-B168`, `SP-053`. They mean nothing to a customer or a supplier. The real numbers
are stamped on the parts and printed on supplier paperwork, and nothing can work them out from
`AIR-F90`; they have to be read off the shelf.

**Inventory now has a "Parts Worksheet" button.** It downloads a spreadsheet of every part in the
company you're working in, with everything already known filled in — name, brand, category, what
it fits, stock — and the part number left blank where it needs an answer. The parts still needing
one are sorted to the top, and the button says how many that is.

Take it to the rack on a phone or a printout, fill in the **Part No** column, then bring the file
back through **Import from File → "Fill in part numbers & details"**, which already exists. Nothing
new to learn on the way back.

**It won't offer you a wrong answer.** An invented code is never pre-filled as if it were real —
the blank is the work. The old code still appears in a separate column so you can tell which row
is which, and that column is named so the importer can never read it back in.

**Where it can already answer for you, it does.** Eight of your parts have the real number typed
into the *name* — "rear hub bearing 37425-625", "small pinion beraing 89449/10", "GBP-600, GREASE
BUCKET 6KG DURELO". Those come pre-filled. It is deliberately careful not to mistake a size or a
year for a part number, so "mak hydraulic oil 26l", "jcb engine oil 15l" and "air filter jcb 2012"
are all left blank rather than guessed at.

Sixteen new automated tests, built from your real part names, including the ones that check a
weight or a year is never offered as a part number.

## 2026-09-04 — Corrected: it isn't your whole Google account that's out

Yesterday's message said *"Google's AI has no free usage left on this account."* I measured it
again today against your own key, and that is no longer true — it was too broad:

    ordinary AI request            works        (200)
    web + image search             out of free  (429)
    catalog photo generation       out of free  (429)

Your general allowance reset overnight. **Searching the web and making pictures did not** — they
carry their own, much smaller free limits, and those are what keep running out.

That matters because the old wording implied every AI feature was dead when in fact the rest of
the app — daily briefing, report summaries, invoice scanning, reorder suggestions — was working
normally the whole time. It sent you looking for a fault that wasn't there.

The message now names the exact thing that ran out, says plainly that the rest of your AI is
unaffected, and stops claiming the account is empty.

**The practical position, honestly:** these two features will keep running out on the free tier —
the allowance is small and resets slowly. There is no backup service for them, because nothing
else searches the web or draws pictures. They become reliable only with billing enabled on the
Google AI account, which is yours to switch on.

For catalog photos in the meantime, the "Choose Product Photo" upload on that same screen has
always worked and needs no AI at all.

## 2026-09-03 — "What does it fit?" is now something you can actually search

The compatibility field — which machine a part fits — had two problems that made it not worth
filling in.

**It wasn't searched at all.** Recording that a filter fits a JCB 3DX BS4 only pays off if, when a
JCB 3DX BS4 turns up, typing "3DX" finds it. It didn't. Now it does.

**And the same machine was written several ways.** Of the nine parts that had it filled in, four
were the same machine spelled differently — "N/m bs4", "N/M bs4", "JCB N/M (bs4)", "Jcb BS4 & 5 in
n/m". A plain search would find one and miss three.

Searching now ignores punctuation and spacing on codes and machine models, so **"BS4" finds all
four**, and so do "bs 4" and "bs-4". The same fix means a part number typed "331-34392" now finds
"331/34392", which it never used to.

**The field now suggests the spellings you already use**, commonest first, when you fill it in.
Picking one instead of retyping it is what stops the same machine becoming four different things.
It's still free text — you can type anything.

**And supplier documents are now read for it.** If a price list has an Application / Model /
Suitable For column, or a heading like "JCB 3DX" above a block of rows, the scanner picks it up and
the bulk fill-in tool offers it. It is told never to guess from the part name — only to copy what
is actually printed.

Thirteen new automated tests, built from your nine real values, including the one that matters:
one search for "BS4" reaches every way you have spelled it.

## 2026-09-03 — Fill in real part numbers from a supplier document, in bulk

Your part numbers are mostly ones this app invented. Of 944 parts: **447 have none at all**, and
**406 carry a made-up code** like AIR-F90 or STI-B168, built from the first letters of the name.
Only 4 have a genuine manufacturer number.

Nothing can turn AIR-F90 into a real part number — that code holds no information about the
manufacturer's. The real numbers exist on the parts themselves and on supplier paperwork, so this
reads them off the paperwork, many at a time.

**New in Inventory → Import from File: "Fill in part numbers & details".** Photograph a supplier
invoice or price list (or upload a spreadsheet), and it matches each line to the part you already
stock and fills in the real part number, OEM number, HSN code, brand and category.

**It cannot touch stock, cost or selling price.** This changes what a part is *called*, never how
many you have or what they are worth. There is an automated test that fails if a price or stock
field ever creeps into it.

Three rules keep it safe:

- **A blank detail is filled in** — ticked by default, nothing to lose.
- **A made-up code is offered for replacement**, shown as `AIR-F90 → 32/925994`, so it is a
  decision rather than a surprise. You can untick any single one.
- **A real number you already have is never overwritten** on a document's say-so. If the document
  disagrees, it says so and leaves yours alone. Same for a brand or category that disagrees.

Rows matching two parts, or two rows matching the same part, are left alone and reported rather
than guessed at.

**Also: made-up codes now say so.** In the Inventory list they show as `AIR-F90 (internal)`, and
parts with none show "no part number" instead of an empty space. Those codes look exactly like
real ones — if someone read one out to a customer or supplier it would mean nothing to them, and
could cost an order.

**The good news on scale:** of your 944 parts, only **46** have ever actually been bought or sold,
and **38** of those need a real number. That is the job — not 944.

Sixteen new automated tests, including ones built from your real codes: it recognises every
invented shape in your data, and never mistakes a genuine number like 331/34392 or P00-12400 for
one.

## 2026-09-03 — The AI work is now shared out, instead of stacked on one service

Asked for: do the keys work together, or take turns?

They didn't take turns — and that was the problem. Whichever service was first in the list got
every single request and burned through its own free allowance, while the other two sat untouched.
That is how Google ran dry and left Groq carrying the whole app.

The heavy jobs — daily briefing, report summaries, forecasts, insights, reorder suggestions — now
start with a different service each time, so all three free allowances get used roughly evenly
instead of one being drained. Three times as much headroom before anything runs out.

**Nothing about reliability changes.** Only the starting point moves; the full chain is still
behind it. If the one that goes first can't answer, the next is asked exactly as before.

**Quick asks are left alone on purpose** — drafting a reminder, suggesting part details,
categorising an expense. You're watching those happen, they cost almost nothing, so they still go
to the fastest service first rather than being spread around.

One consequence worth knowing: the same question asked twice may now be answered by different
services, so the wording can differ slightly between runs. The facts come from your own data
either way.

Also fixed: the "no AI is set up" message still named only two services and now names all three.

Nine new automated tests, including one that runs three thousand requests and checks no service
takes more than its share.

## 2026-09-03 — Added a third AI service, so one running dry can't stop everything

Yesterday Google ran out of free usage and Groq was left carrying every AI feature in the app on
its own. That worked — but it meant one more outage away from nothing working at all.

Cerebras is now wired in as a third option, behind the other two. It is only asked when both
Google and Groq have failed, so day to day nothing changes; it exists so that "both are down" stops
being the end of the line.

**It is deliberately never sent your invoice photos.** Cerebras' free models read text only, so
document scanning stays with Google and Groq — the app knows this and skips Cerebras for anything
with a photo attached, rather than sending it something it would refuse.

Free tier, no card, US-hosted, and it runs the same model Groq already uses, so an answer reads
the same whichever service produced it.

**Still not fixed by this:** Reference Search and the catalog photo generator. Those need Google
specifically — one searches the web and images, the other draws pictures, and no text service can
stand in. They come back when Google's allowance resets or billing is switched on.

Seven new automated tests, including one that proves an invoice photo can never be routed to a
service that cannot read it.

## 2026-09-02 — Fixed: an AI failure hidden behind "the ERP ran into a problem"

Reported: Reference Search showing *"The ERP ran into a problem and could not finish that."*

**Nothing is broken in the ERP.** Google's AI has run out of free usage on your account. I
reproduced it against your own key: every request comes back "you exceeded your current quota",
on every model, not just this feature.

The bug is that the app hid that from you. The message it needed was already written — *"the AI
service has hit its usage limit"* — but it was being sent back labelled as an unexpected ERP fault,
and the app deliberately replaces the wording of an unexpected fault with one calm generic
sentence. So the only useful detail was thrown away, and the sentence you got pointed at the wrong
thing entirely.

Reference Search and the catalog photo generator now say what actually happened, in words you can
act on:

- **out of free usage** — says so, and that it works again when the allowance resets or once
  billing is enabled on the Google AI account
- **key rejected** — says the key needs checking, rather than blaming the ERP
- **Google's AI overloaded** — says to try again in a few minutes
- **request refused** — suggests rewording the part name or picking the photo yourself

A genuine unexplained fault still shows the calm generic sentence, because there it is the honest
thing to say.

**Worth knowing:** these two features can only use Google's AI — the search and photo work needs
it specifically — so they have no backup service to fall back on. Anything else in the app that
can use the backup provider is unaffected.

Nine automated tests cover this, including one built from the exact error your account returned.

## 2026-09-02 — Tidied: settling an invoice moved into the invoice window

Reported: the customer settlement button wasn't looking good — could it be merged into something.

It had been given its own icon in the Sales table, which pushed that Actions column to six small
buttons side by side. Too many to read at a glance, and the wrong place for the decision anyway.

Settling now lives inside the invoice's own View window (the eye icon), as a **Settle for less**
button at the bottom left — right under the Total, Paid and Balance figures you need in order to
make the call. The Sales row is back to five icons.

Nothing about how it works changed: the same window opens, the same amount and reason, the same
rules. The tick box inside Receive Payment is untouched, so a customer handing over less than they
owe can still be settled in one step while you record what they did pay.

## 2026-09-02 — New: Everyday Activity on the Dashboard

Asked for: something like the activity grid in that screenshot, showing everyday activity.

Added to the Dashboard, above Recent Activity: one small square per day, shaded by how much you
did, plus the figures that go with it — days with activity, your current run of working days, your
longest run ever, your busiest single day, and the total records on file. Hover any square to see
that day.

Every square counts real records — invoices, purchases, expenses and quotations — on the date
written on each one. Parked drafts are left out; a sale you haven't confirmed isn't a day's
trading.

**Two things in that screenshot are deliberately missing.**

*Peak hour* is not there, and won't be, because this system doesn't know it. A sale carries a date,
never a clock time. The nearest thing in the database is when a record was typed in — and that is
badly misleading: 675 of your opening-stock entries all landed in one late-night hour because that
is when the stock was bulk-loaded, not because 11 PM is when you trade. A "peak hour" drawn from
that would look convincing and be false, so the card says plainly why it isn't shown.

*Six months of squares* is also gone. Your records start on 30 July, so a fixed six-month grid
would show four blank months that read as quiet days when the truth is the books don't go back
that far. The grid now reaches back to your oldest record and no further — eight weeks today,
growing on its own to a six-month maximum as you keep using it.

Right now it shows 10 days with activity, a longest run of 4 days, and 1 September as your busiest
day with 7 records.

Eighteen automated tests cover the counting, the streaks, and the awkward cases — a run that
reaches yesterday is shown as still alive rather than broken, since the day isn't over.

## 2026-09-02 — Closed a side door into the database

Nothing was broken and nothing was stolen. This is a lock that should have been on a door that
was already bolted shut another way.

The app talks to the database through a set of named operations — "save this invoice", "record
this expense", "adjust this stock". Fifteen of those, including the main *save a sales invoice*
one, were left open in a way that let anyone on the internet **call** them without signing in,
using the public key that the shop website has to publish in its own pages.

**They could call them, but they could not achieve anything.** Each one ran with the caller's own
permissions, and the tables themselves refused every read and write from an unknown visitor. That
was checked directly rather than assumed: an attempt to insert an invoice as an anonymous visitor
was rejected by the database, and an anonymous visitor could see zero invoices. So no invoice
could have been forged, no stock moved, no balance changed.

What was wrong was that a *single* protection was doing all the work. If any one table ever had
that protection switched off or loosened by mistake, there was nothing behind it. Now there are
two independent locks instead of one, which is how the newer operations in the app were already
set up — this brings the older ones in line with them.

The sweep also turned up leftovers nobody knew were there: three old unused versions of *save a
purchase* and two of *receive purchase stock*, still callable, plus a helper that exists in no
project file at all. All are now closed off too.

**The same was then done for the data tables themselves.** Eighteen of them — invoices, customers,
products, suppliers, stock, expenses, purchase orders and the rest — were also still listed as
readable and writable by an anonymous visitor on paper, again with the table's own protection
being the only thing actually refusing them. Those listings are now removed too. The difference is
visible from outside: asking the database for your invoices without signing in used to be turned
away by the protection layer, and is now turned away one step earlier, for not being allowed to
ask at all.

The shop website is unaffected — the one operation and the one table it depends on were
deliberately left alone, and the catalogue was confirmed afterwards still returning all five
published parts. Saving invoices in the ERP is unaffected: the app signs in with a privileged key
that keeps full access, confirmed by running the invoice-saving operation through that key and
undoing it immediately.

Two things were found and deliberately **not** changed, because they need a decision first: a set
of twenty older `erp_` tables that appear to be built for a different kind of sign-in, and six
unused tables left over from the template this project started from. Neither is referenced
anywhere in the app.

Recorded in `scripts/lock-down-jde-function-grants.sql` and
`scripts/revoke-leftover-anon-table-grants.sql`.

## 2026-09-02 — Fixed: the daily backup had not run once since the site went online

Your live data was never in danger — Supabase holds the real thing, and nothing here touches it.
What had stopped working was the spare copy.

**What was wrong.** The app tried to save each day's snapshot into a folder on the machine it was
running on. That was right when the ERP ran from a computer in the office, but the live site does
not work that way — it has no folder of its own to write to, and keeps nothing between one visit
and the next. So every attempt failed the moment it started, about once an hour, filling the server
log with the same error each time. There had been no snapshot at all since the app moved to
erp.jd-enterprise.com.

**Where backups go now.** Into a private storage area inside your own Supabase account, next to
where the website catalogue photos already live. Private, not public: checked directly, the file
cannot be opened by anyone who hasn't gone through the ERP signed in as owner.

**When they happen now.** Once a night, run by the same real scheduler that already handles the
nightly platform sync, instead of by the app noticing the time while somebody happens to have it
open — which is the part that could never have worked on a live site. Snapshots older than 7 days
are still cleared out automatically.

**You can now download a backup.** When these files sat on a hard drive you could always go and
find one; now that they're in the cloud, each row in Settings → Data Backups has a Download button
that saves it to your computer. Worth doing occasionally — a copy on your own machine is the only
one that would survive losing the Supabase account itself.

**Also fixed while in there:**

- **The snapshot was close to silently losing data.** It asked for every row of every table in one
  go, and Supabase quietly stops answering at 1,000 rows. Your parts list is already past 900.
  A few dozen more parts and every backup would have been cut short while still looking complete.
  It now reads everything in batches, however large a table gets. Checked row for row against the
  live database afterwards: every table matches exactly.
- **Any member of staff could have downloaded all of your data.** The Settings screen was owner-only,
  but the web address behind it wasn't — anyone with a working login could have pulled a full copy
  of every company's records straight from it. Now owner-only, matching the screen.
- **A backup now takes 4 seconds instead of 14**, because it reads all the tables at the same time
  rather than one after another. Beyond being quicker, it means the snapshot is taken across a
  narrower moment, so a sale recorded midway through is less likely to be caught half in, half out.
- **The repeating error in the server log is gone**, because the thing producing it no longer exists.
- **The desktop version's local backup folder was removed**, since you confirmed everyone works from
  the website now. One place backups live, one way they're made.

**Nothing to set up.** The nightly backup is protected by the same `CRON_SECRET` already in use for
the platform sync, so if that one is running, this one will too.

## 2026-09-01 — When a customer settles by paying less

Reported: sometimes a customer settles their payment by giving a lesser amount.

There was nowhere for that to go. If a customer owed ₹41,356.75 and handed over ₹40,000 with
"that's settled", the ₹1,356.75 stayed on the books forever — the invoice never closed, the
customer kept appearing in your collection queue, and your receivables total counted money nobody
was ever going to pay.

**Two places now handle it.**

When you record the payment, each open invoice has a *Settle for less* tick box showing exactly
what would be left over — tick it and that remainder is forgiven as part of the same action.

And any invoice with money still owing has a new button in Sales (the hand-with-coins icon) for
settling one after the fact, with a box for why — "rounded off in cash", "agreed discount for late
delivery". Useful for the ones already sitting open.

**What it deliberately does not do is pretend the money arrived.** The easy way to build this
would have been to add the shortfall to the invoice's "paid" figure. Everything would close
neatly — and every takings figure, report and AI summary in the app would then be quietly
overstated by money you never received. So the invoice keeps the total it was issued for, "paid"
keeps meaning cash that actually came in, and what you let go is recorded separately and labelled
"written off" wherever it appears. The customer stops owing it; your takings stay honest.

Every screen that showed what a customer owes now understands settled invoices — the Sales list,
the invoice page, the customer collection queue, the Dashboard's unpaid-bills warning, the
receivables report and its ageing table, the exported spreadsheet, and the AI daily briefing.

A settled invoice can no longer be edited or deleted, and says so — its amounts are fixed once you
have agreed the account is closed.

Checked against the live database with real invoices and undone immediately: writing off part of a
balance, then the rest; trying to write off a rupee more than is owed, a zero, a negative, another
company's invoice, and a second settlement on an already-closed invoice — the first two accepted
with the customer's balance moving by exactly the right amount and the paid figure untouched at
₹40,000 throughout, the rest refused with a plain message. Twelve new automated tests cover the
arithmetic.

## 2026-09-01 — Supplier payments, and showing what a scan actually read

Reported: the HSN code isn't being extracted from the invoice, and there's no way to say whether
the supplier has been paid.

**The HSN code was being read — you just couldn't see it.** Checked against your own data: the
part from that KRISHNA HYDRAULICS invoice was created with part number 331/34392, HSN 84129090 and
brand JCB, all read off the photo. None of it appeared on the review screen, so there was no way
to tell it had worked, and no way to type it in on the occasions it doesn't.

The review screen now shows all four — part no, HSN, OEM no and brand — under each item, and each
one can be edited before you save. Correcting a part number there can also turn a "new part" into
a match against something you already stock.

**Payment to the supplier is now asked when you record a purchase from a file.** It never was: the
dialog silently recorded every scanned invoice as unpaid credit, which added the whole amount to
that supplier's balance even if you had paid on the spot. It now has the same Paid in Full /
Partially Paid / Unpaid choice the manual purchase form has, with the balance shown before you
commit.

**And any purchase can now be paid afterwards.** Each order with money still owing has a Record
Payment button. Until now the only payment control was on the Suppliers screen and it worked on
the supplier as a whole — it spread your money across their oldest unpaid orders automatically,
with no way to settle one particular invoice.

The order's paid amount and what you owe that supplier now move together, in one step that either
fully happens or doesn't happen at all. The old Suppliers-screen route updated each order and then
the balance in separate calls, so an interruption partway could leave orders marked paid against a
balance that was never reduced. It also refuses, with a plain message, to accept more than the
order still owes, an amount of zero, or a second payment on something already settled.

Checked against the live database with real orders and undone immediately: a part payment, a full
payment, an over-payment, a zero, a negative, another company's order, and a double payment — the
first two accepted with both numbers correct, the rest refused.

**One thing to correct yourself:** PO-1009 (KRISHNA HYDRAULICS, ₹4,440.70) was recorded before
this, so it is filed as unpaid. If you have paid it, use Record Payment on that row.

## 2026-09-01 — Fixed: returns were crediting customers too much

Reported: the return isn't fully wired.

Correct, and it was my omission. When per-item discounts and the GST inclusive/exclusive choice
were added to invoices, credit notes were not updated to match — so a return calculated the credit
the old way and **gave the customer back more than they ever paid**. Two separate ways:

- **A part sold at a discount was credited at full price.** Your invoices use this — an item at
  ₹7,170 discounted to ₹6,094.50 would have been credited the full ₹7,170.
- **On a GST-included invoice the tax was added a second time**, on top of an amount that already
  contained it.

Both now credit exactly what was charged:

                            invoice total   credited BEFORE   credited NOW
    GST extra (18%)              2,124.00         2,360.00       2,124.00
    GST included (18%)           1,800.00         2,360.00       1,800.00

Returning an entire invoice now leaves exactly zero owing, whichever way it was priced. Checked
against the live database with both kinds of invoice and undone immediately.

**Part-returns are right too.** Returning 2 of 5 credits two units at the discounted rate, not the
list rate.

**The confirmation screen was showing the same wrong figure**, so you would have approved a number
that was never going to be the credit. It now shows what each line was actually charged — and says
"discounted from ₹7,170" where a line carried a discount — and the note underneath explains that
the invoice's own discount and GST are applied on top, mentioning when GST comes out of the amount
rather than being added to it.

Nothing already recorded was altered. Existing credit notes keep the figures they were issued with;
this changes what happens from now on.

## 2026-09-01 — Fixed: a backup-AI hiccup showing you a raw error instead of just working

Reported: "Groq 400: Failed to validate JSON. Please adjust your prompt."

Two things were wrong, and the second is the one that actually reached you.

**The backup AI service occasionally garbles its answer.** When reading a photo, it was being asked
for JSON by *describing* the required shape in the instructions and hoping for the best, rather than
being told the shape formally — which the service does support, and which stops it producing a bad
answer in the first place. It now gets the shape properly. (Tested directly: it reads the same
photo correctly either way, but only the formal method makes a bad answer impossible rather than
unlikely.)

**And when it did garble one, everything stopped instead of falling back.** This is the real fault.
The app treats that kind of refusal as "we asked for something impossible" — which is a sensible
rule, because a genuinely malformed request fails the same way everywhere, so trying a second
service would just waste time. But a garbled *answer* is not a malformed request. It says nothing
about whether Google's AI could do the job — and it could, easily. So the app gave up and showed
you the backup service's raw complaint while a perfectly good alternative sat untried.

Now that specific refusal is treated as "this service failed at this task", which means the next one
is asked and you simply get your result. A genuinely malformed request still stops immediately, as
before — that rule was right, it was just being applied to the wrong thing.

Covered by five new automated tests, including one that fails a provider exactly the way this
happened and checks the answer still comes back from the next one.

**If you see a raw error naming an AI service again, tell me** — you should never see one. Every one
of these is either something that should have failed over quietly, or something worth explaining in
plain words. Being shown the machinery is a bug in itself.

## 2026-09-01 — Inventory now reads a photo of a parts list

Reported by dropping a WhatsApp photo onto Inventory and being told to go and use Purchases instead.

That was a poor answer. Purchases reads a *supplier invoice* and records a purchase — it is not
where you go to get a parts list into Inventory. So Inventory now reads photos and PDFs itself.

**Drop a photo of a parts list, a stock sheet, a supplier's price list or a page from a register,
and it reads it.** What comes back goes into exactly the same preview you already get from a
spreadsheet: the list of rows, what will happen to each one, tick boxes to choose, and the same
choice between updating the cost of parts you already have and adding new ones. Nothing is saved
until you press the button.

Tested on a deliberately awkward photo — camera noise, uneven lighting, an off-white page — of a
four-row stock list. It read every row correctly: item code, description, brand, quantity and rate.
Matched against your real inventory, three were recognised as parts you already stock (offered as
cost updates) and the fourth as genuinely new. It worked out on its own which column was the cost
and which identified the part.

This is a different job from the invoice scan and is read differently. A price list often has no
supplier, no date and no totals — it is a list of parts, and the useful columns are the ones
Inventory actually keeps: code, name, brand, category, HSN, quantity, cost, selling price, MRP. It
is told to leave anything blank that the page does not actually show, rather than carrying a value
across from the row above.

Practical notes:

- **Photos are shrunk in your browser before being sent**, the same as the invoice scan, because a
  phone photo is otherwise too large to reach the app at all.
- **A PDF over 4MB is refused with a reason**, since a PDF cannot be shrunk that way — save it
  smaller or photograph the page.
- **If nothing readable is found**, it says so and suggests getting the whole page in frame and in
  focus, rather than silently doing nothing.
- Reading a photo takes a few seconds longer than a spreadsheet — it is doing real work.

## 2026-09-01 — Fixed: your file not appearing in the upload box, and drag-and-drop in Inventory

Reported: trying to upload a document, and it doesn't come up.

Your file was almost certainly there — greyed out and unselectable. The upload box was only willing
to show three kinds of spreadsheet (`.csv`, `.xls`, `.xlsx`), so anything else looked like it did
not exist. The most common one to hit is `.xlsm`: Excel switches a workbook to that the moment it
contains a macro, and nothing about the data changes.

**The app could always read far more than it offered to.** Tested by making one file of each kind
and putting it through the real importer — all ten read perfectly, columns and all:

    .csv  .xls  .xlsx  .xlsm  .xlsb  .ods  .fods  .txt  .tsv  .dif

The upload box now offers exactly that list, and the list is generated from the same place the
importer checks against, so the two can never drift apart again.

**And you can now drag a file straight onto the Inventory page.** Anywhere on it — no need to find
the button. The screen shows a "Drop the file to import" panel while you are dragging, and letting
go opens the same preview you get from the button, so you still choose whether it updates costs or
adds new parts, and still see exactly what will change before anything is saved.

Two details that make it behave properly rather than just work:

- **Dropping slightly off-target no longer loses your place.** Without this, letting go over the
  side menu makes the browser abandon the app and open the raw file. A near miss now simply does
  nothing.
- **Dropping something it genuinely can't read says so, and says what to do.** A PDF or a photo of
  a supplier invoice is pointed at Purchases → Import, which is the screen that reads those.

Verified with 12 new automated tests (55 in total) covering every offered format end to end, plus
odd filenames — capital letters in the extension, dots and spaces in the name, and a `report.xlsx.pdf`
that must still be refused. The drag-and-drop itself needs a signed-in browser to click through, so
that part is worth a quick try at your end.

## 2026-09-01 — Quotations get per-item discounts and the GST inclusive/exclusive choice too

Asked for: the same treatment the sales invoice just had.

Quotations now work exactly like sales invoices do:

- **Every quoted line has its own Disc % box**, showing that line's amount underneath — and the
  original beside it when a discount is applied.
- **The same two GST buttons beside the rate** — *GST extra* (added on top of the rates you quote)
  and *GST included* (the rates already contain the tax) — with a line underneath saying which one
  you are on.
- **The totals show the working**: item discounts, subtotal, whole-quote discount, the real taxable
  value, GST, and the quotation total.
- **Reopening a quotation brings it all back**, and the printed quotation shows a Discount column
  and the correct tax split — both appearing only when the quotation actually uses them, so
  anything already saved prints unchanged.

**Converting a quotation into an invoice carries all of it across.** That mattered more than it
sounds: without it, a quote priced with GST included would have become an invoice priced with GST
extra — the customer's total would have looked identical while the tax printed on the invoice was
wrong.

**A difference worth knowing about, behind the scenes.** Unlike a sales invoice, a quotation's
totals are recalculated by the database itself and the save is refused if the figures don't match
its lines to the paisa. That check is a good thing — it is why a quotation can never quietly
disagree with its own line items — but it meant the calculation had to be taught both new ideas in
lockstep, and rounded in exactly the same order in both places, or every discounted quotation would
have been rejected. Both sides now round line by line, then total by total.

Checked end to end against the live database and undone immediately: a quotation of 2 x ₹1,000 with
10% off that line plus 1 x ₹500, a 5% whole-quote discount, priced GST-included at 18%, stored a
subtotal of ₹2,300.00, discount ₹115.00, GST ₹333.31 and a total of ₹2,185.00 — then converting it
produced an invoice carrying both the line discounts and the GST-included setting. A quotation saved
the old way, with neither of the new fields, produced exactly the figures it always did.

There are no saved quotations yet, so nothing existing was affected either way.

## 2026-09-01 — Fixed: editing a draft forced you to turn it into a real invoice

Reported: opening a draft to change it bills it as a final invoice; it should stay a draft until
you decide otherwise.

That was exactly what happened. Once a draft was reopened, the only way out of the dialog other
than Cancel was **Confirm Invoice** — so any change you wanted to make came bundled with billing
the customer. The code had assumed a saved sale was either a draft you were confirming or a live
invoice you were correcting, and simply didn't allow for the obvious third case: a draft you are
still working on.

Reopening a draft now offers **Save & Keep as Draft** alongside Confirm Invoice. Use it as often
as you like — change lines, prices, discounts, the GST setting, the customer — and the sale stays
parked. Nothing is billed until you press Confirm Invoice, which behaves exactly as it did before.

The footer now also spells this out while a draft is open, since it otherwise describes what
happens on confirmation: the "stays outstanding on their account" line is followed by a note that
saving it as a draft changes nothing on any account.

**What stays reserved and what doesn't:** saving a draft again re-reserves stock to match whatever
the draft now says — increase a quantity from 2 to 3 and the reservation follows — but it still
puts nothing on the customer's account. Checked against the live database and undone immediately:
parking a draft, editing and re-saving it as a draft, then confirming it. The customer's balance
stayed at zero through both draft saves and only moved when it was confirmed; stock went 9 to 7 to
6 as the quantity changed, and the draft kept a single set of lines rather than accumulating
copies.

A live invoice deliberately cannot be turned back into a draft. It has already been billed and is
already on someone's account, so parking it would quietly erase a real debt — correct it or delete
it instead.

## 2026-09-01 — New: bill with GST included in the price, or added on top

Asked for: GST should work both inclusive and exclusive.

Until now every sale assumed the rates you typed were **before** GST, and the tax was added on top.
A lot of counter trade works the other way round — the price you quote is the price the customer
pays, with the tax already inside it — and there was no way to record that.

There are now two buttons beside the GST rate:

- **GST extra** — the rates you type are before tax, and GST is added on top. This is what the app
  has always done, and it stays the default, so nothing changes unless you choose otherwise.
- **GST included** — the rates you type are what the customer pays. The tax is taken out of them,
  and the total is exactly the figure you typed.

A line under the buttons always states in words which one you are on, because that is the part that
is easy to get wrong. Switching between them never alters a single number you typed — it only
changes how those numbers are read.

The same sale, priced both ways at 18%:

                          GST extra      GST included
    Amount after discounts  2,185.00         2,185.00
    Taxable value           2,185.00         1,851.69
    GST (18%)                 393.30           333.31
    Total Payable           2,578.30         2,185.00

Either way, taxable value plus GST comes back to the total exactly.

The choice is saved with the invoice, so reopening it later brings it back, and the printed invoice
shows the correct split — with "included in the prices above" written next to the GST line when
that is what happened, so a customer is never left wondering whether tax was added twice.

**Two related fixes:**

- **Reopening an invoice to edit it used to reset GST to 18%**, whatever the invoice was actually
  saved at. A sale billed at 5% silently became an 18% one the moment you opened it. It now comes
  back at the rate it was saved with. (Invoices old enough to have no rate recorded still fall back
  to 18%, since there is nothing else to go on.)
- **The printed invoice worked its GST out backwards** from the total. That is only correct when
  tax was added on top, and would have shown zero tax on a GST-included invoice. It now uses the
  tax figure the sale actually recorded, keeping the old calculation only for invoices saved before
  that figure was stored — all of which were priced GST-extra.

Every existing invoice is untouched: all 10 read as GST-extra, which is how they were genuinely
priced, and they print exactly as before.

## 2026-08-30 — New: discount individual items on a sale, not just the whole bill

Reported: the discount applies to the entire invoice value, but it should be possible to discount
particular items.

An invoice could only carry one discount percentage applied to everything on it. That cannot say
"10% off the filters, full price on the pump", which is an ordinary thing to want — a customer
negotiates on one line, not on the bill.

**Every line on a sale now has its own Disc % box**, sitting between Rate and Amount where a
discount is read on paper. Type a percentage and that line's amount drops immediately, with the
original price shown struck through above it so the reduction is visible on the line itself rather
than only in the totals.

The invoice totals now show the work:

    Gross amount                     2,500.00
    Item discounts                    -200.00
    Subtotal after item discounts    2,300.00
    Whole-invoice discount (5%)       -115.00
    Taxable value                    2,185.00
    GST (18%)                          393.30
    Total Payable                    2,578.30

**The whole-invoice discount has not gone away** — it is still there, renamed so the two are not
confused, and it now applies on top of any per-item discounts. Leave it at 0 to discount items
only. The order matters and is fixed: each line is discounted first, then the whole-invoice
discount comes off what remains, and GST is charged on that. Doing it the other way round would
change the tax.

The lines above only appear when you actually use item discounts, so an invoice without them looks
and reads exactly as it always has.

**On the printed invoice**, a Discount column appears showing the percentage and the rupees off
each line, and the summary gains an "Item discounts" line — but only when the invoice uses them, so
existing invoices print unchanged. Reopening a sale to edit it brings each line's discount back
with it.

Sales returns and credit notes needed no change and are already correct: they work from the amount
actually charged for a line, which is now the discounted amount.

Every existing invoice is untouched — all 17 recorded line items read as "no item discount", and
their whole-invoice discounts behave exactly as before. Checked by saving a real invoice through
the live database and undoing it immediately: a 10%-off line of 2 x 1,000 stored 1,800 against a
2,000 gross, and the invoice total matched the arithmetic to the paisa.

## 2026-08-30 — One Import button again, and it now previews everything before saving

The cost-price update arrived as a second button sitting next to Import from File, which was one
button too many — both take a spreadsheet, and having to know which one to press before seeing
what is in the file is backwards. There is one **Import from File** button again.

**It reads your file once and works out what you probably want.** If most rows are parts you
already stock, it opens on "update cost prices". If most are unfamiliar, it opens on "add as new
parts". Either way it is only a suggestion — there are two buttons at the top of the dialog and you
can switch between them freely, with the preview following instantly. Nothing is written until you
press Apply.

Checked against your real inventory statement, which contains 229 rows: opened on your active
company it proposes updating costs (226 of the 229 are parts you already have), and on the company
that has almost none of them it proposes adding them as new parts instead.

**Adding parts now gets the same preview and the same tick boxes.** This is the bigger change.
Importing used to write everything in the file straight into your inventory the moment you picked
it — no list, no confirmation, and no check for parts you already had. On the file above that would
have created a second copy of 226 parts you already stock. Now you see every row before anything
happens, and **any row matching a part you already have starts unticked**, with the existing part
named next to it. You can still tick it deliberately if you really do want a second entry.

Both jobs work the same way once you are in the dialog: a list of every row, what will happen to
it, tick boxes to choose which ones, a tick-all box in the header, and a button that counts what is
actually selected.

## 2026-08-30 — New: update cost prices in bulk from a spreadsheet

Asked for: a spreadsheet holds the cost of each product, and only that column should be used.

Until now the Inventory import could only **add** parts, never update them — so uploading a price
list would have created a second copy of every part rather than repricing the ones you have. There
is now an **Update Costs from File** button next to Import, which does one thing only: change the
cost price of parts you already have.

**You choose which column holds the cost.** The first version tried to work it out from the column
heading and failed on your actual file — your cost column is headed "unite price", which no list of
expected names would ever contain, while two columns that *do* say "cost" ("ordering cost",
"holding cost") are stock-control figures, not what a part costs to buy. Guessing wrong here would
overwrite every price in the business, so the app now proposes a column and you confirm it. On your
file it proposes the right one on its own — "unite price", showing its first values (19200, 650,
8277) so you can check at a glance — and "Item code" for identifying the part. Both are dropdowns
you can change, and the preview updates instantly when you do.

**Nothing is saved until you have seen exactly what will change.** The preview lists every row: the
part it matched, the cost now, the new cost, and what will happen. Anything the file couldn't do is
listed first, because that is the part worth reading:

- **Not found** — no such part in this company. Skipped; never created as a new part.
- **Unclear** — the row matches more than one part, or two rows give different costs for the same
  part. Left alone rather than guessed at.
- **Already correct** — matched, but the cost in the file is the one already stored.

**And you choose which ones to apply.** Every row that would change has a tick box, all ticked to
begin with, plus a tick-all box in the header to clear them and pick out just the few you want. The
button counts what is actually selected ("Apply 12 cost update(s)"), unticked rows dim so you can
see at a glance what is being left out, and nothing you haven't ticked is touched. Rows that can't
be applied — not found, unclear, already correct — have no tick box at all, so there is never a
box that does nothing.

If most rows don't match, it now says so directly and asks whether you're on the right company —
because the usual cause is a price list belonging to a different company, not a bad file.

Details that matter:

- **Only the cost price changes.** Stock, selling price, MRP, location, name — all untouched.
- **It also corrects the purchase-batch cost**, the same as editing a part by hand does. That is
  what makes the new figure actually appear in Stock Value, and it is how you would fix the ₹0
  entries in bulk.
- **Your part numbers don't have to match exactly.** "JCB-H49", "jcb h49" and "JCBH49" are all read
  as the same part. If a row has no part number it falls back to the OEM number, then the name.
- **A price it can't read is never turned into ₹0.** Blank cells, "call for price", "N/A", and zero
  or negative values are reported as skipped and left alone.
- **Rupee signs and commas are fine**; a title row above your headings is fine; and the blank
  trailing columns a spreadsheet export leaves behind are hidden from the picker.
- If something fails partway through, you are told how many were updated before it stopped, and
  re-uploading the same file safely retries the rest.

Checked with 25 automated tests, several written directly against your real file's layout, plus a
dry run of the actual file against the live database: 229 rows read, the right columns chosen
automatically, and 228 of them matched to parts ready to update — with nothing written.

## 2026-08-26 — Draft an offer for a customer, worded to suit their segment

There's now a tag button beside each customer on the Customers page. It opens a small dialog that
shows their grade, reminds you what kind of offer suits that group, and drafts the message.

**You decide the offer; the app only writes it.** You type the terms — "5% off on orders above
₹20,000 through September", or "free delivery on the next order" — and it words them for that
particular customer. This is deliberate: an offer is a promise you have to honour once you send it,
so nothing you haven't written yourself will ever be promised. Give it something vague like "a small
discount" and the message stays vague rather than inventing a number for you.

**Your grades stay private.** The message never tells a customer they're Silver, or a Bargainer, or
that they're classified at all. The grade only decides the angle — a top customer is thanked and
offered priority, a discount-driven one is pointed at bundles rather than a deeper price cut, one
who's gone quiet is invited back warmly without any "we haven't seen you since February".

Every draft lands in an editable box for you to change before sending, and Copy puts it on your
clipboard for WhatsApp.

Works for any customer, including ungraded new ones — an opening offer to a new customer is often
exactly the point.

## 2026-08-26 — A sale on credit now has to name a customer

Cash sales are unchanged — pick nothing, it bills to the counter, and it stays as fast as it was.

But a sale that **isn't fully paid** now needs a named customer before it can be saved. Money owed by
"Walk-in Customer" can never be chased, never appears on anyone's ledger, and never counts towards
anyone's buying history. The existing **+ New** button beside the customer box adds one without
leaving the sale, so it costs a few seconds on the sales that actually need it.

You're told at the customer box the moment the sale becomes a credit sale, not after filling
everything in — and the Save button stays disabled until it's sorted.

This is also what makes the new customer grades work. Every unattributed credit sale was a customer
insight lost permanently; from now on the ones that matter get recorded against someone.

Worth knowing: six existing part-paid or unpaid walk-in invoices (about ₹18,925 of debt owed by
nobody identifiable) are all in the **bkgkj** test company, none in your real one. If you ever edit
one, it will now ask you to name the customer — which is the right fix for it anyway.

## 2026-08-26 — Customers are now graded Diamond / Gold / Silver, with behaviour flags

The Customers page now shows a segment against each customer, so you can tell at a glance who is
worth protecting and who is quietly costing you margin.

**The grades are cut from profit, not sales value** — and those two disagree. On real data in this
app, one customer brought in less revenue than the walk-in trade but nearly **twice the profit**.
Ranking by sales value would have pointed you at exactly the wrong customer to look after. This
works because every sale here is already traced back to the exact stock batch it came from, so the
true cost of each sale is known rather than guessed.

- 💎 **Diamond** — between them, the customers who earn the first half of all your profit
- 🥇 **Gold** — the next chunk, up to 80%
- 🥈 **Silver** — the remainder
- **New** — not enough history to grade honestly yet

Separately from the grade, any customer can carry flags, because your best customer can also be
your worst payer — and that is exactly the combination worth seeing rather than hiding behind one
label:

- **Defaulter** — has a bill unpaid past 45 days
- **Bargainer** — takes bigger discounts, or earns you thinner margin, than your house average
- **Dormant** — used to buy, nothing in 90 days

Every badge has a **"Why?"** link showing the actual numbers behind it — sales count, revenue,
profit, margin, average discount, last purchase date — plus what to do about it (protect them,
offer bundles instead of discounts, tighten credit, win them back). There is also a segment filter,
so "show me every Bargainer" is one click when you want to send that group an offer.

**Honest note on what you'll see today:** grading needs at least 2 recorded sales per customer, and
your active company has no sales recorded yet — so everyone will read "New" until you start
invoicing. That is deliberate. A grade invented from a single sale would send you to the wrong
customer with the wrong offer.

## 2026-08-26 — Fixed: scanning a photo of a supplier invoice did nothing

Reported: the details are not being read out of the picture.

The photo never reached the ERP. A photo from a phone camera is usually 3-10MB, and the way it has
to be packed up to send makes it about a third bigger again — roughly 5MB for an ordinary invoice
photo. The hosting platform refuses any request over 4.5MB and throws it away **before** your ERP
ever sees it. So there was nothing in the server logs to find, because nothing ever arrived. That
4.5MB ceiling belongs to the platform and can't be raised, so the photo has to be made smaller in
your browser before it is sent.

Confirmed directly against the live site: a 1MB request gets through; a 6MB one is refused outright.
And a realistic invoice photo measured 3.67MB, becoming 4.89MB once packed — just over the line,
which is exactly why it failed every time rather than sometimes.

**Photos are now shrunk in your browser before being sent** — down to 2200 pixels on the longest
side. The same realistic photo drops from 4.89MB to 1.04MB, comfortably inside the limit. 2200 is
deliberately larger than the 1600 used for catalogue product photos: part numbers and HSN codes are
the smallest print on an invoice and are exactly what has to stay readable.

The reading itself was never broken. Tested end to end against a scanned invoice, both AI services
read it perfectly — supplier name, GSTIN, invoice date, expected delivery, and every line item with
its part number, quantity, price and HSN code.

Two related things fixed at the same time:

- **PDFs can't be shrunk this way** (there is no picture to resize). A PDF over 4MB now tells you
  so, and suggests saving it smaller or photographing the invoice instead — rather than failing
  with nothing useful on screen.
- **Scanning is the slowest AI job in the app**, and that page had no time limit set, so the
  platform could cut a working scan short. It now gets the time the scan is actually allowed to
  take.

Duplicate detection is unaffected: the fingerprint that stops the same invoice being recorded twice
is still taken from your original file, before any shrinking, so the same document is still
recognised as the same document.

## 2026-08-26 — Fixed: Dashboard and Inventory showed two different stock values

Reported: Inventory said your stock was worth ₹8,77,964 and the Dashboard said ₹9,05,934 — same
242 parts, same moment, two different answers.

Both were right about the quantity and disagreed about the price. Inventory valued each part at
what its oldest unsold purchase batch actually cost; the Dashboard multiplied by the Cost Price
field typed into the part's record. They only match while those two agree — and on your data, two
parts had drifted far enough to put ₹27,970 between the same figure on two screens.

**Digging into which two, though, turned up something worth knowing.** Both of them —
`JCB-H49` (jcb hydraulic oil 20l, 3 in stock) and `SER-E37` (servo engine oil 5l, 8 in stock) —
have a purchase batch recorded at **₹0**, both entered on 30 July. So Inventory wasn't being more
accurate; it was treating ₹27,970 of oil sitting on your shelf as worth nothing. A zero there does
not mean the stock was free — it means nobody recorded what it cost when it was entered.

So the fix is two things:

1. **One shared definition of what stock is worth**, used by both screens, so they can never drift
   apart again. It values each part at its oldest unsold purchase batch, which is the real recorded
   purchase history, and falls back to the Cost Price field when there is no usable batch.
2. **A batch recorded at ₹0 now counts as "price not recorded", not as "free".** Those parts fall
   back to their Cost Price instead of being valued at nothing.

Both screens now show **₹9,05,436**. That is ₹498 below the Dashboard's old figure, and that ₹498
is correct: one part was genuinely bought at a different price than the Cost Price typed into its
record, and the real purchase price is the one that counts.

**Worth doing yourself:** those two oil entries still have no recorded purchase cost. Open each in
Inventory, edit it, and re-enter the Cost Price — that writes the correct cost back onto the
purchase batch, not just the part record.

**Also fixed on the Dashboard:** every rupee figure was grouped the international way (905,934)
rather than the Indian way (9,05,436) used everywhere else in the app. That was because the code
never said which country's formatting to use, so it followed the browser. All eleven money figures
on that screen — the KPI tiles, the attention items, the activity timeline and the chart tooltips —
now group like the rest of the app.

## 2026-08-26 — AI features now run twice a day instead of every time you open a page

Requested: the big AI results should be produced twice a day, not more.

Until now, every one of them regenerated from scratch each time you looked at it. Opening the
dashboard generated Business Insights and the Stock Reorder Recommendation again. Opening Reports
and clicking through the five tabs generated five separate summaries. Going back to a tab you had
already looked at generated it a sixth time. None of that produced anything new — it was the same
question about the same figures — but each one spent part of a small daily free allowance, so by
the time you actually wanted an answer, it could already be used up.

**Each AI panel now gets 2 real runs a day, per company.** Everything else shows the saved result,
instantly and at no cost. The report summaries count separately per report tab, because the P&L and
the GST summary are genuinely different questions.

How it behaves day to day:

- **Opening a page never uses up a run.** It shows the last saved answer. A new one is produced
  automatically only if nothing has been saved yet, or the saved one is more than 12 hours old —
  which naturally spaces the two runs across morning and evening.
- **The Refresh button still works and is still yours to press.** It deliberately spends one of the
  two. Once both are used, it tells you plainly that the next update is available tomorrow, instead
  of appearing to do nothing.
- **Every panel now shows when its answer was actually produced** ("Generated 9:04 AM", or
  "Generated yesterday, 7:30 PM"). Previously the time shown was simply whenever your browser had
  loaded the page, which was harmless when everything regenerated constantly and would have become
  untrue the moment results were saved.
- **A failed attempt costs you nothing.** The count only goes up when an answer is actually
  produced. And if the AI can't be reached, you now keep seeing your last good result with a short
  note saying it couldn't be refreshed — rather than the whole panel turning into a red error.
- **A saved report summary is never shown next to figures it wasn't written about.** Each summary
  remembers the numbers it described; if those have since changed, you are told so instead of being
  shown wording that no longer matches what's on screen.

Everything is stored per company, so the three companies never share results or allowances.

Checked against the real database with a new one-command test (`npx tsx scripts/ai-cache-check.ts`)
covering all of the above — including that a forced refresh genuinely cannot exceed the daily limit,
that the allowance resets on the next Indian calendar day rather than at UTC midnight, and that one
company's results are invisible to another. All 22 checks pass.

## 2026-08-26 — Fixed (properly): the AI Stock Reorder Recommendation was sending your whole catalogue

The earlier fix today got the message honest and the model pinned, but the feature still failed —
so this went back to the live server logs and found the actual reason, which was something else
entirely.

**Every time you asked for a reorder recommendation, the app sent all 242 of your parts to the AI.**
Both AI services refused it, for two different reasons: the backup service rejected the request
outright as too large (it allows 8,000 units of text a minute; this was 9,738), and Google's took
longer than the app was willing to wait and got cut off. Neither failure had anything to do with
your data or your keys.

None of that bulk could ever change the answer. The recommendation only ever names up to 8 parts,
and it decides purely by comparing stock on hand against each part's reorder level — so a part
sitting comfortably in stock cannot possibly be recommended, no matter how many of them get sent.
The app now sends only the parts that could genuinely need reordering: anything out of stock, or
within 1.5x of its reorder level. For your active company that is 18 parts instead of 242 — a 93%
smaller request. It still tells the AI the true size of the full catalogue and how many parts were
left out as well-stocked, so a short list can never be mistaken for a small business.

Checked against real data, end to end: the backup service now answers in 1.7 seconds using 1,202
units of text, comfortably inside its limit, and returns a real recommendation ("Hydraulic Pump
HYD-P01 — stock 1, order 1, high urgency").

**Also fixed while in there:**

- **The app was cutting the AI off too early.** Google's model genuinely needs about 16 seconds to
  think through a reorder list; the app gave up at 14 and reported "the AI service could not be
  reached" with nothing actually wrong. Raised to 25 seconds. You will not notice the wait — the
  backup service starts alongside after a few seconds and normally answers first; the longer
  allowance only matters on the occasions when it is the only one left.
- **The card claimed something it doesn't do.** It said recommendations were "based on current
  stock levels and 60-day sales velocity". The sales-velocity part was never true — the feature has
  never had that data and the code says so explicitly. It now says what it actually uses.

**Separately, and not fixed here:** the hourly backup is failing on every run on the live site
(it tries to write to a folder that doesn't exist on a hosted server). Your data is safe — Supabase
is the real store — but the extra safety net has not been running since the site went online. Worth
its own piece of work.

## 2026-08-26 — Fixed: all the AI features failing at once, and an error message that lied

Reported: AI Summary, AI Stock Reorder Recommendation and AI Business Insights all showed
"The ERP is temporarily unavailable. Your action was not saved" at the same time. Two separate
problems, neither of them a fault in the ERP itself.

**Why they failed.** The app asked Google for `gemini-flash-latest`, which is not a model but a
shortcut meaning "whatever your newest one is". Google's newest model is also its busiest, and it
was turning everyone away with "experiencing high demand". Checked directly: that shortcut was
refusing every request, while a specific named version of the same Google model answered normally
in the same second. The app now asks for the specific version by name. That shortcut was also the
reason for the earlier round of AI failures — it carries the smallest free daily allowance of any
Google model — so this closes both, and means the app's behaviour can no longer change on its own
without anything being deployed.

**Why the message was wrong.** Whenever a request failed, the screen replaced the real explanation
with one blanket sentence, including the words "your action was not saved". For a summary or a
recommendation that is simply untrue — nothing was being saved, you were only reading. So the
message raised alarm about something that never happened while hiding the one detail that would
have explained the failure. Now, when a service the ERP depends on is genuinely unavailable or at
its usage limit, you get told that in plain words instead. Unexpected faults still get one calm
sentence, but it no longer claims anything about what was or wasn't saved.

**Still worth doing, and it needs your Vercel login, not mine:** a backup AI service (Groq) is
already built in and its key already works, but that key was only ever added to the development
machine, never to the live site — which is why nothing covered for Google when it went down. Adding
`GROQ_API_KEY` in Vercel's environment variables means a repeat of today is invisible to you.

## 2026-08-25 — Fixed: wrong stock numbers showing in Inventory, and a gap in editing a sale

Reported: recording or editing a sale sometimes didn't seem to record, and the stock numbers shown
afterward looked wrong. What was actually happening: 5 parts (across both companies) had their
displayed stock quietly drift away from the real, audited stock on record — two badly (one showed
1 in stock when 19 were really there; another showed 0 when 7 were really there). The sale itself
was recording correctly; it was the Stock Level column that had gone stale, from historical data,
not anything happening right now. All 5 corrected to match the real stock on record, and every
other part checked against its actual purchase history — nothing else was wrong.

While tracking this down, found and fixed a real gap: editing an existing sale checked nothing
about which company that invoice actually belonged to. Same class of issue as the ones closed in
yesterday's security audit, in the one function every sale actually goes through — missed there,
caught here. Fixed the same way, and checked (with real data, undone immediately after) that a
correct edit still works exactly as before and a wrong-company one is now refused.

Added `scripts/stock-integrity-check.ts`, which checks every part's displayed stock against its
real purchase-batch history and lists anything that doesn't match — so if this ever happens again,
it's a one-command check instead of a manual investigation.

## 2026-08-25 — Security audit: closed a public data-exposure hole and a company data-isolation gap

A full security and functional review of the app. Two things stand out — everything else here is
smaller.

**A live, unauthenticated hole in the Website Catalog switch.** Anyone on the internet — no login
needed — could send one request directly to the database and change which company's catalogue your
public website shows, or knock it offline. Confirmed exploitable before the fix, and fixed the same
way: that ability now only exists for the ERP itself, not for outside visitors.

**Company data wasn't actually being kept apart.** This ERP holds three companies' data in one
place, and staff accounts are meant to only ever see their own company's — but very little of the
app actually checked that. A logged-in salesperson, warehouse, or accountant account (any role
below owner) could read, edit, or delete another company's products, customers, invoices, or stock
by supplying that company's id instead of their own — or, in a few places, just by asking for a
record by its number, with no company check at all. Right now only one person (the owner) has a
login, so nothing has actually been exposed yet — but this needed fixing before any staff member is
invited, not after. Every place this was found now checks the logged-in person's own company first;
the owner can still move between all three companies, exactly as the company switcher already lets
them do.

Alongside that: deleting an invoice used to trust a number computed in the browser for how much to
reverse off the customer's balance, rather than checking the invoice's real amount itself — fixed to
compute it from the invoice, same principle as the sales-return fix a few days ago.

**Also found and fixed, from a full read of the client-side pages:**

- Recording a supplier payment had no protection against a double-click — two clicks could subtract
  the paid amount from the payable balance twice while only one payment actually happened. Now
  guarded, and a failure partway through is shown instead of silently leaving things half-updated.
- Marking a purchase order "Received" had the same double-click gap, risking stock being added
  twice for one delivery. Now guarded.
- Deleting an inventory part showed nothing at all if the delete failed — the confirmation box just
  sat there with no explanation. Now shows the real reason and can be retried or cancelled cleanly.
- Cost Price, MRP, and Sale Price in Inventory could be saved as negative numbers; Expense amounts
  could be saved as negative or zero. Both now blocked, matching every other price field in the app.

**Also found, deliberately not touched yet:** four leftover test rows in one internal table
(invoice line items pointing at invoice numbers that don't exist) — harmless, invisible to the app,
but real cleanup worth doing at some point. And the flow for editing a sales invoice while switching
which company you're working in mid-edit could, in an unusual sequence, apply a balance change to
the wrong customer — flagged for a closer look rather than rushed into this pass.

## 2026-08-24 — Fixed: Google Search Console "Sitemap is HTML" error

The website had no sitemap at all — the app never had that page — so when Google requested
`/sitemap.xml` it got redirected to the login page and reported "Sitemap is HTML."

Added a real sitemap listing the Website Catalog and every published product, plus a `robots.txt`
that tells search engines to leave the private dashboard alone and only look at the catalog. Also
had to add both to the list of pages reachable without logging in — otherwise a search engine
would still get redirected to the login page instead of the sitemap itself, even with the page now
existing. Should clear the Search Console error within a few days of Google re-checking it.

## 2026-08-24 — Fixed: Quotation's Print button had the same bug as Invoice's did

Yesterday's invoice fix (below) left one sibling untouched on purpose: the Quotation view's Print
button, and the Print icon on each quotation row, had the exact same problem — printing the whole
dashboard screen instead of the quotation. Both now open a real, formatted quotation document —
your business letterhead, the customer, every line item, GST breakdown, quotation total, and a
clear "this is a quotation, not a tax invoice" note — with the same Print / Save as PDF button the
invoice page has.

## 2026-08-24 — Printable invoices, and recording a customer's payment across several purchases

Two things Sales couldn't do until now.

**A real invoice document.** Every invoice's "Print" button used to just print whatever was on
screen — the whole dashboard, sidebar and all — not the invoice itself. Clicking Print (on an
invoice row, or from View Invoice) now opens a proper formatted invoice: your business name,
address and GSTIN at the top, the customer's details, every line item, the GST breakdown, and the
balance due — with a Print / Save as PDF button, ready to hand to a customer or email as a PDF.

**Recording a payment that covers several purchases at once.** If a customer buys on credit across
a few separate days and then pays the running total in one visit, that's now one action: **Receive
Payment**, on Sales and on Customers. Pick the customer, enter what they paid, and choose which of
their open invoices it covers — a "Fill oldest first" button gives you a starting point, but you
stay in control of exactly where the money goes. Every rupee has to land on a real invoice; nothing
is left as an unexplained credit.

This replaces how the Customers page used to "record" a payment — it used to just rewrite invoice
and balance numbers directly, with nothing recording that a payment had actually happened, and no
protection if a step failed partway through. A payment is now its own record, with a receipt number,
and Sales has a new **Customer Ledger** tab showing one customer's invoices and payments together in
order, with a running balance — which is the direct answer to "did they ever pay me back for all
three of those." A payment entered wrong can be reversed, which puts its invoices back exactly as
they were; a payment already recorded against an invoice now blocks that invoice from being deleted
until the payment itself is dealt with first, so the two can never end up disagreeing with each other.

## 2026-08-23 — Fixed: sales returns could never be recorded

Every attempt to record a sales return failed with "The ERP is temporarily unavailable". It wasn't a
temporary problem and it wasn't your connection: the database routine that records a return had a
naming clash in it, so the database refused the very first step, every time, for every invoice.
Nothing was ever half-saved — the return simply didn't happen.

The routine is fixed. **This one needs the database script to be run** (`scripts/fix-sales-return-ambiguous-id.sql`)
— updating the app alone does not fix it.

Two related improvements, so this kind of thing surfaces instead of hiding:

- When the database rejects something for a real business reason — "return quantity exceeds the
  remaining quantity", "the customer does not match this invoice" — you now see that actual
  sentence. Until now every one of those was replaced with the generic "temporarily unavailable"
  message, which told you nothing about what to change. Applies to sales returns, supplier returns,
  recording and receiving purchases, and quotations.
- When something genuinely does break, the real reason is now written to the browser console.
  Previously it was discarded entirely, which is why this bug went unnoticed.

## 2026-08-23 — Invoices now recognise parts you already stock, and fill in what's missing

Until now, an imported invoice only recognised an existing part if the wording matched almost
exactly. So when a supplier billed the same physical part under their own name, the app quietly
created a **second** part, put the stock there, and left your original sitting at zero. Two records,
one real part.

Three things change:

**The scanner now reads the identifiers.** Part number, OEM number, brand and HSN code are pulled
off each line of the invoice, where before only the description, quantity and price were read.

**Matching uses those identifiers first.** If the invoice prints a part number you already have on
file, it restocks that part — no matter what the supplier chose to call it. It also cross-checks:
suppliers often print an OEM number in their own "part no" column, so both are compared both ways.

**Where the name only looks similar, you decide.** The review screen shows "Same part?" with the
existing part, its current stock, and buttons for **Same part** / **Different part**. Nothing is
linked on a guess — attaching stock to the wrong part is much harder to unpick than one click — and
the purchase can't be recorded while an item is still undecided.

Alongside this, an invoice now **fills in blanks** on parts you already stock: a missing brand, OEM
number, HSN code, or a part number that was only ever an auto-generated "SP-014" placeholder. Details
you entered yourself are never overwritten — where the invoice disagrees with what's on file, the
review screen tells you and keeps yours. New parts created from an invoice now also start with the
real part number from the document instead of an SP-### placeholder.

## 2026-08-22 — AI answers no longer wait on whichever service is being slow

The backup service already covered Google *failing*. This covers Google being *slow*, which was
costing real time: a request could sit for the full 14 seconds waiting on Google before the backup
was even asked.

Now, if the leading service hasn't answered within a few seconds, the app starts the second one
alongside it and takes whichever answers first. The slow one is cancelled. A sluggish service now
costs a few seconds instead of the full wait.

The quick, fiddly things — categorising an expense, suggesting part details, drafting a payment
reminder — now ask the fastest service first and come back in well under a second. Business Insights,
the Forecast, Reports summaries, invoice scanning and catalog descriptions still lead with the
better-quality model, because there the answer matters more than the second saved. Both services stay
available to every feature either way; this only changes who gets asked first.

Also fixed the real reason the AI kept failing: the app was pointed at `gemini-flash-latest`, which
automatically follows Google's newest model — and the newest model has the *smallest* free daily
allowance, as low as 20 requests. Pinning a slightly older model gives far more free usage per day.

## 2026-08-20 — AI features now have a backup, instead of failing when Google is busy

Google's free AI service refuses requests when it's under heavy load — the "high demand" error you've
been hitting. Until now that meant the feature you clicked simply didn't work until Google recovered.

Every AI feature now has a second service standing behind it. If Google is busy, slow, or down, the
app quietly retries the same request on Groq (a free service, no card needed) and you get your answer
without noticing anything happened. If Google is only briefly stumbling, it retries there first before
switching. Only when *both* fail do you see a message — and it's now one plain sentence rather than a
wall of technical text.

Covered: Business Insights, Stock Reorder Forecast, Reports summaries, expense categorising,
payment-reminder drafts, part-detail suggestions, Website Catalog descriptions, and scanning a
**photo** of a supplier invoice to record a purchase.

Three things still depend on Google specifically and can't switch: scanning a **PDF** invoice
(photos of invoices are covered), Reference Search in the Website Catalog, and AI product photo
generation. Those fail safely with a message, exactly as before — for a PDF, photographing the invoice
instead will now go through the backup.

Nothing changes in how you use the app, and no setting to turn on — the backup key goes in the same
configuration file as the Google one.

## 2026-08-19 — Removed Daily Briefing

Taken out completely, at the owner's request. That's the popup that used to open by itself once a
day with a short AI-written summary of the business, plus the sunrise button in the top bar that
let you bring it back up whenever you wanted. Both are gone — nothing opens on its own any more,
and there's no longer a button for it. The AI request that generated that summary is gone with it,
so the app isn't spending one every morning.

**Nothing else that uses AI was touched** — Business Insights, the Stock Reorder Forecast,
scanning a supplier document to record a purchase, Reports summaries, expense categorising,
payment-reminder drafts and the Website Catalog's AI tools all still work exactly as before. Each
generates its own thing from its own data; none of them had anything to do with the Daily Briefing.

## 2026-08-16 — Fixed: no way to open the menu on a phone

Now that this is reachable from a real web address, it needed to actually work on a phone —
and it didn't. Below tablet width, the side menu (Inventory, Sales, Purchases, everything) slid
completely off-screen with no button anywhere to bring it back. On a phone, after signing in,
you'd see the top bar and the page content and nothing to tap to get anywhere else.

Added a real menu button (top-left, phone-sized screens only) that slides the full menu in over
the page, with a dark backdrop you can tap to dismiss — standard mobile-menu behavior. The menu
also now closes itself automatically once you tap something in it, so it doesn't sit open over
whatever page you just navigated to.

## 2026-08-16 — Fixed: Dashboard and Inventory silently showing ₹0 and "0 parts"

Right after the real-login work landed, the Executive Dashboard and Inventory could get stuck
showing ₹0 for every KPI and "0 parts" — even with real data sitting in the database for the
active company. No error, no loading spinner stuck on screen — it just quietly looked like an
empty company. The same underlying gap silently affects every other page that reads company data
(Sales, Customers, Purchases, etc.) too — Dashboard and Inventory are just the two that now show
an honest error instead of fake zeros, matching the fix already proven out elsewhere in the app.

**What was actually happening:** the one request every page makes on load to find out which
company is "active" (`/api/companies/active`) had no error handling — if that single request
ever failed for any reason (a slow/cold database connection, a brief hiccup), the app had no way
to notice or recover. It just silently stayed convinced no company was active, which meant every
other panel that depends on "the active company" (Inventory, Sales, Customers, everywhere) kept
showing zero, forever, with nothing on screen to say why.

This exact failure mode was already found and fixed once before, on a different branch of this
app, the day before real login was added here — that fix (proper error handling, plus an honest
"Can't reach the database right now" message instead of fake zeros) had just never made it onto
this branch. Reapplied it here rather than re-solving it from scratch.

## 2026-08-15 — Real login added — the app now has an actual lock on the door

Until today, "Sign In" was fake: the login screen accepted anything you typed (it even had a fake password pre-filled) and every single page and API endpoint — Inventory, Sales, Customers, Reports, Settings, all of it — was reachable by anyone who had the URL, no password required. That was fine while the only way to reach this app at all was installing the desktop program on a specific PC. It stops being fine the moment this app is reachable at a real web address instead, which is the actual goal (see the next entry, once it lands) — so real login had to come first.

**What changed:**
- Signing in is now real, backed by Supabase Auth. A login also has to match an actual staff record (Settings → User Roles & Access) that's been marked active — so even someone who somehow got a valid Supabase login some other way still can't get into this ERP without being explicitly added as staff.
- Every page and every API route now checks this before doing anything, enforced in one place (`proxy.ts`) rather than hoping each page remembers to check — confirmed by testing directly: a signed-out visitor hitting `/inventory` or the underlying data API gets bounced/blocked, not shown real data.
- **Settings is now Owner-only** — it's the one screen that can delete an entire company or hand out other people's access, so only the Owner role can reach it. Every other role (Manager, Salesperson, Accountant, Warehouse) currently has the same access to the rest of the app as before; more fine-grained per-role limits (e.g. should a Salesperson see Reports) are intentionally left for later, once real staff are actually using their own accounts day to day.
- **Inviting a teammate is now real**: Settings → Invite User sends an actual email with a sign-in link, instead of just adding a name to a list with no way to actually log in. They click it, set their own password, and they're in.
- The desktop app's one-time setup screen has a new field (Supabase's anon/publishable key) — needed for the login screen to work; existing installs will be prompted for it once on next launch via "Reconfigure Supabase / AI keys" if it's missing.

**Before this is usable day to day:** the very first (Owner) account needed a real password set, since the Supabase login that already existed for that email predated real password auth. Turned out to need a proper fix rather than a one-off: added a real "Forgot password?" link on the sign-in screen (`/forgot-password`) — enter your email, get a real reset link, set a new password yourself. The same "set a new password" screen now handles both finishing an invite and resetting a forgotten one.

**Not done yet, on purpose:** actually hosting this app at a public web address. That's the point of doing the login work first — it was the blocker. Deployment is the next step.

## 2026-08-10 — Fixed: Daily Briefing crashed every time it actually loaded
The Daily Briefing popup (the one that's meant to auto-open once a day, or open from the bell icon) was reading its receivables/payables figures under the wrong field names — so it crashed with a technical error screen every single time it successfully generated a briefing. It only ever appeared to "work" when Gemini wasn't set up, because that case never reached the broken code. Fixed and confirmed working end-to-end with a real briefing.

## 2026-08-10 — Swept the rest of the app for the same "saved but the screen didn't refresh" bug
After finding it twice in Inventory, checked everywhere else that could have the same problem: Sales, Purchases, Customers, Suppliers, and Expenses. Found one more real (if not yet visibly noticeable) case — recording, editing, or deleting a Sales invoice was never refreshing Inventory's stock numbers in the background, even though the stock change itself was saving correctly. Fixed. Purchases, Customers, Suppliers, and Expenses were all already correct.

## 2026-08-10 — Adding a new part now requires a real starting stock count
"Initial Stock" can no longer be left blank or set to 0 when adding a new part — you have to enter how many you actually have on hand. Editing an existing part's stock down to 0 (e.g. it's sold out) is unaffected and still works normally; this only applies to creating a brand-new part.

## 2026-08-10 — Recording a multi-line purchase is about twice as fast, and fixed a real duplicate-part-number bug along the way
Measured it properly: recording a 14-item purchase used to take about 11.5 seconds, because adding each new part to Inventory was reloading the *entire* parts list before moving to the next one — 14 full reloads for one purchase. It's now closer to 5.5 seconds: each part is still added one at a time, but the list only reloads once, at the end. There's a further, bigger speedup possible (getting this down to roughly 1-2 seconds by combining all the part-matching into the same single database step that already saves everything else) — flagged for a future pass since it touches the same core save logic more deeply.

Found and fixed a real bug while measuring this: because the app was checking "does this part already exist" against a list that never updated mid-purchase, two or more genuinely different new parts recorded in the *same* purchase could end up sharing one auto-generated part number (e.g. two unrelated parts both filed under "SP-235"). Fixed alongside the speed fix, since it was the same root cause.

## 2026-08-10 — Scanned invoices now capture the supplier's GST number, and the same invoice file can never be recorded twice
Two additions to the "Record Purchase from File" AI scan:
- It now reads the supplier's GSTIN off the invoice too, alongside the existing supplier name/date/items, and saves it automatically when creating a new supplier record. Backfilled GANPATI AUTO TRADERS' real GSTIN from the invoice used to test this earlier.
- **The exact same invoice file can no longer be scanned or recorded a second time.** This is enforced by the database itself, not just a warning in the app — every purchase records a fingerprint of its source file, and a second attempt with the same fingerprint is rejected outright, with a clear message naming the purchase it was already recorded as. Checked before the file is even sent to the AI (so a repeat attempt doesn't waste a scan), and enforced again as a hard guarantee at the moment of saving. This directly closes the door on the exact failure mode that caused this session's earlier duplicate-data cleanup — re-submitting the same invoice can no longer create a second copy of anything, no matter how many times it's tried.

## 2026-08-10 — Fixed: Inventory parts were getting added multiple times, and cleaned up ~580 duplicate records already sitting in the database
Found the cause after being asked why parts kept showing up two or three times: the "Add New Part" Save button had no confirmation it had actually saved (the same invisible-wait problem fixed in Purchases/Sales the same day) — so re-typing the same part because the first attempt looked like nothing happened just created another one, silently, every time. Fixed: the Save button now shows "Saving…" and disables itself, and — new — if you're about to add a part with the exact same name as one that already exists, you'll see a warning with the existing part's stock before you submit, so it's a choice, not an accident.

Also cleaned up the actual damage this had already caused: 542 duplicate parts in Inventory (mostly in Jai Durga Enterprises, from repeated attempts to add the same 14-part GANPATI AUTO TRADERS invoice by hand) plus a smaller, separate mess in company "bkgkj" — 3 duplicate copies of that same purchase and 1 duplicate copy of another, both from before today, which needed properly reversing the stock and supplier-balance effects of each extra copy, not just deleting rows. None of the duplicates had been sold, so no sales history was touched. Verified with rollback-tested checks before anything was changed for real.

## 2026-08-10 — Removed Credit Limit
Taken out everywhere it showed up — Customers (the field on each customer card and the Add Customer form) and Sales (the over-limit warning when creating an invoice). Not used, so it's gone rather than left sitting unused.

## 2026-08-10 — Fixed: Sales and Purchases could silently fail to save at all, depending which company you're in
Found and fixed a serious bug while testing yesterday's Purchases fix against a real supplier invoice: recording a Sales invoice or a Purchase could fail every single time for a company that has fewer existing records than another company on the same account — which, for Jai Durga Enterprises specifically, meant **every** attempt to record its first-ever Purchase or Sales invoice was guaranteed to fail.

**What was happening:** invoice/PO numbers (like "PO-1001") are shared across all your companies on this account, not separate per company — but the app was guessing the next number by looking only at the current company's own records. A company with zero purchases so far would always guess "PO-1001" as its first number, even when another company already had one. The save was then rejected as a duplicate — and because of yesterday's still-in-progress loading-indicator gap, that rejection was invisible, so it just looked like nothing happened.

**Fixed at the source:** PO, GRN, and invoice numbers are now generated by the database itself, at the moment of saving, from the real record across every company — not guessed in the browser beforehand. This closes the bug for good, for every company, not just the one that surfaced it.

**Also fixed while tracking this down:** importing a purchase from a scanned photo could garble a line item's name if the AI's description happened to contain a dash — e.g. "LOADER CUTTER KIT - JCB" was being split and stored backwards as a part named "JCB" with part number "LOADER CUTTER KIT". That auto-split was only ever meant for the manual entry form (where a dash means an already-formatted "part number - name" pair copied from the dropdown); it's now skipped for AI-scanned text, which is just a plain description.

**Same root cause, found and fixed in Expenses too:** logging an expense had the identical bug — the next "EXP-" number was guessed from the current company's own records only. It hadn't caused a real failure yet (no company had logged an expense before now), but the first two companies to each log their own first expense would have collided the same way Purchases/Sales did. Fixed the same way: the database now generates the expense number itself.

## 2026-08-09 — Independent audit review: crash-proof Sales/Purchases, security patches, honest error states
An outside code audit reviewed the whole app. Most of what it flagged has been fixed now; a few larger items are logged below as deliberately not done yet, for a separate decision.

**Sales and Purchases can no longer half-save.** Recording an invoice or a purchase used to be 4–9 separate steps sent one after another from the browser (create the invoice/PO, add each line item, update stock, adjust the customer/supplier balance...). If your connection dropped or the app crashed partway through, you could end up with a purchase on record but no stock added, or stock consumed but the customer never billed for it, with no clean way to tell. Both now happen as one all-or-nothing operation on the database side — either the whole thing saves correctly, or nothing does and you get a clear error to fix and retry. Editing or deleting a Sales invoice got the same fix.

**Two real security holes in outside code libraries, closed.** Next.js (the framework this app is built on) bundled a component with two known high-severity issues — updated to the fixed version. The Excel/CSV file-import library had two more (a malicious spreadsheet could exploit them) with no fix available through the normal update channel — switched to the library's own official patched build instead. A production dependency scan went from 5 high-severity issues to 1 (an unrelated, low-exposure build-tool issue, left alone since it wasn't part of this fix).

**Dashboard, Inventory, and the public Catalog now tell you when something's actually broken**, instead of quietly pretending everything's fine. Previously, if the app couldn't reach the database, the Dashboard silently showed ₹0 everywhere and Inventory silently showed "No parts found" — indistinguishable from an empty, working store. Both now show a clear "can't reach the database" message instead. The public Catalog page had the same gap the other way round: a database hiccup showed visitors a raw technical error page instead of your site's own "check back soon" message.

**A few honesty fixes on things that looked more finished than they are:**
- The top-bar "Search everything" box only ever searched page names (Inventory, Sales, etc.), never real parts/customers/invoices despite what its placeholder text implied — reworded so it's not overpromising.
- The "Low Stock" badge next to Inventory in the sidebar was permanently on, not a live count — turns out it wasn't even wired up to render, so it's removed rather than left as dead code.
- Purchases' "Supplier Invoices" tab always claimed "no unmatched supplier invoices," which reads like a working, empty inbox — there's no such matching feature built, so it now says so plainly instead.

**Cleanup:** fixed all 11 lint errors the audit flagged (`npm run lint` now reports zero errors) — mostly Electron/build-script files being checked against web-app coding rules by mistake, plus a couple of real React mistakes in the Website Catalog editor.

**Deliberately not done in this pass** (flagged by the audit, each worth its own decision before tackling):
- Real staff login/passwords — today's login screen still accepts anything and routes straight in. The ERP itself still isn't exposed to the internet (only the read-only Website Catalog is), which is why this was lower urgency than the items above — still on the list.
- The generic data API and the database's own access rules (RLS) still don't check who's asking, or which company a request should be scoped to — same reasoning as above, tied to the login decision.
- No performance work yet — the Dashboard still makes far more database requests than it needs to as data grows.

## 2026-08-07 — Update 3.0: Website Catalog goes live — search, filter, WhatsApp, quote requests, and three real bugs fixed
Built out the public Website Catalog based on a PRD review, closing the gaps the original build flagged as "not included yet," and put the result live on the real jd-enterprise.com — not just this app's own preview pages.

**New for customers, on the public catalog:**
- **Search and filter** — search by part name, part number, OEM number, brand, category, or compatibility; filter by brand, category, or stock status. Brand/category badges on each card are clickable shortcuts to that filter. A "no results" search now offers a direct WhatsApp button instead of a dead end.
- **WhatsApp added to Request a Quote** — alongside the existing email/call buttons, both the catalog listing ("Quick Quote") and the product page now open a prefilled WhatsApp message, matching how customers already reach out today. The quote-request phone number in Settings was filled in with the number from the business's own catalog planning document, since it was blank — worth a quick double-check that it's current.
- **On-site quote request form** — the product page now also has a proper form (name, phone, quantity, machine model, message) that logs the request and shows an on-screen confirmation, instead of only opening the customer's own email app.
- **Breadcrumbs and a "Last confirmed" date** on the product page, plus better link previews when a catalog link gets shared (e.g. pasted into WhatsApp).

**New for staff, under Website Catalog:**
- **Leads inbox** — every quote-request submission shows up with a status you can update (New/Contacted/Closed); the notification bell now flags new ones.
- **"Recheck Against Inventory"** — flags any published listing whose price or stock status has drifted from Inventory since it was last published, with a one-click fix. Turns keeping the catalog honest into a fast, occasional staff task instead of something that has to be remembered per item.
- **"Public Website Catalog" toggle** in Settings → Companies — only one company's published listings can be the public storefront at a time, independent of which company is "active" for day-to-day work.
- The "View Public Site" button was renamed to **"Preview Catalog Pages"** with a tooltip, since it opens this app's own local catalog pages, not jd-enterprise.com — the two were easy to confuse.
- Basic usage tracking added (search terms including zero-result ones, and product views) as a foundation for reporting later — no dashboard for it yet.

**Three real bugs found and fixed, all caught by testing against the live database rather than trusting a clean build:**
1. **Cross-business data leak, at both places this data is read from.** The public catalog queries weren't filtering by company at all — on the Supabase project this app shares across more than one business, any business's published listings could have shown up mixed together on this JD-Enterprises-branded site. Fixed in this app's own code (scoped to whichever company the new Settings toggle flags), and separately in the database access rule the *real* jd-enterprise.com site reads through directly (it talks to Supabase itself, not through this app) — that rule had the identical gap. The first fix attempt at the database layer actually made the catalog show up empty for everyone, caught immediately by testing as a real anonymous visitor would see it (not as an admin, which bypasses these checks entirely) — fixed properly on the second pass. No leak had happened yet in practice, but it's closed now either way.
2. **Silent data loss on delete.** Deleting an Inventory item that had ever been added to the catalog — even in draft — was silently and permanently deleting that catalog listing outright (photos, AI-written descriptions, everything), because of a database rule set up when Website Catalog was first built. Deleting an Inventory item now correctly takes its catalog listing off the public site (unpublished, not destroyed) instead.
3. A transient dashboard/briefing display bug was investigated and turned out **not** to be a real bug — noted here only because it was reported as one mid-session before a closer look; no code change was needed.

**Now actually live:** the real jd-enterprise.com site's four "GET QUOTATION" buttons now open a real, live product list per brand (JCB has 2 real published parts today; CAT/Terex Vectra/HYVA JACK show an honest "nothing published yet" state until real parts are added for them) — deployed via that site's own repository and Cloudflare Workers process, separate from this app. This app itself — Inventory, Sales, Customers, Settings, and everything else — is still not deployed anywhere public, deliberately: none of its pages have a login of any kind yet, so that stays a separate, future decision.

## 2026-08-04 — Fixed: recording a purchase could crash the page instead of showing an error
- Found and fixed a real bug: if saving a purchase (or a file-imported purchase, or marking one "Received") ran into a database error partway through — most likely two computers recording purchases at almost the same moment — the whole page used to crash with a raw technical error screen instead of telling you what went wrong. It now shows a plain error message in place, and the "Save Purchase" button shows "Saving…" so it's clear when it's working.
- This was a gap in how every save/update/delete talks to the database across the whole app, not just Purchases — fixed at the source, so the same crash-instead-of-error-message problem can't happen elsewhere either.
- If you've seen duplicate-looking purchase orders (e.g. the same supplier/items/date appearing more than once), that's very likely a symptom of this bug — a save that silently failed partway got retried. Worth a look in Purchases; I didn't touch or delete anything there myself.

## 2026-08-04 — Website Catalog: delete option added
- You can now delete a catalog listing directly from the Website Catalog list, not just from inside it — with a confirmation first. Delete is available for anything not currently live (draft, unpublished, or archived); a listing that's actively published has to be unpublished first, so nothing disappears off the real website by accident.

## 2026-08-04 — Website Catalog: quick link to a published listing
- The Website Catalog list now has a "View Live" and a copy-link button next to any published item, so you can jump straight to (or grab the link to) the actual website page without opening the item first. Only shows up once something's actually published.

## 2026-08-04 — Website Catalog: description drafts read a lot less like a form letter
- The "Generate Draft" description writer was too conservative — it was just restating the brand/part number/category as sentences ("This is a JCB filter kit under the Filters category...") instead of writing anything useful. It now actually reads the product name and any notes you've typed and pulls out the real specifics already there (a service interval, a standard like BS5, what's bundled in a kit, etc.) into natural-sounding copy and genuinely useful key features — still never inventing anything not already stated in your data, just no longer wasting what you gave it.

## 2026-08-04 — Website Catalog: AI product photos now use your reference photo as a guide
- "Generate with AI" no longer guesses blind from a text description. When you've picked a reference photo in Reference Search, it's now handed to the AI as a visual guide for the real part's shape and proportions, so the result looks much closer to the actual item instead of a generic stand-in. The reference photo itself is never saved or published — only the newly generated image is. Without a reference picked, it still falls back to generating from the text description alone, same as before.
- The Generate with AI button now tells you upfront whether it has a reference photo to work from.
- Worth remembering: even with a reference photo, AI generation is still an approximation, not a copy — uploading a real photo of the actual part remains the only way to guarantee an exact image.

## 2026-08-03 — Website Catalog: publishing now double-checks Inventory first, and a real AI bug got fixed
- Before you can publish a catalog listing, it now compares the price and stock status against what Inventory currently shows. If they've drifted apart (you changed the price, or it sold out, since the draft was made) you'll see exactly what changed and a one-click "Sync from Inventory" button — or you can publish anyway if the difference is intentional. If the part was removed from Inventory entirely, publishing is blocked outright.
- Fixed a real bug: "Generate with AI" for the product photo was failing every time with a confusing error, because the AI image model it was using had been retired by Google. Switched to the current model — this should now work normally (subject to the same daily AI usage limit as every other AI feature here).

## 2026-08-03 — Website Catalog: turn Inventory parts into a public parts website
- New "Website Catalog" section in the sidebar. Pick any part from Inventory to start a draft, fill in what's missing, and step through: search the web for reference photos (guidance only — nothing is ever auto-downloaded or published), generate a locked-down AI image prompt from the approved fields, either generate a photo with AI or upload a real one, draft an editable product description, preview exactly what the public page will show, then publish.
- New public pages at `/catalog` (browse) and `/catalog/[id]` (detail) — visible to anyone, no login needed. They only ever show parts you've explicitly published, and only the customer-safe fields (name, part number, brand, compatibility, category, availability, price or "Request a Quote") — cost price, stock counts, supplier info, and anything still in draft/review are never shown, enforced at the database level, not just hidden in the page.
- Unpublish takes a listing down without deleting your work; Archive retires it for good. Both are separate from Draft so you can always tell what's actually live.
- Added an optional "Quote Request Email / Phone" to Settings → Company — when set, published listings get a working Request a Quote / Call button; left blank, the button is simply hidden rather than showing something broken.
- Every AI step here is a suggestion you review and edit before it's ever shown publicly — nothing publishes automatically, matching how AI already works everywhere else in this app.
- Not included yet (planned for later): search/filtering on the public catalog page, a proper quote-request inbox inside the ERP (for now it's a plain email/call button), and analytics/audit reporting on the catalog itself.
- Worth knowing: this app doesn't have real per-user login anywhere yet (Settings → "Sign In" is a placeholder), so Website Catalog admin actions are protected the same way every other ERP screen is today — not more, not less. The one hard boundary is on the server: only published listings are ever readable by the public site, and only from inside this app.

## 2026-08-01 — Fixed: editing just the cost price didn't always update the displayed margin
- If you edited a part in Inventory to correct its cost price without also changing the stock count, the number shown (and the margin calculated from it) could keep showing the old cost — because that edit only updates the "sticker" field, not the underlying priced batch the display actually reads from. Now correcting the cost price on its own also corrects the batch that's currently in view, so what you type is what you see.

## 2026-08-01 — Reports page redesign
- Every report tab now leads with colorful stat cards (matching the style already used on the Dashboard and Analytics pages) instead of plain text rows, so the headline numbers are readable at a glance.
- Profit & Loss and Stock Valuation each got a visual bar breakdown (revenue vs. costs, and stock value by category) alongside the detailed numbers — nothing removed, just easier to scan before reading the full table.
- Aging's four day-range buckets are now color-coded by urgency (green → amber → orange → red) for both receivables and payables.

## 2026-08-01 — Walk-in sales don't need a customer anymore
- Creating a Sales invoice no longer requires picking a customer — leaving it blank now records the sale as "Walk-in Customer" instead of blocking you. Stock still updates normally; since there's no real customer account behind a walk-in sale, no balance or credit limit is touched. Editing a walk-in invoice later correctly shows it as unselected again rather than getting stuck on the stored label.

## 2026-08-01 — AI added to four more places
- **Customers & Suppliers**: a new sparkle button next to an outstanding balance drafts a ready-to-send payment reminder (or, for suppliers, a payment follow-up) — pulls in the real oldest overdue invoice/PO, editable before you copy and send it.
- **Reports**: every report tab now shows a short AI-written summary explaining what the numbers mean, on top of the tables already there. It only describes what's actually in the data — if a report is empty, it says so plainly instead of inventing a story.
- **Expenses**: typing a description and moving on now suggests a category automatically (still fully overridable from the dropdown).
- **Inventory**: typing a new part's name suggests a category and, only when actually stated in the name (e.g. "Bosch Oil Filter"), a brand — it deliberately leaves brand blank rather than guess one, and never touches vehicle-compatibility data.
- Along the way, fixed a real bug this work surfaced: the Reports AI summary could show stale wrong text (e.g. "no financial activity" next to real revenue numbers) because a fast initial empty-data request could resolve after a slower real-data one. Also cleaned up the raw technical error Gemini returns when its free daily quota is hit, so it now reads as a plain sentence instead of a JSON dump.

## 2026-08-01 — Same fix for Sales invoice lines
- Sales invoice lines had the same visual problem as Purchases: adding a line always pre-filled with your first Inventory item, making it look like every row was stuck on the same part. Every new line now starts unselected ("Select a part…") instead. Unlike Purchases, Sales can't accidentally do nothing here — the part field is a strict dropdown of what's actually in Inventory, not free text, so this was purely a display fix.

## 2026-08-01 — Recording a purchase of a brand-new part
- Fixed: typing a part into Purchases that wasn't already in Inventory silently did nothing — no new item, no stock added — because only new *suppliers* got auto-created, not new *products*. Buying something for the first time now correctly adds it to Inventory (at the price you just paid) and stocks it, the same way a new supplier already got created automatically.
- Fixed: the Product field on a new purchase row used to pre-fill with your first existing part, making it look like you couldn't type anything else. Every row now starts blank with a hint showing whether it matched an existing part or will create a new one.

## 2026-07-31 — FIFO inventory costing
- Buying the same part at a different price no longer overwrites or gets lost — each purchase is now tracked as its own priced batch, and each sale draws from the oldest unsold batch first (First In, First Out). Inventory's cost price and margin now reflect the oldest batch still in stock and update automatically as batches run out, instead of staying frozen at whatever price was set when the part was first added.
- Editing or deleting a sale now precisely un-does what it drew from those batches, rather than a rough guess.
- Manually correcting a stock count in Inventory (typing a new number) also opens or draws down a batch to match, so the batch records never drift out of sync with the actual stock count.
- The cost price shown elsewhere in the app (Reports, Analytics, Dashboard, exports, AI daily briefing) now also updates to the latest purchase price, so it stays consistent with what Inventory shows.

## 2026-07-29 — Desktop app
- Packaged the app as a real installable Windows program (its own window, Start Menu/Desktop shortcuts, uninstaller) instead of only a browser tab, using Electron. Download and install from the GitHub Releases page — no cloning code or manual setup files. First launch asks once for the Supabase connection details.
- Fixed a subtle bug where two people changing stock or a balance at almost the same moment (e.g. two computers selling the last unit of the same part) could silently overwrite each other's change. Stock and balance updates now happen atomically in the database instead of being read-then-written from the app.

## 2026-07-28 — Sales improvements
- Added full invoice editing (previously an invoice could only be viewed or deleted, not corrected).
- Added a "Payment Received" field to Sales invoices, matching how Purchases already track payments to suppliers.
- Made the GST rate on invoices manually editable instead of locked at 18%.
- Brought the Sales list up to a cleaner standard: stats row (revenue, transactions, average order value, top product, outstanding due), search, discount column, and working View/Delete actions (replacing a non-functional "Send" button).
- Removed the extra tab bar on the Sales page (Quotations still reachable via a small link).

## 2026-07-28 — Purchases rework
- Rebuilt Purchases into a one-step "Record Purchase" flow: pick or type a supplier (auto-created if new), add line items, save — stock and what you owe the supplier update immediately.
- File-import purchases (CSV/Excel/PDF/photo) now go through the same one-step flow and correctly save their line items.

## 2026-07-28 — Inventory cleanup
- Removed the Compatibility and Loc. columns from the main Inventory table to reduce clutter (the data is still there and editable — just not shown in the list view).
- Added Margin % and Status columns to the Inventory table.
- Fixed CSV import to auto-detect quantity/cost/selling-price columns and handle files with a title row above the real headers.

## 2026-07-28 — Real stock & balance tracking, reporting
- Fixed stock levels and customer/supplier balances not actually tracking real sales and purchases (they were disconnected from real transactions before this fix).
- Added Aging reports (0-30 / 31-60 / 61-90 / 90+ days) for receivables and payables.
- Added credit limit warnings.
- Removed fabricated/placeholder data from the dashboard and audit log — empty states are now honest instead of showing made-up numbers.

## 2026-07-27 — Multi-company & backend migration
- Migrated the backend to Supabase and added multi-company isolation, laying the groundwork for using this app from more than one computer.

## 2026-07-25 — 2026-07-26 — Initial build
- Initial JDE ERP application built: Next.js 16 + Supabase, core modules (Inventory, Sales, Purchases, Customers, Suppliers, Reports, and more), Gemini-powered AI features (forecasting, insights, daily briefing).
