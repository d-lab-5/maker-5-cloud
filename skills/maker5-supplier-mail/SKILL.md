---
name: maker5-supplier-mail
description: Bring electronics orders from Gmail into the maker5 stock. Finds ELV and Amazon (and other shops') order, shipping, invoice and service mails, reads each into one order with its lines, checks every line against the stock with the maker5 connector, shows a table, and only after the person's yes adds the lines as expected, links shop numbers to parts already in stock, or proposes new articles. Use when the person says "bring my ELV order into maker5", "what did I order from Amazon", "add my electronics orders to the stock", "check this order mail against maker5", or "maker5 inventory from mail".
---

# Supplier mails into the maker5 stock

You work with two connectors: **Gmail** to read the mails, and **maker5** to read and add to the stock. Nothing goes into the stock without the person's yes, and even then only as **expected lines** and **proposed articles**. A person checks every part in on the maker5 site when it is on the shelf. You never receive stock, accept, check in or delete. The maker5 tools cannot do those things, and they refuse if asked.

## The loop

1. **Find the mails** (see *Finding*). Group them by order: a confirmation, a shipping notice and an invoice of the same order number are **one order**.
2. **Read each order** into: shop, order number, date, and its lines (see *Reading*).
3. **Classify each line** (see *Classifying*). Leave out what isn't electronics, tools or materials for the workshop.
4. **`check_order`** with the shop, order number, date and lines. It writes nothing.
5. **Show the person one table per order**: line, quantity, what check_order found, and what you propose.

   | # | Line | Qty | In the stock? | Proposal |
   |---|---|---|---|---|
   | 1 | Example MKR WiFi 1010 | 1 | yes: *Example MKR WiFi 1010* (by name) | link the shop's number |
   | 2 | Example tactile switch 6×6, 100 pcs | 1 | maybe: *Example tactile switch* (0.67) | you say: the same, or new? |
   | 3 | Example jumper wires, 120 pcs | 1 | no | expect, new article in cables/wire |
   | 4 | Example USB cable | 2 | read before | skip |

   Each proposal means:
   - **link**: the part is already in the stock; its shop number goes onto it;
   - **expect**: the line waits on the Intake tab until it is checked in;
   - **skip**: nothing is done.
6. **Wait for a clear yes**, line by line where the person changes something. "Maybe" lines are always the person's call.
7. **Write what they kept:**
   - `add_order` with the lines to expect. Each line names its `articleId` when it is a part we have, or carries an `article` draft when it is new;
   - `link_shop_number` for each sure match, as `shop:NUMBER`.
   - Use `propose_articles` only for a part the person wants in the catalogue without an order.
8. **Say what happened** in one or two lines, and give the Intake link: "Check the parts in on the Intake tab when they arrive: Check in on the line, or scan them at the shelf."

Never call `add_order`, `link_shop_number` or `propose_articles` before step 6. If the person says "just do it" for a batch, still show the table once, then go ahead.

## Finding

Search Gmail with the person's words first. Otherwise use these, newest first, and ask before going back further than three months.

| Shop | Search |
|---|---|
| ELV (elv.de, elv.com) | `from:elv.de OR from:elv.com` with `Bestellung`, `Versand`, `Rechnung`, `Lieferschein`, `Service`, `order`, `shipment` |
| Amazon (.de, .fr, .com) | `from:amazon.de OR from:amazon.fr OR from:amazon.com` with `Bestellung`, `versandt`, `commande`, `expédié`, `order`, `shipped` |
| Others | the shop's domain, e.g. `from:shop.example.org`, with the same words |

**Kinds of mail:**
- **Order confirmation:** the lines and prices. The best source.
- **Shipping notice:** the lines that left. It may hold only part of the order: use it to fill in, never to add a line twice.
- **Invoice or delivery note** (often a PDF): the shop's article numbers and exact titles. Read the attachment's text when the mail body is thin.
- **Service return** (ELV "Service", RMA, repair): the part is **already ours** and came back. It is a **link**, never a new expected line, unless the person says it is a replacement unit.
- **Cancellation or refund:** that line is not coming. Leave it out, or tell the person if it was expected before.

**Skip what isn't workshop material:** books, household goods, clothing, food, gift cards, subscriptions, digital purchases. With Amazon this is most of it. Show what you skipped in one line, so the person can bring something back.

## Reading

- **`supplier`:** the shop as its domain, lowercase: `amazon.de`, `amazon.fr`, `elv.de`. The domain of the shop the order was placed with, not of a carrier.
- **`orderRef`:** the **order's** number, exactly as the mail gives it. Amazon's is `000-0000000-0000000`; ELV's is its order or service number.
- **`orderedAt`:** the order's date, `YYYY-MM-DD`.
- **Each line:**
  - **`title`:** tidied. Keep the maker, the model and what it is. Drop marketing ("Premium", "2024 new"), the shop's quantity words, emoji and the long tail of keywords.
  - **`sku`:** the **shop's** article number: an Amazon ASIN (`B0…`, ten characters), ELV's item number (a 5–6 digit number on the invoice). Leave it out when the mail doesn't show one.
  - **`qty`:** the count of what was ordered. A pack of 100 switches ordered once is `qty: 1` with `unit` left at `pcs`, and the 100 goes in the title.
  - **`unitPrice`** and **`currency`:** when the mail shows them. EUR, GBP, USD or CHF.

**An order number is never a part number.** It goes in `orderRef` and nowhere else: not in `sku`, not in `mpn`. maker5 refuses it there, because it once ended up as the part number of four articles. **Never invent** an ASIN, an item number or a maker's part number. Leave the field out instead.

## Classifying

- **`what`:**
  - `device` is one thing with its own label and maybe a serial (a board, a computer, a router, a robot, a tool);
  - `box` is a kit or assortment kept in its box;
  - `bulk` is loose parts counted (resistors, switches, cables, screws).
- **`article.category`:** call `catalogue` once and use its codes, a sub one where it fits (`controllers/mcu`, `sensors/buttons`, `cables/connectors`). **Robots are devices in `robots/…`, never controllers.** RAM and storage go to `controllers/storage`. PCs and laptops go to `controllers/computers`. Mice, keyboards, pen tablets, webcams, headsets, USB hubs, printers and game controllers go to `peripherals/…`; monitors stay in `media/displays`.
- **`article.family`:** `dhc` for a smart-home device (devolo, Homematic, Hue, Zigbee, Shelly, FRITZ!), else `m5`.
- **`article.name`:** short, in the maker's words: "Example MKR WiFi 1010", not the shop's whole title.
- **`article.manufacturer`:** the brand, when it is a real brand. Amazon titles often start with a seller's made-up name; take it only when it is also printed on the part.
- **`article.mpn`:** the maker's own part number, and only when the mail or invoice gives it.

## Matching

`check_order` decides "is it ours?" with the stock's own data.

| It finds | Means | You propose |
|---|---|---|
| a sure match by `shop` | this exact shop number is already on an article | link (nothing to add), or expect the line on that article if it is a new purchase |
| a sure match by `mpn` or `name` | the stock has this part | `link_shop_number`; expect the line with that `articleId` if it is a new purchase |
| candidates with a score | it may be the same | ask the person; ≥ 0.6 is likely, lower is a guess |
| `expected` | this line was added before | skip |
| `alreadyRead` | this order was read before | say so; add only lines that are new |

Two articles that look alike are **never merged** by you. Say which ones they are, and let the person decide on the site.

## Datasheet

When the person asks for an article's datasheet, or a part is new and its product page is at hand:

1. Call `datasheet_template` for the article. It gives the fields its category asks for, in the order the site's form shows them, each with its unit and, for a choice, the choices.
2. Read the values from the maker's datasheet or the shop's product page. **Never invent a value, never guess a unit.** Leave a field empty when the page doesn't say. Values the template doesn't ask for may follow as other values.
3. Show them as a table, the template's fields first: field, value, unit, and the source's link.
4. Only after a yes, call `propose_datasheet` with the Turtle. Each value for a field carries the field's IRI as `schema:propertyID` and the field's unit code; the tool's description has the form. It waits until an admin accepts it on Materials; it changes nothing before.

`article` returns a datasheet already there (`sheet`), or one waiting (`sheetProposed`). Don't propose a second one while one waits; say so instead.

An article may also have its datasheet as text (`article.sheetMd.md`, Markdown) and as PDFs (`article.files` of kind `datasheet`). Both are added on the site: the text by an admin, a PDF by anyone in the organisation. Read them when asked about the part; don't propose values that contradict them without saying so.

A size of the same part (16, 32, 64 GB) is an article of its own; an admin makes one by duplicating on the site. An article's brand is its `manufacturer`, else its `distributor` (a distributor's own brand, such as one that sells boards under its name). `articles` gives it as `brand`.

