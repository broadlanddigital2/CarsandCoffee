// Event, news and guide pages (and their listing pages), rendered from the database inside the homepage's header and footer.
import { readCard, readGrid, GUIDE_CATS, catOf } from "./cards.js";
import { ORG, E, img, ARROW, q, eventCard, bizCard, EVENT_TYPES, TICKET, money, fmt, nearYou, placesQ } from "./home.js";
import { shell, directions, newsletterHTML, crumbsHTML } from "./pages.js";
import { sanitize, safeUrl } from "./sanitize.js";
import { carsIndex } from "./standard.js";
import { shareBar, galleryOf, galleryHTML } from "./ui.js";
import { findAll } from "./assist.js";
import { basketPage, checkoutPage, shopHome, productPage, categoryPage as shopCategory, shopsIndex, storefront, sellPage, shopSitemap } from "./shop.js";
import { directoryHome, businessPage, servicePage, servicesIndex, regionPage, listYourBusiness, claimPage } from "./directory.js";
export { sanitize };

const SITE = "https://carsandcoffee.uk";
const CLUB = "https://club.carsandcoffee.uk";
const enc = encodeURIComponent;
const partnersQ = () => q("partners?select=slug,name,page_path,logo_path,logo_dark_path&order=sort");
const longDate = (d) => fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const hhmm = (d) => fmt(d, { hour: "2-digit", minute: "2-digit", hour12: false });
const dayKey = (d) => fmt(d, { year: "numeric", month: "2-digit", day: "2-digit" });
const monthLabel = (d) => fmt(d, { month: "long", year: "numeric" });
const plain = (html) => String(html || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();
const clip = (s, n = 155) => (s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s);
const ldLink = (crumbs) => ({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: crumbs.map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + href })) });

