// Shared card for guides and stories, used on /guides, /news, guide and story pages and interest pages.
import { E, img, fmt } from "./home.js";

// Guide categories: the value stored in guides.category -> address, label, icon and accent colour
export const GUIDE_CATS = [
  { key: "Getting started", slug: "getting-started", label: "Getting started", blurb: "New to car meets and the car scene? Start here.", color: "#c00d0d", icon: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.6 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>' },
  { key: "Buying guide", slug: "buying", label: "Buying", blurb: "Choosing, checking and buying an enthusiast's car without the expensive surprises.", color: "#2a5ea8", icon: '<path d="M3 7h18l-2 10H5z"/><circle cx="8" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/><path d="M7 7l2-4h6l2 4"/>' },
  { key: "Ownership guide", slug: "ownership", label: "Ownership", blurb: "Tax, MOT, insurance, storage and finding the right specialists.", color: "#2f7d4f", icon: '<path d="M14 4a5 5 0 0 0-4.6 6.9L3 17.3V21h3.7l6.4-6.4A5 5 0 1 0 14 4z"/><circle cx="15" cy="9" r="1.3"/>' },
  { key: "Care guide", slug: "care", label: "Care", blurb: "Washing, detailing, paint protection, tyres and tuning, done properly.", color: "#7a4cc2", icon: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>' },
  { key: "Driving guide", slug: "driving", label: "Driving", blurb: "Track days, group drives, green lanes and the best roads in East Anglia.", color: "#d08a00", icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M12 3v6.8M4.4 16.5l5.7-3.3M19.6 16.5l-5.7-3.3"/>' },
  { key: "Taking part", slug: "taking-part", label: "Taking part", blurb: "Shows, concours, marshalling, karting, sim racing and photography.", color: "#c0532a", icon: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/>' },
  { key: "Days out", slug: "days-out", label: "Days out", blurb: "Museums, factories and places worth the drive.", color: "#1f7f8a", icon: '<path d="M12 22s7-7.5 7-13a7 7 0 0 0-14 0c0 5.5 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>' },
];
export const catOf = (key) => GUIDE_CATS.find((c) => c.key === key || c.slug === key || c.label === key) || null;
const STORY = { color: "#5e4c42", icon: '<path d="M4 5h12v14H6a2 2 0 0 1-2-2zM16 9h4v8a2 2 0 0 1-2 2h-2"/><path d="M7 9h6M7 13h6"/>' };
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const shortDate = (d) => (d ? fmt(d, { day: "numeric", month: "short", year: "numeric" }) : "");

// kind: "guide" | "story". Item fields: slug, title, intro|excerpt, image_path, image_alt, category, read_minutes, updated_at|published_at
export function readCard(x, kind = "guide", opts = {}) {
  const guide = kind === "guide";
  const cat = guide ? catOf(x.category) : null;
  const look = cat || STORY;
  const label = guide ? (cat ? cat.label : "Guide") : x.category || "Story";
  const href = guide ? `/guides/${x.slug}` : `/news/${x.slug}`;
  const text = guide ? x.intro : x.excerpt;
  const date = guide ? (x.updated_at ? `Updated ${shortDate(x.updated_at)}` : "") : shortDate(x.published_at);
  const pic = x.image_path
    ? `<img src="${E(img(x.image_path))}" alt="${E(x.image_alt || "")}" loading="lazy" width="600" height="375">`
    : `<span class="rc-fb" style="--c:${look.color}">${svg(look.icon)}<b>${E(label)}</b></span>`;
  const search = `${x.title} ${text || ""} ${label}`.toLowerCase().replace(/"/g, "");
  return `<a class="rc${opts.wide ? " rc-wide" : ""}" href="${E(href)}" data-c="${E(cat ? cat.slug : guide ? "" : "story")}" data-s="${E(search)}" style="--c:${look.color}">
    <span class="rc-ph">${pic}<span class="rc-kind">${guide ? "Guide" : "Story"}</span></span>
    <span class="rc-b"><small class="rc-k">${E(label)}${x.read_minutes ? ` · ${x.read_minutes} min read` : ""}</small><strong class="rc-t">${E(x.title)}</strong>${text ? `<span class="rc-x">${E(text)}</span>` : ""}<span class="rc-f"><span>${E(date)}</span><span class="rc-go">${guide ? "Read the guide" : "Read the story"} <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></span></span></a>`;
}
export const readGrid = (cards, cls = "") => `<div class="rc-grid ${cls}">${cards.join("")}</div>`;
