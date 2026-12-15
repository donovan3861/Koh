import { useState } from "react";
import { Link } from "react-router";

import type { GarageData } from "~/lib/fitment";

/** Make, then model, then year, then sub-model: every step is one tap, and
 *  nothing loads until the last one. */
export function RidePicker({ garage }: { garage: GarageData }) {
  const models = garage.models.filter((model) => !model.hidden);
  const makes = [...new Set(models.map((model) => model.make))];
  const [make, setMake] = useState<string | null>(makes.length === 1 ? (makes[0] ?? null) : null);
  const [code, setCode] = useState<string | null>(null);
  const [year, setYear] = useState<number | null>(null);

  const model = models.find((candidate) => candidate.code === code) ?? null;
  const years: number[] = [];
  if (model) {
    for (let y = model.to ?? garage.latest_year; y >= model.from; y--) years.push(y);
  }
  const trims = (model && year && model.trims?.[String(year)]) || [];
  const base = model && year ? `/parts/${encodeURIComponent(model.code)}/${year}` : "";

  return (
    <div className="picker">
      <div className="picker__step">
        <div className="picker__label">
          <span className="picker__num">1</span> Make
        </div>
        <div className="chips">
          {makes.map((name) => (
            <button
              key={name}
              type="button"
              className="chip"
              aria-pressed={make === name}
              onClick={() => {
                setMake(name);
                setCode(null);
                setYear(null);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {make ? (
        <div className="picker__step">
          <div className="picker__label">
            <span className="picker__num">2</span> Model
          </div>
          <div className="chips">
            {models
              .filter((candidate) => candidate.make === make)
              .map((candidate) => (
                <button
                  key={candidate.code}
                  type="button"
                  className="chip"
                  aria-pressed={code === candidate.code}
                  onClick={() => {
                    setCode(candidate.code);
                    setYear(null);
                  }}
                >
                  {candidate.name}
                </button>
              ))}
          </div>
        </div>
      ) : null}

      {model ? (
        <div className="picker__step">
          <div className="picker__label">
            <span className="picker__num">3</span> Year
          </div>
          <div className="chips chips--years">
            {years.map((y) =>
              // A year with no sub-models goes straight to the parts list.
              model.trims?.[String(y)]?.length ? (
                <button
                  key={y}
                  type="button"
                  className="chip"
                  aria-pressed={year === y}
                  onClick={() => setYear(y)}
                >
                  {y}
                </button>
              ) : (
                <Link
                  key={y}
                  className="chip chip--go"
                  to={`/parts/${encodeURIComponent(model.code)}/${y}`}
                >
                  {y}
                </Link>
              ),
            )}
          </div>
        </div>
      ) : null}

      {model && year && trims.length > 0 ? (
        <div className="picker__step">
          <div className="picker__label">
            <span className="picker__num">4</span> Sub-model
          </div>
          <div className="chips">
            {trims.map((trim) => (
              <Link key={trim} className="chip chip--go" to={`${base}?trim=${encodeURIComponent(trim)}`}>
                {garage.trim_names?.[trim] ?? trim}
              </Link>
            ))}
            <Link className="chip chip--go chip--all" to={base}>
              Not sure
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
