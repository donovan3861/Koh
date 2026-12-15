import { useState } from "react";
import { data, Link } from "react-router";

import { PartRow, type Part } from "~/components/PartRow";
import { pageTitle } from "~/lib/brand";
import { getKohCatalog, type KohItem } from "~/lib/catalog.server";
import { envContext } from "~/lib/env";
import {
  checkFit,
  parseRide,
  rideLabel,
  ridePath,
  rideSetCookie,
  trimName,
} from "~/lib/fitment";

import type { Route } from "./+types/parts";

type Group = { category: string; parts: Part[] };
type Section = { key: "fits" | "universal" | "unknown" | "all"; groups: Group[] };

function toPart(item: KohItem, fitNote?: string): Part {
  return {
    variantId: item.variantId,
    handle: item.handle,
    title: item.title,
    variantTitle: item.variantTitle,
    sku: item.sku,
    price: item.price,
    image: item.image,
    qty: item.qty,
    ...(fitNote ? { fitNote } : {}),
  };
}

// Catalog items arrive sorted by category, so groups build in one pass.
function groupByCategory(entries: Array<{ item: KohItem; part: Part }>): Group[] {
  const groups: Group[] = [];
  for (const { item, part } of entries) {
    const last = groups[groups.length - 1];
    if (last && last.category === item.category) last.parts.push(part);
    else groups.push({ category: item.category, parts: [part] });
  }
  return groups;
}

export function meta({ data: loaderData }: Route.MetaArgs) {
  return [{ title: pageTitle(loaderData?.rideInfo ? `${loaderData.rideInfo.label} parts` : "All parts") }];
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const catalog = await getKohCatalog(context);
  const { garage } = catalog;
  const url = new URL(request.url);

  const base = {
    problem: catalog.problem ?? null,
    preview: catalog.preview ?? false,
    updatedAt: catalog.fetchedAt,
  };

  if (!params.code) {
    const entries = catalog.items.map((item) => ({ item, part: toPart(item) }));
    const sections: Section[] = [{ key: "all", groups: groupByCategory(entries) }];
    return data({ ...base, rideInfo: null, sections, count: entries.length });
  }

  const ride = parseRide(garage, params.code, params.year, url.searchParams.get("trim"));
  if (!ride) {
    // The model list is missing when the catalog failed to load: don't call that a 404.
    if (catalog.problem) {
      return data({ ...base, rideInfo: null, sections: [] as Section[], count: 0 });
    }
    throw new Response("Not Found", { status: 404 });
  }

  const fits: Array<{ item: KohItem; part: Part }> = [];
  const universal: typeof fits = [];
  const unknown: typeof fits = [];
  for (const item of catalog.items) {
    const result = checkFit(garage, ride, item.tags);
    if (result.fit === "yes") fits.push({ item, part: toPart(item) });
    else if (result.fit === "some") {
      const names = result.trims.map((trim) => trimName(garage, trim)).join(", ");
      fits.push({ item, part: toPart(item, `Only fits: ${names}`) });
    } else if (result.fit === "universal") universal.push({ item, part: toPart(item) });
    else if (result.fit === "unknown") unknown.push({ item, part: toPart(item) });
  }

  const sections: Section[] = [
    { key: "fits", groups: groupByCategory(fits) },
    { key: "universal", groups: groupByCategory(universal) },
    { key: "unknown", groups: groupByCategory(unknown) },
  ];

  return data(
    {
      ...base,
      rideInfo: { label: rideLabel(garage, ride), path: ridePath(ride), hasTrim: Boolean(ride.trim) },
      sections,
      count: fits.length,
    },
    { headers: { "Set-Cookie": rideSetCookie(ride) } },
  );
}

const SECTION_COPY: Record<Section["key"], { title: string; note?: string } | null> = {
  fits: null,
  all: null,
  universal: {
    title: "Universal parts",
    note: "Not made for one specific machine. Please confirm a part is right for your ride and riding conditions, or ask us.",
  },
  unknown: {
    title: "More parts at KOH",
    note: "We have not listed which machines these fit. Ask us before you order.",
  },
};