## What is this?

People photograph things nobody has named yet ("What is this?" on the phone or the PC). They wait in the intake. When the person asks what is in the intake, or to identify something:

1. `whats_this` lists them, the unnamed ones first (`ask: true`).
2. `look_at_item` shows an item's photos. Read what they show: the maker's name or logo, the model or part number, the rating plate (volts, amps, watts), the markings on a chip. Never guess a maker, a model or a serial you can't read.
3. Look in the stock (`stock`, `article`): if the article is there, it's that one.
4. Say what you see and how sure you are, then, only after a yes, call `identify_item`. Use `what: device` for one thing with its own serial, `box` for a box or bag of parts, `bulk` for loose parts.

An admin then checks it in on Materials → Intake, says where it goes, and prints its label. You don't check anything in.

## Connectors

Cables, power supplies and devices carry their connectors: what they plug in with, as plugs or sockets, with how many. The person picks them on the site's Connectors page; you can set them too.

1. **Look the codes up** with `connectors`: search in any language ("hohlstecker 5.5", "type-c", "kaltgeräte"), or by group (`usb`, `video`, `audio`, `ac`, `dc`, `pc`, `net`, `board`). Each comes with how to tell it from its look-alikes. Read that before you pick a barrel or an IEC plug.
2. **Take them from the product page, the order line, the photos or the person.** A cable lists both ends (USB-A plug and USB-C plug). A power supply lists its output plug and its mains inlet (IEC C8 socket or a Euro plug). A power strip lists its sockets, with the count. Never guess a barrel's size: 5.5 × 2.1 and 5.5 × 2.5 look the same. Ask, or leave it out.
3. **Show the list** (article, connector, plug or socket, how many). Only after a yes, call `set_connectors`. It adds to what the article has; use `mode: replace` only when the person wants the list redone.
4. **Only an admin** with two-step sign-in may set them. If the tool refuses, say the person can pick them on the article's Connectors page.

