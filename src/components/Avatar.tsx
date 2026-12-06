import { useState } from "react";
import { headshotUrl } from "../lib/espn";

/** Circular player photo that falls back to initials, like Contacts. */
export function Avatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  const [ok, setOk] = useState(true);
  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {ok ? (
        <img src={headshotUrl(id)} alt="" loading="lazy" onError={() => setOk(false)} />
      ) : (
        <span className="avatar-initials">{initials}</span>
      )}
    </span>
  );
}
