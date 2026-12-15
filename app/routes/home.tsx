import { Link } from "react-router";

import { RidePicker } from "~/components/RidePicker";
import { pageTitle } from "~/lib/brand";
import { getCatalog } from "~/lib/catalog.server";
import { envContext } from "~/lib/env";
import { rideFromCookie, rideLabel, ridePath } from "~/lib/fitment";

import type { Route } from "./+types/home";

export function meta() {
  return [{ title: pageTitle("Parts on the lake bed") }];
}

export async function loader({ context, request }: Route.LoaderArgs) {
  const catalog = await getCatalog({
    env: context.get(envContext),
    cache: context.cache,
    waitUntil: context.waitUntil,
  });
  const ride = rideFromCookie(catalog.garage, request.headers.get("cookie"));

  return {
    garage: {
      latest_year: catalog.garage.latest_year,
      models: catalog.garage.models.filter((model) => !model.hidden),
      trim_names: catalog.garage.trim_names,
    },
    saved: ride ? { label: rideLabel(catalog.garage, ride), path: ridePath(ride) } : null,
    partCount: catalog.items.length,
    problem: catalog.problem ?? null,
  };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { garage, saved, partCount, problem } = loaderData;

  return (
    <main className="wrap">
      <div className="hero">
        <h1>Parts on the lake bed</h1>
        <p>
          Everything here is at King of the Hammers right now. Pick your ride, order, and we deliver
          to your camp or hold it at our booth.
        </p>
      </div>

      {problem ? (
        <p className="note note--warn">
          The parts list is not loading right now. Try again in a minute, or come see us at the
          booth.
        </p>
      ) : null}

      {saved ? (
        <p>
          <Link className="btn btn--wide" to={saved.path}>
            Parts for my {saved.label}
          </Link>
        </p>
      ) : null}

      <h2>{saved ? "Or pick another ride" : "Pick your ride"}</h2>
      {garage.models.length > 0 ? <RidePicker garage={garage} /> : null}

      <p style={{ marginTop: 24 }}>
        <Link className="btn btn--ghost btn--wide" to="/parts">
          See all {partCount > 0 ? partCount : ""} parts at KOH
        </Link>
      </p>
    </main>
  );
}