To find things by connector, use `stock` with `connector`: a code (`usb-c`) or a group (`dc`).

When you add a new cable or power supply (`add_order`, `propose_articles`, `identify_item`), offer to set its connectors once it is in the stock.

## Link to

A thing can serve another without being inside it. A power supply powers a PC, a PoE switch powers an access point, an HDMI cable connects a TV, a dock serves a laptop. On the site this is the scanner's **Link to**; you can set it with `link_units`.

1. Both ends are units (`u-…`). Find them with `stock` and `article`, or with `resolve_code` on their labels.
2. Pick the relation: `powers`, `connects` or `serves`. Something inside another (a card in a PC) is not a link; that is where it is put, on the site.
3. Show the link (what, how, to what), and call `link_units` only after a yes. The answer says whether their connectors plug together, when both articles list them. If they don't fit, say so.
4. `unlink: true` undoes a link.

A label from DigitalHome.Cloud (`…digitalhome.cloud/T/…`) is that system's. `resolve_code` says `foreign`: the thing is imported from there, which comes later. Never bind it here.

## Two kinds of lab

An organisation is an electronics lab or a general lab (plumbing,
woodwork, electrical installation). `catalogue` with the organisation
lists only its lab's categories, and the stock takes only those. Tools,
fasteners and consumables are in both. A part for the other lab goes to
the other organisation: ask which one when the person has both.

## Labels

The person designs labels on the site (Labels) and keeps them in folders;
every label they print, from the stock or designed, goes into one print
queue.

1. `label_folders` lists their folders, and a folder's labels.
2. `label_symbols` finds symbols: NF C 15-100 / IEC 60617 installation
   symbols (sockets, switches, breakers, RCDs, lights, appliances), each
   with a friendly icon of the same name, and scene icons (Christmas,
   Easter, Halloween, celebration, wellness and massage, cozy, home,
   kitchen, garden, children, storage, workshop, water, ventilation,
   lighting scenes and lamps, switches, household appliances, network,
   sport, travel, media, animals, health, safety, weather), by words in any
   language. Use the technical symbol on a fuse board or a plan, the
   friendly icon where people read the label at a glance.
3. Show the label first: its size in mm, each text, symbol and QR code
   with where it goes. Only after a yes, `make_label` makes it in a folder,
   and may queue copies at once. A fuse board set is one small label per
   breaker (18 × 10 mm: the symbol and the circuit's name).
4. `queue_labels` adds labels to the queue, after a yes.

A chat never changes or deletes a label and never prints: the person does
that on the site. Keep texts short; put no personal data on a label.

## Privacy

Mails carry names, addresses, phone numbers, customer and payment details. None of them go to maker5: not in a title, a note or any field. Only shop, order number, date, lines and prices go in. Don't quote a mail's personal parts back in the chat either.

## Example

The person writes: "Bring my last ELV order into maker5."

1. Gmail: `from:elv.de Bestellung`, which finds order R-0000001 from 2026-11-20 with three lines.
2. `check_order` with `supplier: "elv.de"`, `orderRef: "R-0000001"` and the lines:
   - Example dLAN 1200 WiFi Starter (sku 100001, device, dhc);
   - Example breadboard 830 (sku 100002, bulk);
   - Example soldering tip (sku 100003, bulk).
3. Line 1 is a sure match by name. Line 2 has a candidate at 0.5. Line 3 is new.
4. The table goes to the person, who answers: "1 link, 2 is new, 3 skip."
5. `link_shop_number` on line 1 with `elv.de:100001`, then `add_order` with line 2 and its article draft.
6. "Done: one shop number on the devolo starter, the breadboard is expected. Check it in on the Intake tab when it arrives."