function matches(part: Part, category: string, words: string[]): boolean {
  if (words.length === 0) return true;
  const haystack = `${part.title} ${part.variantTitle} ${part.sku} ${category}`.toLowerCase();
  return words.every((word) => haystack.includes(word));
}

export default function Parts({ loaderData }: Route.ComponentProps) {
  const { rideInfo, sections, count, problem, preview } = loaderData;
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);

  const visible = sections
    .map((section) => ({
      ...section,
      groups: section.groups
        .map((group) => ({
          ...group,
          parts: group.parts.filter((part) => matches(part, group.category, words)),
        }))
        .filter((group) => group.parts.length > 0),
    }))
    .filter((section) => section.groups.length > 0);

  const total = sections.reduce(
    (sum, section) => sum + section.groups.reduce((n, group) => n + group.parts.length, 0),
    0,
  );
  const main = visible.find((section) => section.key === "fits" || section.key === "all");

  return (
    <main className="wrap">
      <div className="listhead">
        <h1>{rideInfo ? rideInfo.label : "All parts at KOH"}</h1>
        <span className="muted small">
          {rideInfo ? `${count} made for it · ${total} total in stock` : `${count} in stock`}
        </span>
      </div>

      {problem ? (
        <p className="note note--warn">
          The parts list is not loading right now. Try again in a minute, or come see us at the
          booth.
        </p>
      ) : null}

      {preview ? (
        <p className="note note--warn">
          Preview: this is the whole UTV Race Shop catalog, not what is at KOH. Stock counts are off.
        </p>
      ) : null}

      {rideInfo && !rideInfo.hasTrim && sections[0]?.groups.some((g) => g.parts.some((p) => p.fitNote)) ? (
        <p className="note">
          Some parts only fit certain sub-models and are marked. <Link to="/?change=1">Pick your sub-model</Link>{" "}
          to hide the ones that do not fit.
        </p>
      ) : null}

      {total > 0 ? (
        <>
          <label className="sr" htmlFor="find">
            Find a part
          </label>
          <input
            id="find"
            className="find"
            type="search"
            placeholder="Find a part: belt, axle, part number…"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            autoComplete="off"
          />
          {main && main.groups.length > 3 ? (
            <nav className="jump" aria-label="Jump to a category">
              {main.groups.map((group) => (
                <a key={group.category} href={`#${categoryId(main.key, group.category)}`}>
                  {group.category} ({group.parts.length})
                </a>
              ))}
            </nav>
          ) : null}
        </>
      ) : null}

      {visible.map((section) => {
        const copy = SECTION_COPY[section.key];
        return (
          <section key={section.key} className={copy ? "section" : undefined}>
            {copy ? (
              <>
                <h2>{copy.title}</h2>
                {copy.note ? <p>{copy.note}</p> : null}
              </>
            ) : null}
            {section.groups.map((group) => (
              <div key={group.category}>
                <h3 className="cat" id={categoryId(section.key, group.category)}>
                  {group.category}
                </h3>
                <ul className="rows">
                  {group.parts.map((part) => (
                    <PartRow key={part.variantId} part={part} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}

      {total > 0 && visible.length === 0 ? (
        <p className="empty">
          Nothing matches “{query}”.{" "}
          <button type="button" className="linkbtn" onClick={() => setQuery("")}>
            Clear search
          </button>
        </p>
      ) : null}

      {total === 0 && !problem ? (
        <p className="empty">
          {rideInfo
            ? "We do not have parts for this ride on the lake bed right now."
            : "No parts are loaded at KOH yet. Check back soon."}{" "}
          <a href="https://utvraceshop.com">Shop the full catalog</a>
        </p>
      ) : null}

      {rideInfo ? (
        <p style={{ marginTop: 28 }}>
          <Link className="btn btn--ghost btn--wide" to="/parts">
            See every part at KOH
          </Link>
        </p>
      ) : null}
    </main>
  );
}

function categoryId(section: string, category: string): string {
  return `${section}-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
}
