import { useState } from "react";

type Pin = { lat: string; lng: string; accuracy: number };

/** "Drop my pin": reads the phone's GPS and puts the coordinates in the order.
 *  GPS works without a cell signal, so this is reliable on the lake bed. */
export function PinDrop() {
  const [pin, setPin] = useState<Pin | null>(null);
  const [status, setStatus] = useState<"idle" | "finding" | "failed">("idle");

  function drop() {
    if (!("geolocation" in navigator)) {
      setStatus("failed");
      return;
    }
    setStatus("finding");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setPin({
          lat: position.coords.latitude.toFixed(6),
          lng: position.coords.longitude.toFixed(6),
          accuracy: Math.round(position.coords.accuracy),
        });
        setStatus("idle");
      },
      () => setStatus("failed"),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  return (
    <div className="pin">
      <input type="hidden" name="lat" value={pin?.lat ?? ""} />
      <input type="hidden" name="lng" value={pin?.lng ?? ""} />
      <button type="button" className="btn btn--ghost btn--wide" onClick={drop} disabled={status === "finding"}>
        {status === "finding" ? "Finding you…" : pin ? "Drop my pin again" : "Drop my pin"}
      </button>
      {pin ? (
        <div className="pin__ok" role="status">
          Pin dropped, good to about {pin.accuracy} m. Stand at your camp when you drop it.
        </div>
      ) : null}
      {status === "failed" ? (
        <p className="note note--warn" role="alert">
          We could not read your location. Allow location for this site and try again, or describe
          where you are camped below.
        </p>
      ) : null}
    </div>
  );
}