// Old Markdown bodies (from before the visual editor) still display.
const mdToHtml = (md) => String(md || "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean).map((b) => {
  const inline = (t) => E(t).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\*(.+?)\*/g, "<em>$1</em>").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
  if (/^### /.test(b)) return `<h3>${inline(b.slice(4))}</h3>`;
  if (/^## /.test(b)) return `<h2>${inline(b.slice(3))}</h2>`;
  if (/^[-*] /m.test(b) && b.split("\n").every((l) => /^[-*] /.test(l))) return `<ul>${b.split("\n").map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
  if (/^> /.test(b)) return `<blockquote>${inline(b.replace(/^> ?/gm, ""))}</blockquote>`;
  return `<p>${inline(b).replace(/\n/g, "<br>")}</p>`;
}).join("");
const body = (row) => (row.body_html ? sanitize(row.body_html) : row.body ? sanitize(mdToHtml(row.body)) : "");

// ---------- routing ----------
export async function loadContent(path) {
  if (path === "/cars") return { kind: "cars" };
  if (path === "/basket") return { kind: "basket" };
  if (path === "/checkout") return { kind: "checkout" };
  const sm = path.match(/^\/(shop|shops)(?:\/([a-z0-9-]+))?(?:\/([a-z0-9-]+))?$/);
  if (sm) return { kind: sm[1], a: sm[2], b: sm[3] };
  const dm = path.match(/^\/directory(?:\/([a-z0-9-]+))?(?:\/([a-z0-9-]+))?$/);
  if (dm) return { kind: "directory", a: dm[1], b: dm[2] };
  const m = path.match(/^\/(events|news|guides|galleries)(?:\/([a-z0-9-]+))?(\.ics)?$/);
  if (!m) return null;
  const [, kind, slug, ics] = m;
  if (ics && kind !== "events") return null;
  return { kind, slug, ics: !!ics };
}
export async function renderContent({ kind, slug, ics }) {
  if (kind === "events") return slug ? (ics ? eventIcs(slug) : eventPage(slug)) : eventsList();
  if (kind === "news") return slug ? (slug === "your-story" ? storyForm() : (await articlePage(slug)) || (await categoryPage(slug))) : newsList();
  if (kind === "galleries") return slug ? galleryPage(slug) : galleriesList();
  if (kind === "cars") return carsIndex();
  if (kind === "directory") { const { a, b, params } = arguments[0];
    if (!a) return directoryHome(params || {});
    if (a === "list-your-business" && !b) return listYourBusiness();
    if (a === "services" && !b) return servicesIndex();
    if (a === "service" && b) return servicePage(b);
    if (a === "region" && b) return regionPage(b);
    if (a === "claim" && b) return claimPage(b);
    return b ? null : businessPage(a); }
  if (kind === "shop") { const { a, b, params } = arguments[0];
    if (!a) return shopHome(params || {});
    if (a === "category" && b) return shopCategory(b);
    if (a === "sell" && !b) return sellPage();
    return b ? null : productPage(a); }
  if (kind === "basket") return basketPage();
  if (kind === "checkout") return checkoutPage();
  if (kind === "shops") { const { a, b } = arguments[0]; return a ? storefront(a, b) : shopsIndex(); }
  if (kind === "search") return searchPage(arguments[0].q);
  if (kind === "guides") return slug ? (await guidePage(slug)) || (await guideCategory(slug)) : guidesList();
  return null;
}

// ---------- events ----------
const evSelect = "*,venue_info:venues(*)";
async function eventPage(slug) {
  const [rows, partners] = await Promise.all([q(`events?select=${evSelect}&slug=eq.${enc(slug)}&limit=1`), partnersQ()]);
  const e = rows[0]; if (!e) return null;
  const now = new Date().toISOString();
  const past = e.ends_at < now;
  const more = await q(`events?select=${evSelect}&ends_at=gte.${now}&id=neq.${e.id}&order=starts_at&limit=3`);
  const v = e.venue_info;
  const type = EVENT_TYPES[e.event_type] || e.event_type;
  const when = dayKey(e.starts_at) === dayKey(e.ends_at) ? `${longDate(e.starts_at)}` : `${longDate(e.starts_at)} to ${longDate(e.ends_at)}`;
  const crumbs = [["Home", "/"], ["Events", "/events"], [e.title, `/events/${e.slug}`]];
  const isFree = !e.price_pence;
  const bookLabel = e.ticket_status === "sold_out" ? "Sold out" : isFree ? "RSVP for free" : "Book tickets";
  const book = past ? `<p class="ep-note">This event has finished. <a href="/events">See upcoming events</a>.</p>`
    : e.ticket_status === "sold_out" ? `<span class="btn ep-book disabled" aria-disabled="true">Sold out</span>`
    : e.ticket_url ? `<a class="btn red ep-book" href="${E(e.ticket_url)}"${/^https?:/.test(e.ticket_url) ? ' target="_blank" rel="noopener"' : ""}>${bookLabel} ${ARROW}</a>`
    : `<p class="ep-note">${isFree ? "RSVP" : "Booking"} opens soon. <a href="#newsletter">Get the newsletter</a> to hear first.</p>`;
  const gcal = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${enc(e.title)}&dates=${icsDate(e.starts_at)}/${icsDate(e.ends_at)}&details=${enc((e.summary || "") + "\n\n" + SITE + "/events/" + e.slug)}&location=${enc(v ? [v.name, v.address_line, v.town, v.postcode].filter(Boolean).join(", ") : e.venue)}`;
  const d = v ? directions(v) : null;
  const addr = v ? [v.address_line, v.town, v.postcode].filter(Boolean).join(", ") || v.county || "" : "";

  const side = `<aside class="ep-card" aria-label="Event details">
    <div class="ep-row"><span class="ep-ic" aria-hidden="true">${IC.cal}</span><div><strong>${E(when)}</strong><span>${hhmm(e.starts_at)} to ${hhmm(e.ends_at)}</span></div></div>
    <div class="ep-row"><span class="ep-ic" aria-hidden="true">${IC.pin}</span><div><strong>${E(v?.name || e.venue)}</strong><span>${E(addr)}${v?.approximate ? " (approximate)" : ""}</span></div></div>
    <div class="ep-row"><span class="ep-ic" aria-hidden="true">${IC.tix}</span><div><strong>${money(e.price_pence)}${e.members_only ? " · Members only" : ""}</strong><span>${E(TICKET[e.ticket_status] || "")}</span></div></div>
    ${book}
    ${past ? "" : `<div class="ep-cal"><span>Add to calendar:</span> <a href="${E(gcal)}" target="_blank" rel="noopener">Google</a> · <a href="/events/${E(e.slug)}.ics">Apple / Outlook</a></div>`}
    ${d ? `<div class="ep-dir"><span>Directions:</span> <a href="${E(d.google)}" target="_blank" rel="noopener">Google Maps</a> · <a href="${E(d.apple)}" target="_blank" rel="noopener">Apple Maps</a> · <a href="${E(d.waze)}" target="_blank" rel="noopener">Waze</a></div>` : ""}
    ${shareBar(`${SITE}/events/${e.slug}`, e.title, { label: "Share" })}
  </aside>`;

  const rich = body(e);
  const main = `<div class="ep-main">
    ${e.summary ? `<p class="ep-lead">${E(e.summary)}</p>` : ""}
    ${rich ? `<div class="rich">${rich}</div>` : `<div class="rich"><p>More details coming soon.</p></div>`}
    ${e.schedule?.length ? `<h2 class="ep-h">On the day</h2><ol class="ep-sched">${e.schedule.map((l) => { const mm = l.match(/^(\d{1,2}[:.]\d{2})\s*[-–:]?\s*(.*)$/); return `<li>${mm ? `<time>${E(mm[1].replace(".", ":"))}</time><span>${E(mm[2])}</span>` : `<span>${E(l)}</span>`}</li>`; }).join("")}</ol>` : ""}
    <div class="ep-two">
      ${e.what_to_bring?.length ? `<div class="lp-panel"><h3>What to bring</h3><ul class="ticks">${e.what_to_bring.map((x) => `<li>${E(x)}</li>`).join("")}</ul></div>` : ""}
      ${e.accessibility || v?.access || v?.parking ? `<div class="lp-panel"><h3>Access and parking</h3>${e.accessibility || v?.access ? `<p>${E(e.accessibility || v.access)}</p>` : ""}${v?.parking ? `<p><strong>Parking:</strong> ${E(v.parking)}</p>` : ""}</div>` : ""}
    </div>
    <div class="ep-first"><div><strong>First time at a meet?</strong> Find out what to expect, from parking to etiquette.</div><a class="btn ghost small" href="/guides/your-first-car-meet">Read the guide</a></div>
  </div>`;

  const mapHTML = v && v.lat != null ? `<section class="lp-sec" id="venue"><div class="wrap"><h2>Getting there</h2>
    <div class="ep-venue"><div id="epmap" class="lp-map ep-map" role="region" aria-label="Map of ${E(v.name)}" data-lat="${v.lat}" data-lng="${v.lng}" data-name="${E(v.name)}"><p>Loading the map…</p></div>
      <div class="lp-panel"><h3>${E(v.name)}</h3><p class="lp-addr">${E(addr)}${v.approximate ? ` <span class="lp-approx">Approximate location</span>` : ""}</p>
        ${v.parking ? `<p><strong>Parking:</strong> ${E(v.parking)}</p>` : ""}${v.access ? `<p><strong>Access:</strong> ${E(v.access)}</p>` : ""}
        <div class="lp-dir"><a class="btn red small" href="${E(d.google)}" target="_blank" rel="noopener">Google Maps</a><a class="btn ghost small" href="${E(d.apple)}" target="_blank" rel="noopener">Apple Maps</a><a class="btn ghost small" href="${E(d.waze)}" target="_blank" rel="noopener">Waze</a></div></div></div>
    <p class="lp-legend">Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors</p>
    ${MAP_SCRIPT}</div></section>` : "";

  const html = [crumbsHTML(crumbs),
    `<section class="phero ep-hero"><img class="bg" src="${E(img(e.image_path) || "/homepage/hero.webp")}" alt="${E(e.image_alt || "")}"><div class="wrap"><span class="eyebrow">${E(type)}${e.county ? ` · ${E(e.town || e.county)}` : ""}</span><h1>${E(e.title)}</h1>
      <p class="ep-when">${E(when)} · ${hhmm(e.starts_at)} to ${hhmm(e.ends_at)} · ${E(v?.name || e.venue)}</p>${past ? `<span class="ep-past">This event has finished</span>` : ""}</div></section>`,
    `<section class="lp-sec ep"><div class="wrap ep-grid">${main}${side}</div></section>`,
    mapHTML,
    more.length ? `<section class="lp-sec"><div class="wrap"><h2>More upcoming events</h2><div class="evs">${more.map(eventCard).join("")}</div><div class="btns" style="margin-top:18px"><a class="btn red" href="/events">See all events ${ARROW}</a></div></div></section>` : "",
    newsletterHTML()].join("\n");

  const loc = v ? { "@type": "Place", name: v.name, address: { "@type": "PostalAddress", streetAddress: v.address_line || undefined, addressLocality: v.town || undefined, postalCode: v.postcode || undefined, addressRegion: v.county || undefined, addressCountry: "GB" },
    ...(v.lat != null && !v.approximate ? { geo: { "@type": "GeoCoordinates", latitude: v.lat, longitude: v.lng } } : {}) } : { "@type": "Place", name: e.venue, address: { "@type": "PostalAddress", addressRegion: e.county || "Norfolk", addressCountry: "GB" } };
  const ld = [ldLink(crumbs), { "@context": "https://schema.org", "@type": "Event", name: e.title, description: e.summary || clip(plain(rich)), startDate: e.starts_at, endDate: e.ends_at,
    eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode", location: loc, image: [e.image_path ? SITE + img(e.image_path) : SITE + "/og-home.jpg"],
    organizer: ORG,
    offers: { "@type": "Offer", price: ((e.price_pence || 0) / 100).toFixed(2), priceCurrency: "GBP", url: e.ticket_url || `${SITE}/events/${e.slug}`, availability: e.ticket_status === "sold_out" ? "https://schema.org/SoldOut" : "https://schema.org/InStock" } }];
  return shell({ title: e.meta_title || `${e.title}, ${fmt(e.starts_at, { day: "numeric", month: "short", year: "numeric" })} | Cars and Coffee UK`, description: e.meta_description || e.summary || clip(plain(rich)) || `${type} at ${e.venue}`,
    path: `/events/${e.slug}`, image: e.image_path, noindex: false, ld, main: html, partners });
}

async function eventsList() {
  const now = new Date().toISOString();
  const [events, partners, places] = await Promise.all([q(`events?select=${evSelect}&ends_at=gte.${now}&order=starts_at&limit=100`), partnersQ(), placesQ()]);
  const types = [...new Set(events.map((e) => e.event_type))];
  const groups = [];
  for (const e of events) { const k = monthLabel(e.starts_at); let g = groups.find((x) => x.k === k); if (!g) groups.push((g = { k, items: [] })); g.items.push(e); }
  const crumbs = [["Home", "/"], ["Events", "/events"]];
  const html = [crumbsHTML(crumbs),
    `<section class="phero"><img class="bg" src="/homepage/hero.webp" alt=""><div class="wrap"><span class="eyebrow">Norfolk and Suffolk</span><h1>Car meets and events</h1><p>Breakfast meets, classic runs, garage nights and race nights. Most morning meets are free: just RSVP and turn up.</p></div></section>`,
    `<section class="lp-sec"><div class="wrap">
      ${nearYou(places)}
      ${types.length > 1 ? `<div class="ev-filter" role="group" aria-label="Filter events"><button class="on" data-f="">All</button>${types.map((t) => `<button data-f="${E(t)}">${E(EVENT_TYPES[t] || t)}</button>`).join("")}</div>` : ""}
      ${groups.length ? groups.map((g) => `<div class="ev-month"><h2>${E(g.k)}</h2><div class="evs">${g.items.map(eventCard).join("")}</div></div>`).join("") : `<p class="lp-empty">No events scheduled right now. Join the newsletter to hear about the next one.</p>`}
      <p class="ev-empty" hidden>No events of that type coming up.</p>
      <script>(function(){var b=document.querySelectorAll('.ev-filter button');b.forEach(function(x){x.onclick=function(){b.forEach(function(y){y.classList.toggle('on',y===x)});var f=x.getAttribute('data-f'),any=false;document.querySelectorAll('.ev-month').forEach(function(m){var n=0;m.querySelectorAll('.ev').forEach(function(c){var s=!f||c.getAttribute('data-type')===f;c.hidden=!s;if(s)n++;});m.hidden=!n;if(n)any=true;});document.querySelector('.ev-empty').hidden=any;};});})();</script>
    </div></section>`,
    `<section class="lp-sec"><div class="wrap ep-first"><div><strong>New to car meets?</strong> Our first-timer's guide covers parking, etiquette and what to bring.</div><a class="btn ghost small" href="/guides/your-first-car-meet">Read the guide</a></div></section>`,
    newsletterHTML()].join("\n");
  const ld = [ldLink(crumbs), { "@context": "https://schema.org", "@type": "ItemList", name: "Upcoming car meets and events", itemListElement: events.map((e, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/events/${e.slug}`, name: e.title })) }];
  return shell({ title: "Car meets and events in Norfolk and Suffolk | Cars and Coffee UK", description: "Upcoming car meets, breakfast meets, classic runs and garage nights across Norfolk and Suffolk. Most morning meets are free.", path: "/events", ld, main: html, partners });
}

const icsDate = (d) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (c) => "\\" + c);
async function eventIcs(slug) {
  const rows = await q(`events?select=${evSelect}&slug=eq.${enc(slug)}&limit=1`);
  const e = rows[0]; if (!e) return null;
  const v = e.venue_info;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Cars and Coffee UK//Events//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${e.id}@carsandcoffee.uk`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(e.starts_at)}`, `DTEND:${icsDate(e.ends_at)}`, `SUMMARY:${icsText(e.title)}`,
    `DESCRIPTION:${icsText((e.summary ? e.summary + "\n\n" : "") + SITE + "/events/" + e.slug)}`, `LOCATION:${icsText(v ? [v.name, v.address_line, v.town, v.postcode].filter(Boolean).join(", ") : e.venue)}`,
    `URL:${SITE}/events/${e.slug}`, ...(v && v.lat != null && !v.approximate ? [`GEO:${v.lat};${v.lng}`] : []), "END:VEVENT", "END:VCALENDAR"];
  return { ics: lines.map((l) => (l.length > 74 ? l.match(/.{1,74}/g).join("\r\n ") : l)).join("\r\n") + "\r\n", filename: `${e.slug}.ics` };
}

// ---------- news ----------
async function articlePage(slug) {
  const [rows, partners] = await Promise.all([q(`articles?select=*&slug=eq.${enc(slug)}&limit=1`), partnersQ()]);
  const a = rows[0]; if (!a) return null;
  const relPaths = (a.related_pages || []).filter((x) => typeof x === "string" && x.startsWith("/")).slice(0, 6);
  const [related, nextRows, relPages, relGuides] = await Promise.all([q(`articles?select=slug,title,category,excerpt,image_path,image_alt,published_at,read_minutes&status=eq.published&id=neq.${a.id}&order=published_at.desc&limit=20`).then((r) => [...r.filter((x) => x.category && x.category === a.category), ...r.filter((x) => x.category !== a.category)].slice(0, 3)),
    q(`events?select=slug,title,starts_at,venue&ends_at=gte.${new Date().toISOString()}&order=starts_at&limit=1`),
    relPaths.filter((x) => !x.startsWith("/guides/")).length ? q(`pages?select=path,title,intro,hero_image_path,hero_image_alt,content&status=eq.published&path=in.(${relPaths.filter((x) => !x.startsWith("/guides/")).map((x) => `"${enc(x)}"`).join(",")})`).catch(() => []) : [],
    relPaths.filter((x) => x.startsWith("/guides/")).length ? q(`guides?select=${GSEL}&status=eq.published&slug=in.(${relPaths.filter((x) => x.startsWith("/guides/")).map((x) => enc(x.slice(8))).join(",")})`).catch(() => []) : []]);
  const nextEv = nextRows[0];
  const rich0 = body(a);
  const aheads = [...rich0.matchAll(/<h2>([\s\S]*?)<\/h2>/g)].map((m, i) => ({ id: "s" + (i + 1), text: plain(m[1]) }));
  let an = 0; const rich = rich0.replace(/<h2>/g, () => `<h2 id="s${++an}">`);
  const spec = (a.spec || []).filter((x) => x && x[0] && x[1]);
  const crumbs = [["Home", "/"], ["News", "/news"], [a.title, `/news/${a.slug}`]];
  const date = a.published_at ? fmt(a.published_at, { day: "numeric", month: "long", year: "numeric" }) : "";
  const url = `${SITE}/news/${a.slug}`;
  const gallery = galleryOf(a.gallery);
  const html = [crumbsHTML(crumbs),
    `<article class="art"><header class="phero art-hero"><img class="bg" src="${E(img(a.image_path) || "/homepage/hero.webp")}" alt="${E(a.image_alt || "")}"><div class="wrap"><span class="eyebrow">${E(a.category || "News")}</span><h1>${E(a.title)}</h1>${a.excerpt ? `<p>${E(a.excerpt)}</p>` : ""}
      <p class="art-meta">${a.author ? `By ${E(a.author)} · ` : ""}${date ? `<time datetime="${E(a.published_at)}">${E(date)}</time>` : ""}${a.read_minutes ? ` · ${a.read_minutes} min read` : ""}${gallery.length ? ` · ${gallery.length} photos` : ""}</p>${shareBar(url, a.title, { light: true })}</div></header>
      <section class="lp-sec"><div class="wrap ep-grid art-grid"><div class="art-main"><div class="rich guide-body">${rich || "<p>Full story coming soon.</p>"}</div>${galleryHTML(gallery, a.title)}<div class="art-end">${shareBar(url, a.title, { label: "Enjoyed this? Share it" })}</div></div>
        <aside class="art-side">
          ${aheads.length > 2 ? `<nav class="ep-card art-toc" aria-label="In this story"><strong>In this story</strong><ol>${aheads.map((h) => `<li><a href="#${h.id}">${E(h.text)}</a></li>`).join("")}</ol></nav>` : ""}
          ${spec.length ? `<div class="ep-card art-spec"><strong>The car</strong><dl>${spec.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join("")}</dl></div>` : ""}
          <div class="ep-card"><div class="art-join"><h3>Into this kind of thing?</h3><p>Join the Cars and Coffee club to share your own car, post photos and chat with members.</p><a class="btn red small" href="${CLUB}/apply">Join the club ${ARROW}</a></div></div>
          ${nextEv ? `<div class="ep-card art-next"><small>Next meet</small><h3><a href="/events/${E(nextEv.slug)}">${E(nextEv.title)}</a></h3><p>${E(longDate(nextEv.starts_at))} · ${E(nextEv.venue)}</p><a class="btn ghost small" href="/events/${E(nextEv.slug)}">See details</a></div>` : ""}
          <div class="ep-card art-tell"><h3>Got a car with a story?</h3><p>Restoration, build, family heirloom or daily classic: we would love to hear about it.</p><a class="btn ghost small" href="/news/your-story">Tell us your story ${ARROW}</a></div>
        </aside></div></section></article>`,
    relPages.length || relGuides.length ? `<section class="lp-sec gd-alt"><div class="wrap"><h2>Related to this story</h2><div class="rc-grid">${[...relGuides.map((g) => readCard(g, "guide")), ...relPages.map((p) => `<a class="rc" href="${E(p.path)}" style="--c:#c00d0d"><span class="rc-ph">${p.hero_image_path ? `<img src="${E(img(p.hero_image_path))}" alt="${E(p.hero_image_alt || "")}" loading="lazy" width="600" height="375">` : ""}<span class="rc-kind">${p.path.startsWith("/cars") ? "Interest" : "Area"}</span></span><span class="rc-b"><small class="rc-k">${E(p.content?.label || "Explore")}</small><strong class="rc-t">${E(p.title)}</strong>${p.content?.strap || p.intro ? `<span class="rc-x">${E(p.content?.strap || p.intro)}</span>` : ""}</span></a>`)].join("")}</div></div></section>` : "",
    related.length ? `<section class="lp-sec"><div class="wrap"><h2>${a.category ? `More ${E(a.category.toLowerCase())} and other stories` : "More stories"}</h2><div class="rc-grid">${related.map(newsCard).join("")}</div><div class="btns" style="margin-top:18px"><a class="btn red" href="/news">All news ${ARROW}</a></div></div></section>` : "",
    newsletterHTML()].join("\n");
  const ld = [ldLink(crumbs), { "@context": "https://schema.org", "@type": "NewsArticle", headline: a.title, description: a.excerpt || clip(plain(rich)), datePublished: a.published_at, mainEntityOfPage: url,
    image: [a.image_path, ...gallery.map((x) => x.src)].filter(Boolean).slice(0, 6).map((x) => (x.startsWith("http") ? x : SITE + img(x))), author: { "@type": a.author && a.author !== "Cars and Coffee team" ? "Person" : "Organization", name: a.author || "Cars and Coffee UK" },
    publisher: ORG }];
  return shell({ title: a.meta_title || `${a.title} | Cars and Coffee UK`, description: a.meta_description || a.excerpt || clip(plain(rich)), path: `/news/${a.slug}`, image: a.image_path || gallery[0]?.src, ld, main: html, partners, ogType: "article", published: a.published_at });
}
const newsCard = (a) => readCard(a, "story");
const newsCardOld = (a) => `<a class="news-card" href="/news/${E(a.slug)}">${a.image_path ? `<img src="${E(img(a.image_path))}" alt="${E(a.image_alt || "")}" loading="lazy" width="600" height="340">` : ""}<div class="pad"><small>${E(a.category || "News")}${a.published_at ? ` · ${E(fmt(a.published_at, { day: "numeric", month: "short", year: "numeric" }))}` : ""}</small><h3>${E(a.title)}</h3>${a.excerpt ? `<p>${E(a.excerpt)}</p>` : ""}<span class="more">Read more ${ARROW}</span></div></a>`;

async function storyForm() {
  const partners = await partnersQ();
  const crumbs = [["Home", "/"], ["News", "/news"], ["Tell us your story", "/news/your-story"]];
  const html = [crumbsHTML(crumbs),
    `<section class="lp-sec news-top"><div class="wrap ep-grid"><div><span class="eyebrow red">Share your car</span><h1 class="page-h1">Tell us your story</h1><p class="lp-lead">Restorations, builds, cars handed down through families, track projects or the classic you drive every day. Tell us about it and we may feature it in our stories.</p>
      <form class="story-f" id="story-f" novalidate><div class="story-row"><label>Your name<input name="name" required maxlength="120" autocomplete="name"></label><label>Email<input name="email" type="email" required maxlength="200" autocomplete="email"></label></div>
      <div class="story-row"><label>Your car<input name="car" maxlength="160" placeholder="e.g. 1979 VW Golf GTI"></label><label>Town<input name="town" maxlength="80" placeholder="e.g. Dereham"></label></div>
      <label>Your story<textarea name="story" rows="8" required minlength="40" maxlength="6000" placeholder="How did you find the car? What have you done to it? What do you love about it?"></textarea></label>
      <label>Link to photos (optional)<input name="photos" type="url" maxlength="500" placeholder="A shared album or folder link"></label>
      <label class="story-ck"><input type="checkbox" name="consent" required> I'm happy for Cars and Coffee UK to contact me about my story. We won't publish anything without checking with you first.</label>
      <input type="text" name="cc_hp" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
      <button class="btn red" type="submit">Send my story ${ARROW}</button><p class="story-msg" role="status" hidden></p></form></div>
      <aside class="art-side"><div class="ep-card"><h3>What happens next?</h3><ol class="story-steps"><li>We read every story.</li><li>If it's a good fit, we'll get in touch to arrange photos and a chat.</li><li>You check the write-up before it goes live.</li></ol></div></aside></div></section>`,
    `<script>(function(){var f=document.getElementById('story-f'),m=f.querySelector('.story-msg');f.onsubmit=function(e){e.preventDefault();var d=Object.fromEntries(new FormData(f));d.consent=!!f.consent.checked;
      if(!f.checkValidity()){f.reportValidity();return;}var b=f.querySelector('button');b.disabled=true;
      fetch('/api/story',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json()}).then(function(r){m.hidden=false;if(r.ok){f.reset();m.textContent="Thanks! We've got your story and will be in touch.";m.className='story-msg ok';}else{m.textContent=r.error||'Sorry, that did not send.';m.className='story-msg err';}b.disabled=false;}).catch(function(){m.hidden=false;m.textContent='Sorry, that did not send. Please try again.';b.disabled=false;});};})();</script>`,
    newsletterHTML()].join("\n");
  return shell({ title: "Tell us your car's story | Cars and Coffee UK", description: "Share your restoration, build or classic car story with Cars and Coffee UK in Norfolk and Suffolk. We may feature it in our stories.", path: "/news/your-story", ld: [ldLink(crumbs)], main: html, partners });
}
async function newsList() {
  const [arts, partners] = await Promise.all([q("articles?select=slug,title,category,excerpt,image_path,image_alt,published_at,read_minutes,featured&order=published_at.desc&limit=60"), partnersQ()]);
  const crumbs = [["Home", "/"], ["News", "/news"]];
  const [lead, ...rest] = arts;
  const cats = [...new Set(arts.map((a) => a.category).filter(Boolean))];
  const html = [crumbsHTML(crumbs),
    `<section class="lp-sec news-top"><div class="wrap"><span class="eyebrow red">From the club</span><h1 class="page-h1">News and stories</h1><p class="lp-lead">Restorations, racing, members' cars and practical guides from the Cars and Coffee community.</p>
      ${lead ? `<a class="news-lead" href="/news/${E(lead.slug)}">${lead.image_path ? `<img src="${E(img(lead.image_path))}" alt="${E(lead.image_alt || "")}" width="900" height="500">` : ""}<div class="pad"><small>${E(lead.category || "News")} · ${E(fmt(lead.published_at, { day: "numeric", month: "long", year: "numeric" }))}</small><h2>${E(lead.title)}</h2>${lead.excerpt ? `<p>${E(lead.excerpt)}</p>` : ""}<span class="more">Read the story ${ARROW}</span></div></a>` : `<p class="lp-empty">No stories yet.</p>`}
    </div></section>`,
    rest.length ? `<section class="lp-sec"><div class="wrap">${cats.length > 1 ? `<div class="ev-filter" role="group" aria-label="Filter stories"><button class="on" data-c="">All</button>${cats.map((c) => `<button data-c="${E(c)}">${E(c)}</button>`).join("")}</div>` : ""}
      <div class="rc-grid">${rest.map((a) => newsCard(a).replace('data-c="story"', `data-c="${E(a.category || "")}"`)).join("")}</div>
      <script>(function(){var b=document.querySelectorAll('.ev-filter button');b.forEach(function(x){x.onclick=function(){b.forEach(function(y){y.classList.toggle('on',y===x)});var c=x.getAttribute('data-c');document.querySelectorAll('.rc[data-c]').forEach(function(n){n.hidden=c&&n.getAttribute('data-c')!==c;});};});})();</script></div></section>` : "",
    `<section class="lp-sec gd-alt"><div class="wrap story-cta"><div><h2>Got a car with a story?</h2><p>Tell us about your restoration, build or favourite classic. We may feature it here.</p></div><a class="btn red" href="/news/your-story">Tell us your story ${ARROW}</a></div></section>`,
    newsletterHTML()].join("\n");
  const ld = [ldLink(crumbs), { "@context": "https://schema.org", "@type": "CollectionPage", name: "News and stories", url: `${SITE}/news` }];
  return shell({ title: "Car news and stories | Cars and Coffee UK", description: "Restorations, racing, members' cars and practical classic car guides from the Cars and Coffee community in Norfolk and Suffolk.", path: "/news", ld, main: html, partners });
}

// ---------- guides ----------
async function guidePage(slug) {
  const [rows, partners] = await Promise.all([q(`guides?select=*&slug=eq.${enc(slug)}&limit=1`), partnersQ()]);
  const g = rows[0]; if (!g) return null;
  const now = new Date().toISOString();
  const rel = g.related || {};
  const words = (g.match || []).map((w) => String(w).toLowerCase().replace(/[^a-z0-9 ]/g, "")).filter(Boolean).slice(0, 5);
  let [others, next, pages, listings, places] = await Promise.all([
    q(`guides?select=${GSEL}&status=eq.published&order=sort&limit=100`).catch(() => []),
    words.length ? q(`events?select=${evSelect}&ends_at=gte.${now}&or=(${words.flatMap((w) => [`title.ilike.*${enc(w)}*`, `summary.ilike.*${enc(w)}*`]).join(",")})&order=starts_at&limit=3`).catch(() => []) : q(`events?select=${evSelect}&ends_at=gte.${now}&order=starts_at&limit=3`).catch(() => []),
    (rel.pages || []).length ? q(`pages?select=path,title,intro,hero_image_path,hero_image_alt,content&status=eq.published&path=in.(${rel.pages.map((x) => `"${enc(x)}"`).join(",")})`).catch(() => []) : [],
    (rel.services || []).length ? q(`directory_listings?select=slug,name,services,town,image_path,image_alt,featured&or=(${rel.services.map((s) => `services.cs.{${enc(s)}}`).join(",")})&order=featured.desc&limit=3`).catch(() => []) : [],
    rel.towns ? q("pages?select=path,county,town&page_type=eq.location&status=eq.published&county=not.is.null&order=county,town.nullsfirst").catch(() => []) : []]);
  const allG = others; const same = allG.filter((x) => x.category && x.category === g.category);
  const idx = same.findIndex((x) => x.slug === g.slug); const nextG = same.length > 1 ? same[(idx + 1) % same.length] : allG.find((x) => x.slug !== g.slug);
  others = [...same.filter((x) => x.slug !== g.slug && x.slug !== nextG?.slug), ...allG.filter((x) => x.category !== g.category && x.slug !== nextG?.slug)].slice(0, 3);
  const rich = body(g);
  const heads = [...rich.matchAll(/<h2>([\s\S]*?)<\/h2>/g)].map((m, i) => ({ id: "s" + (i + 1), text: plain(m[1]) }));
  let n = 0; const withIds = rich.replace(/<h2>/g, () => `<h2 id="s${++n}">`);
  const gc = catOf(g.category);
  const crumbs = gc ? [["Home", "/"], ["Guides", "/guides"], [gc.label, `/guides/${gc.slug}`], [g.title, `/guides/${g.slug}`]] : [["Home", "/"], ["Guides", "/guides"], [g.title, `/guides/${g.slug}`]];
  const relPages = (rel.pages || []).map((x) => pages.find((p) => p.path === x)).filter(Boolean);
  const kp = (g.key_points || []).filter(Boolean);
  const faqs = (g.faqs || []).filter((x) => x && x[0] && x[1]);
  const updated = g.updated_at ? fmt(g.updated_at, { day: "numeric", month: "long", year: "numeric" }) : "";
  const sec = (id, title, inner, cls = "") => `<section class="lp-sec gd-sec ${cls}" id="${id}"><div class="wrap"><h2>${E(title)}</h2>${inner}</div></section>`;
  const html = [crumbsHTML(crumbs),
    `<section class="gd2-hero" style="--gc:${gc ? gc.color : "#c00d0d"}"><div class="wrap gd2-hero-in"><div class="gd2-txt">
      <a class="gd2-cat" href="${gc ? `/guides/${gc.slug}` : "/guides"}">${E(gc ? gc.label : "Guide")}</a><h1>${E(g.title)}</h1>${g.intro ? `<p class="gd2-intro">${E(g.intro)}</p>` : ""}
      <ul class="gd2-meta">${g.read_minutes ? `<li>${GI.clock}${g.read_minutes} min read</li>` : ""}${heads.length ? `<li>${GI.list}${heads.length} sections</li>` : ""}${updated ? `<li>${GI.cal}Updated ${E(updated)}</li>` : ""}<li>${GI.user}${E(g.author || "Cars and Coffee team")}</li></ul>
      <div class="btns">${heads.length ? `<a class="btn red" href="#s1">Start reading ${ARROW}</a>` : ""}${(g.body_html || "").includes("g-check") ? `<a class="btn ghost" href="#" data-jump="g-check">Jump to the checklist</a>` : faqs.length ? `<a class="btn ghost" href="#faq">Read the FAQs</a>` : ""}</div></div>
      <figure class="gd2-pic">${g.image_path ? `<img src="${E(img(g.image_path))}" alt="${E(g.image_alt || "")}" fetchpriority="high" width="1200" height="675">` : `<span class="gd2-fb">${gc ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${gc.icon}</svg>` : ""}<b>${E(gc ? gc.label : "Guide")}</b></span>`}</figure></div></section>`,
    kp.length ? `<section class="gd2-key" style="--gc:${gc ? gc.color : "#c00d0d"}"><div class="wrap"><div class="gd2-key-in"><strong>Key points</strong><ul>${kp.map((x) => `<li>${E(x)}</li>`).join("")}</ul></div></div></section>` : "",
    `<section class="lp-sec gd-main" style="--gc:${gc ? gc.color : "#c00d0d"}"><div class="wrap guide-grid">
      ${heads.length > 2 ? `<nav class="guide-toc gd-toc" aria-label="In this guide"><details open><summary><strong>In this guide</strong></summary><ol>${heads.map((h) => `<li><a href="#${h.id}">${E(h.text)}</a></li>`).join("")}</ol></details><div class="gd-prog" aria-hidden="true"><span></span></div>${faqs.length ? `<a class="gd-toc-faq" href="#faq">FAQs</a>` : ""}</nav>` : "<div></div>"}
      <div class="gd-col">
      <div class="rich guide-body">${withIds || "<p>Coming soon.</p>"}</div>
      <div class="gd-help" data-slug="${E(g.slug)}"><strong>Was this guide helpful?</strong><div class="gd-help-b"><button type="button" data-h="1">Yes</button><button type="button" data-h="0">Not really</button></div><form class="gd-help-f" hidden><label for="gd-hc">What could we add or explain better?</label><textarea id="gd-hc" rows="3" maxlength="1000"></textarea><button class="btn red small" type="submit">Send</button></form><p class="gd-help-t" hidden>Thanks for your feedback.</p></div>
      <div class="gd-share">${shareBar(`${SITE}/guides/${g.slug}`, g.title, { label: "Share this guide" })}<button type="button" class="btn ghost small gd-print" onclick="print()">Print or save as PDF</button></div>
      ${nextG ? `<a class="gd2-next" href="/guides/${E(nextG.slug)}"><small>Next guide${catOf(nextG.category) ? ` · ${E(catOf(nextG.category).label)}` : ""}</small><strong>${E(nextG.title)}</strong><span>${E(nextG.intro || "")}</span><b>${ARROW}</b></a>` : ""}
      <div class="gd2-about"><strong>About this guide</strong><p>Written by ${E(g.author || "the Cars and Coffee team")}, local enthusiasts who run meets and drives across Norfolk and Suffolk. ${updated ? `Last checked ${E(updated)}. ` : ""}Spotted something out of date? <a href="mailto:hello@carsandcoffee.uk?subject=${encodeURIComponent("Guide: " + g.title)}">Let us know</a>.</p></div></div></div></section>`,
    relPages.length ? sec("related", "Related to this guide", `<div class="gd-rel">${relPages.map((p) => `<a class="gd-rel-c" href="${E(p.path)}">${p.hero_image_path ? `<img src="${E(img(p.hero_image_path))}" alt="${E(p.hero_image_alt || "")}" loading="lazy" width="600" height="375">` : ""}<span class="pad"><small>${E(p.content?.label || (p.path.startsWith("/cars") ? "Interest" : "Page"))}</small><strong>${E(p.title)}</strong>${p.content?.strap || p.intro ? `<span>${E(p.content?.strap || p.intro)}</span>` : ""}</span></a>`).join("")}</div>`) : "",
    listings.length ? sec("specialists", "Local specialists", `<div class="bizs">${listings.map(bizCard).join("")}</div><div class="btns" style="margin-top:18px"><a class="btn red" href="/directory">Browse the directory ${ARROW}</a></div>`, "gd-alt") : "",
    next.length ? sec("events", words.length ? "Coming up" : "Ready for your first meet?", `<div class="evs">${next.map(eventCard).join("")}</div><div class="btns" style="margin-top:18px"><a class="btn red" href="/events">See all events ${ARROW}</a></div>`) : "",
    places.length ? sec("near", "Near you", `<div class="lp-chips">${places.map((h) => `<a class="lp-chip" href="${E(h.path)}">${E(h.town || h.county)}</a>`).join("")}</div>`, "gd-alt") : "",
    faqs.length ? sec("faq", "Frequently asked questions", `<div class="lp-faq">${faqs.map(([qq, a]) => `<details><summary>${E(qq)}</summary><p>${E(a)}</p></details>`).join("")}</div>`) : "",
    others.length ? sec("more", gc ? `More ${gc.label.toLowerCase()} guides` : "More guides", `<div class="rc-grid">${others.map(guideCard).join("")}</div>`, "gd-alt") : "",
    newsletterHTML(),
    `<script>(function(){var b=document.querySelector('.guide-body'),bar=document.querySelector('.gd-prog span');if(!b||!bar)return;var t=false;function u(){t=false;var r=b.getBoundingClientRect(),h=r.height-innerHeight*0.6,p=Math.min(1,Math.max(0,-r.top/(h>0?h:1)));bar.style.width=(p*100).toFixed(1)+'%';}addEventListener('scroll',function(){if(!t){t=true;requestAnimationFrame(u);}},{passive:true});u();
      var slug=document.querySelector('.gd-help')&&document.querySelector('.gd-help').dataset.slug,KEY='gck:'+slug,saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){}
      document.querySelectorAll('.guide-body aside.g-check').forEach(function(box,bi){var lis=[].slice.call(box.querySelectorAll('li'));if(!lis.length)return;box.classList.add('live');var pr=document.createElement('p');pr.className='g-check-p';box.appendChild(pr);
        function upd(){var n=lis.filter(function(l){return l.classList.contains('done')}).length;pr.textContent=n+' of '+lis.length+' done'+(n===lis.length?' ✓':'');}
        lis.forEach(function(li,i){var k=bi+'-'+i;li.setAttribute('role','checkbox');li.tabIndex=0;if(saved[k])li.classList.add('done');li.setAttribute('aria-checked',!!saved[k]);
          function t(){li.classList.toggle('done');var on=li.classList.contains('done');li.setAttribute('aria-checked',on);saved[k]=on;try{localStorage.setItem(KEY,JSON.stringify(saved))}catch(e){}upd();}
          li.addEventListener('click',t);li.addEventListener('keydown',function(e){if(e.key===' '||e.key==='Enter'){e.preventDefault();t();}});});upd();});
      var h=document.querySelector('.gd-help');if(h){var send=function(v,c){fetch('/api/guide-feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:slug,helpful:v,comment:c||''})}).catch(function(){});};
        h.querySelectorAll('[data-h]').forEach(function(b){b.onclick=function(){var v=b.dataset.h==='1';h.querySelector('.gd-help-b').hidden=true;if(v){send(true);h.querySelector('.gd-help-t').hidden=false;}else{h.querySelector('.gd-help-f').hidden=false;}};});
        h.querySelector('.gd-help-f').onsubmit=function(e){e.preventDefault();send(false,h.querySelector('textarea').value);this.hidden=true;h.querySelector('.gd-help-t').hidden=false;};}
      document.querySelectorAll('.guide-body aside[class^="g-calc"]').forEach(function(box){var kind=box.className.replace('g-calc-','');var gbp=function(n){return '£'+Math.round(n).toLocaleString('en-GB')};
        var cfg={budget:['Purchase price','10 to 20 percent first-year fund',function(p){return 'Keep '+gbp(p*0.1)+' to '+gbp(p*0.2)+' aside for the first year, so plan on '+gbp(p*1.1)+' to '+gbp(p*1.2)+' in total.'}],
          restoration:['Estimated restoration cost','20 percent contingency',function(p){return 'Add a contingency of '+gbp(p*0.2)+', so budget '+gbp(p*1.2)+' in total.'}]}[kind];if(!cfg)return;
        var t=box.textContent.trim();box.innerHTML='<strong>'+(box.querySelector('strong')?box.querySelector('strong').textContent:'Budget calculator')+'</strong><label>'+cfg[0]+' (£) <input type="number" min="0" step="100" inputmode="numeric" placeholder="e.g. 12000"></label><p class="g-calc-r" aria-live="polite">Enter an amount to see the '+cfg[1]+'.</p>';
        var inp=box.querySelector('input'),r=box.querySelector('.g-calc-r');inp.oninput=function(){var v=+inp.value;r.textContent=v>0?cfg[2](v):'Enter an amount to see the '+cfg[1]+'.';};});
      document.querySelectorAll('[data-jump]').forEach(function(a){a.onclick=function(e){e.preventDefault();var t=document.querySelector('.guide-body aside.'+a.dataset.jump);if(t)t.scrollIntoView({behavior:'smooth',block:'center'});};});
      if(innerWidth<900){var d=document.querySelector('.gd-toc details');if(d)d.open=false;}
      var links=[].slice.call(document.querySelectorAll('.gd-toc ol a')),hs=links.map(function(a){return document.getElementById(a.getAttribute('href').slice(1));});function spy(){var on=-1;for(var i=0;i<hs.length;i++){if(hs[i]&&hs[i].getBoundingClientRect().top<140)on=i;}links.forEach(function(a,i){a.classList.toggle('on',i===on);});}addEventListener('scroll',spy,{passive:true});spy();})();</script>`].join("\n");
  const ld = [ldLink(crumbs), { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.intro || clip(plain(rich)), dateModified: g.updated_at, datePublished: g.created_at, mainEntityOfPage: `${SITE}/guides/${g.slug}`,
    image: g.image_path ? [SITE + img(g.image_path)] : undefined, author: g.author ? { "@type": "Person", name: g.author } : ORG, publisher: ORG }];
  if (faqs.length) ld.push({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faqs.map(([qq, a]) => ({ "@type": "Question", name: qq, acceptedAnswer: { "@type": "Answer", text: a } })) });
  return shell({ title: g.meta_title || `${g.title} | Cars and Coffee UK`, description: g.meta_description || g.intro || clip(plain(rich)), path: `/guides/${g.slug}`, image: g.image_path, ld, main: html, partners, ogType: "article" });
}
const guideCard = (g) => readCard(g, "guide");
const GI = { clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>', list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>', cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>', user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>' };
const GSEL = "slug,title,intro,image_path,image_alt,category,read_minutes,updated_at,sort";
const START = ["your-first-car-meet", "before-you-buy-a-classic", "your-first-track-day-at-snetterton"];
const guideSearch = (ph) => `<div class="gh-search"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" id="gh-q" placeholder="${E(ph)}" aria-label="Search guides" autocomplete="off"></div>`;
const GH_SCRIPT = `<script>(function(){var q=document.getElementById('gh-q'),tabs=[].slice.call(document.querySelectorAll('.gh-tabs [data-t]')),cur='';
  function run(){var v=(q&&q.value||'').trim().toLowerCase(),n=0,sec=[].slice.call(document.querySelectorAll('[data-sec]'));
    document.querySelectorAll('.gh-body .rc').forEach(function(c){var ok=(!cur||c.dataset.c===cur)&&(!v||c.dataset.s.indexOf(v)>-1);c.hidden=!ok;if(ok)n++;});
    sec.forEach(function(s){s.hidden=!s.querySelector('.rc:not([hidden])');});var st=document.querySelector('.gh-start');if(st)st.hidden=!!(v||cur);
    var e=document.getElementById('gh-none');if(e)e.hidden=n>0;}
  tabs.forEach(function(t){t.addEventListener('click',function(ev){ev.preventDefault();cur=t.dataset.t;tabs.forEach(function(x){x.classList.toggle('on',x===t);x.setAttribute('aria-pressed',x===t);});run();});});
  if(q)q.addEventListener('input',run);})();</script>`;
async function guidesList() {
  const [guides, partners, interests] = await Promise.all([q(`guides?select=${GSEL}&status=eq.published&order=sort`), partnersQ(),
    q("pages?select=path,title&page_type=eq.sector&status=eq.published&path=not.like./cars/*/*&order=title").catch(() => [])]);
  const crumbs = [["Home", "/"], ["Guides", "/guides"]];
  const by = (c) => guides.filter((g) => g.category === c.key);
  const cats = GUIDE_CATS.filter((c) => by(c).length);
  const start = START.map((s) => guides.find((g) => g.slug === s)).filter(Boolean);
  const html = [crumbsHTML(crumbs),
    `<section class="gh-hero"><div class="wrap"><span class="eyebrow red">Know-how</span><h1 class="page-h1">Car guides</h1><p class="lp-lead">Practical, local advice from the Cars and Coffee community: buying, owning, caring for and enjoying your car in Norfolk and Suffolk.</p>
      ${guideSearch(`Search ${guides.length} guides, e.g. MOT, track day, ceramic`)}
      <nav class="gh-tabs" aria-label="Guide categories"><a href="/guides" data-t="" class="on" aria-pressed="true">All <span>${guides.length}</span></a>${cats.map((c) => `<a href="/guides/${c.slug}" data-t="${c.slug}" aria-pressed="false" style="--c:${c.color}">${E(c.label)} <span>${by(c).length}</span></a>`).join("")}</nav></div></section>`,
    `<div class="gh-body">`,
    start.length ? `<section class="lp-sec gh-start"><div class="wrap"><div class="gh-head"><h2>Start here</h2><p>Three guides most people read first.</p></div>${readGrid(start.map(guideCard))}</div></section>` : "",
    ...cats.map((c, i) => `<section class="lp-sec gh-cat${i % 2 ? "" : " gd-alt"}" id="${c.slug}" data-sec><div class="wrap"><div class="gh-head"><span class="gh-ic" style="--c:${c.color}"></span><div><h2>${E(c.label)} guides</h2><p>${E(c.blurb)}</p></div><a class="sx-more" href="/guides/${c.slug}">All ${E(c.label.toLowerCase())} guides ${ARROW}</a></div>${readGrid(by(c).map(guideCard))}</div></section>`),
    `<div class="wrap"><p class="lp-empty" id="gh-none" hidden>No guides match that search. Try another word, or <a href="/news">browse our stories</a>.</p></div></div>`,
    interests.length ? `<section class="lp-sec"><div class="wrap"><h2>Explore by interest</h2><div class="lp-chips">${interests.map((x) => `<a class="lp-chip" href="${E(x.path)}">${E(x.title)}</a>`).join("")}</div></div></section>` : "",
    GH_SCRIPT, newsletterHTML()].join("\n");
  const ld = [ldLink(crumbs), { "@context": "https://schema.org", "@type": "CollectionPage", name: "Car guides", url: `${SITE}/guides`, hasPart: cats.map((c) => ({ "@type": "CollectionPage", name: `${c.label} guides`, url: `${SITE}/guides/${c.slug}` })) },
    { "@context": "https://schema.org", "@type": "ItemList", itemListElement: guides.map((x, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + "/guides/" + x.slug, name: x.title })) }];
  return shell({ title: "Car guides: buying, ownership, care and driving | Cars and Coffee UK", description: "Practical car guides for Norfolk and Suffolk: buying a classic, MOT and tax rules, storage, detailing, PPF, track days at Snetterton, green laning and more.", path: "/guides", ld, main: html, partners });
}
async function guideCategory(slug) {
  const c = GUIDE_CATS.find((x) => x.slug === slug); if (!c) return null;
  const [guides, all, partners] = await Promise.all([q(`guides?select=${GSEL}&status=eq.published&category=eq.${enc(c.key)}&order=sort`), q("guides?select=category&status=eq.published"), partnersQ()]);
  if (!guides.length) return null;
  const counts = Object.fromEntries(GUIDE_CATS.map((x) => [x.slug, all.filter((g) => g.category === x.key).length]));
  const crumbs = [["Home", "/"], ["Guides", "/guides"], [`${c.label}`, `/guides/${c.slug}`]];
  const html = [crumbsHTML(crumbs),
    `<section class="gh-hero"><div class="wrap"><span class="eyebrow" style="color:${c.color}">Guides</span><h1 class="page-h1">${E(c.label)} guides</h1><p class="lp-lead">${E(c.blurb)}</p>${guideSearch(`Search ${c.label.toLowerCase()} guides`)}
      <nav class="gh-tabs" aria-label="Guide categories"><a href="/guides">All guides</a>${GUIDE_CATS.filter((x) => counts[x.slug]).map((x) => `<a href="/guides/${x.slug}"${x.slug === c.slug ? ' class="on" aria-current="page"' : ""} style="--c:${x.color}">${E(x.label)} <span>${counts[x.slug]}</span></a>`).join("")}</nav></div></section>`,
    `<div class="gh-body"><section class="lp-sec" data-sec><div class="wrap">${readGrid(guides.map(guideCard))}<p class="lp-empty" id="gh-none" hidden>No guides match that search.</p></div></section></div>`,
    GH_SCRIPT, newsletterHTML()].join("\n");
  const ld = [ldLink(crumbs), { "@context": "https://schema.org", "@type": "CollectionPage", name: `${c.label} guides`, url: `${SITE}/guides/${c.slug}` },
    { "@context": "https://schema.org", "@type": "ItemList", itemListElement: guides.map((x, i) => ({ "@type": "ListItem", position: i + 1, url: SITE + "/guides/" + x.slug, name: x.title })) }];
  return shell({ title: `${c.label} car guides | Cars and Coffee UK`, description: `${c.blurb} ${guides.length} practical guides from Cars and Coffee UK in Norfolk and Suffolk.`, path: `/guides/${c.slug}`, ld, main: html, partners });
}

// ---------- shared ----------

const IC = {
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s7-7.5 7-13a7 7 0 0 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  tix: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/></svg>',
};
const MAP_SCRIPT = `<script>(function(){var el=document.getElementById('epmap');if(!el)return;var started=false;
  function css(h){var l=document.createElement('link');l.rel='stylesheet';l.href=h;document.head.appendChild(l);}
  function js(srcs,cb){var s=document.createElement('script');s.src=srcs[0];s.onload=cb;s.onerror=function(){if(srcs.length>1)js(srcs.slice(1),cb);else el.innerHTML='<p>The map could not load. Use the directions buttons.</p>';};document.head.appendChild(s);}
  function draw(){var lat=+el.dataset.lat,lng=+el.dataset.lng;el.innerHTML='';var map=L.map(el,{scrollWheelZoom:false}).setView([lat,lng],13);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);
    L.circleMarker([lat,lng],{radius:11,color:'#fff',weight:3,fillColor:'#c00d0d',fillOpacity:1}).addTo(map).bindPopup(el.dataset.name.replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]}));}
  function start(){if(started)return;started=true;css('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');js(['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js','https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js'],draw);}
  if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){if(es[0].isIntersecting){io.disconnect();start();}},{rootMargin:'300px'});io.observe(el);}else start();})();</script>`;

// ---------- sitemap (published, indexable pages only) ----------
export async function sitemap() {
  const now = new Date().toISOString();
  const [gals, biz, svcs] = await Promise.all([q("gallery_items?select=slug").catch(() => []), q("directory_listings?select=slug,updated_at").catch(() => []), q("directory_services?select=slug").catch(() => [])]);
  const [evs, arts, guides, pages] = await Promise.all([
    q(`events?select=slug,created_at,ends_at&ends_at=gte.${now}`), q("articles?select=slug,published_at"), q("guides?select=slug,updated_at"),
    q("pages?select=path,updated_at,noindex&status=eq.published&noindex=eq.false")]);
  const d = (x) => String(x || now).slice(0, 10);
  const urls = [["/", now, "daily", "1.0"], ["/events", now, "daily", "0.9"], ["/news", now, "daily", "0.7"], ["/guides", now, "weekly", "0.5"], ["/galleries", now, "weekly", "0.4"], ["/directory", now, "weekly", "0.8"], ["/directory/services", now, "monthly", "0.5"], ["/directory/list-your-business", now, "monthly", "0.5"],
    ...biz.map((b) => [`/directory/${b.slug}`, b.updated_at, "monthly", "0.6"]), ...svcs.map((s) => [`/directory/service/${s.slug}`, now, "weekly", "0.6"]), ["/cars", now, "monthly", "0.5"], ...gals.map((g) => [`/galleries/${g.slug}`, now, "monthly", "0.3"]),
    ...evs.map((e) => [`/events/${e.slug}`, e.created_at, "weekly", "0.8"]), ...arts.map((a) => [`/news/${a.slug}`, a.published_at, "monthly", "0.6"]),
    ...guides.map((g) => [`/guides/${g.slug}`, g.updated_at, "monthly", "0.6"]), ...pages.map((p) => [p.path, p.updated_at, "weekly", "0.7"]), ...(await shopSitemap().catch(() => []))];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, m, f, pr]) => `  <url><loc>${SITE}${E(u)}</loc><lastmod>${d(m)}</lastmod><changefreq>${f}</changefreq><priority>${pr}</priority></url>`).join("\n")}\n</urlset>\n`;
}

// ---------- news categories (/news/technical, /news/wec, /news/features) ----------
const catSlug = (s) => String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const CAT_ALIASES = { wec: ["wec", "endurance", "le mans"], features: null };
async function categoryPage(slug) {
  const all = await q("articles?select=slug,title,category,excerpt,image_path,image_alt,published_at,featured&order=published_at.desc&limit=200");
  let list, name;
  if (slug === "features") { list = all.filter((a) => a.featured || /feature|people|restoration/i.test(a.category || "")); name = "Features"; }
  else {
    const al = CAT_ALIASES[slug];
    list = all.filter((a) => catSlug(a.category) === slug || (al && al.some((x) => (a.category || "").toLowerCase().includes(x))));
    name = list[0]?.category || (slug === "wec" ? "WEC and endurance" : null);
  }
  if (!name) return null;
  const partners = await partnersQ();
  const cats = [...new Set(all.map((a) => a.category).filter(Boolean))];
  const crumbs = [["Home", "/"], ["News", "/news"], [name, `/news/${slug}`]];
  const main = [crumbsHTML(crumbs), `<section class="lp-sec news-top"><div class="wrap"><span class="eyebrow red">News</span><h1 class="page-h1">${E(name)}</h1>
    <div class="ev-filter" role="navigation" aria-label="News categories"><a class="${""}" href="/news">All</a>${cats.map((x) => `<a class="${catSlug(x) === slug ? "on" : ""}" href="/news/${catSlug(x)}">${E(x)}</a>`).join("")}</div>
    ${list.length ? `<div class="rc-grid">${list.map(newsCard).join("")}</div>` : `<p class="lp-empty">No ${E(name.toLowerCase())} stories yet. <a href="/news">See all news</a>.</p>`}</div></section>`, newsletterHTML()].join("\n");
  return shell({ title: `${name}: car news and stories | Cars and Coffee UK`, description: `${name} stories from the Cars and Coffee community in Norfolk and Suffolk.`, path: `/news/${slug}`, ld: [ldLink(crumbs), { "@context": "https://schema.org", "@type": "CollectionPage", name, url: `${SITE}/news/${slug}` }], main, partners });
}

// ---------- galleries ----------
async function galleriesList() {
  const [items, partners] = await Promise.all([q("gallery_items?select=slug,title,image_path,image_alt,description,photos&order=sort"), partnersQ()]);
  const crumbs = [["Home", "/"], ["Galleries", "/galleries"]];
  const main = [crumbsHTML(crumbs), `<section class="lp-sec news-top"><div class="wrap"><span class="eyebrow red">Photos</span><h1 class="page-h1">Galleries</h1><p class="lp-lead">Photos from our meets, drives and members' garages.</p>
    ${items.length ? `<div class="gl-grid">${items.map((g) => `<a class="gl-card" href="/galleries/${E(g.slug)}"><img src="${E(img(g.image_path))}" alt="${E(g.image_alt || "")}" loading="lazy"><span><strong>${E(g.title)}</strong><small>${(g.photos || []).length ? `${(g.photos || []).length + 1} photos` : "View"}</small></span></a>`).join("")}</div>` : `<p class="lp-empty">Galleries coming soon.</p>`}
    <div class="ep-first" style="margin-top:28px"><div><strong>Got great shots from a meet?</strong> Share them with members in the Cars and Coffee club.</div><a class="btn ghost small" href="${CLUB}/apply">Join the club</a></div></div></section>`, newsletterHTML()].join("\n");
  return shell({ title: "Car photo galleries | Cars and Coffee UK", description: "Photo galleries from Cars and Coffee meets, drives and members' cars across Norfolk and Suffolk.", path: "/galleries", ld: [ldLink(crumbs), { "@context": "https://schema.org", "@type": "CollectionPage", name: "Galleries", url: `${SITE}/galleries` }], main, partners });
}
async function galleryPage(slug) {
  const [rows, partners] = await Promise.all([q(`gallery_items?select=*&slug=eq.${enc(slug)}&limit=1`), partnersQ()]);
  const g = rows[0]; if (!g) return null;
  const others = await q(`gallery_items?select=slug,title,image_path,image_alt&slug=neq.${enc(slug)}&order=sort&limit=4`).catch(() => []);
  const photos = galleryOf([{ src: g.image_path, alt: g.image_alt, caption: "" }, ...(g.photos || [])]);
  const crumbs = [["Home", "/"], ["Galleries", "/galleries"], [g.title, `/galleries/${g.slug}`]];
  const url = `${SITE}/galleries/${g.slug}`;
  const main = [crumbsHTML(crumbs), `<section class="phero"><img class="bg" src="${E(img(g.image_path))}" alt="${E(g.image_alt || "")}"><div class="wrap"><span class="eyebrow">Gallery · ${photos.length} photo${photos.length === 1 ? "" : "s"}</span><h1>${E(g.title)}</h1>${g.description ? `<p>${E(g.description)}</p>` : ""}${shareBar(url, g.title, { light: true })}</div></section>`,
    `<section class="lp-sec"><div class="wrap">${galleryHTML(photos, g.title).replace('<h2 id="gal-h">Gallery', '<h2 id="gal-h">Photos')}${photos.length < 2 ? `<p class="lp-empty">More photos coming soon.</p>` : ""}</div></section>`,
    others.length ? `<section class="lp-sec"><div class="wrap"><h2>More galleries</h2><div class="gl-grid">${others.map((o) => `<a class="gl-card" href="/galleries/${E(o.slug)}"><img src="${E(img(o.image_path))}" alt="${E(o.image_alt || "")}" loading="lazy"><span><strong>${E(o.title)}</strong></span></a>`).join("")}</div></div></section>` : "",
    newsletterHTML()].join("\n");
  return shell({ title: `${g.title}: photo gallery | Cars and Coffee UK`, description: g.description || `Photos: ${g.title}, from the Cars and Coffee community.`, path: `/galleries/${g.slug}`, image: g.image_path,
    ld: [ldLink(crumbs), { "@context": "https://schema.org", "@type": "ImageGallery", name: g.title, url, image: photos.slice(0, 10).map((x) => (x.src.startsWith("http") ? x.src : SITE + x.src)) }], main, partners });
}

// ---------- search page (works without JavaScript; the header search uses /api/search) ----------
async function searchPage(qs) {
  const term = String(qs || "").slice(0, 120).trim();
  const [results, partners] = await Promise.all([term ? findAll(term, 8).catch(() => []) : [], partnersQ()]);
  const main = [crumbsHTML([["Home", "/"], ["Search", "/search"]]), `<section class="lp-sec news-top"><div class="wrap std-narrow"><h1 class="page-h1">Search</h1>
    <form action="/search" method="get" role="search" class="sp-form"><input name="q" value="${E(term)}" placeholder="Search events, towns, guides, news…" aria-label="Search"><button class="btn red" type="submit">Search</button></form>
    ${term ? (results.length ? `<p class="lp-lead">${results.length} result${results.length === 1 ? "" : "s"} for “${E(term)}”</p><ul class="sp-list">${results.map((r) => `<li><a href="${E(r.url)}">${r.img ? `<img src="${E(r.img)}" alt="" loading="lazy">` : ""}<span><small>${E(r.type)}</small><strong>${E(r.title)}</strong>${r.text ? `<span>${E(r.text)}</span>` : ""}</span></a></li>`).join("")}</ul>` : `<p class="lp-lead">Nothing matched “${E(term)}”. Try a different word, or ask our help chat.</p>`) : `<p class="lp-lead">Type what you're looking for: a town, an event, a guide or a type of business.</p>`}
  </div></section>`].join("\n");
  return shell({ title: term ? `Search: ${term} | Cars and Coffee UK` : "Search | Cars and Coffee UK", description: "Search Cars and Coffee UK.", path: "/search", noindex: true, ld: [], main, partners });
}
