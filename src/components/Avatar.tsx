import { useEffect, useRef, useState } from "react";
import { firstPhoto, nextPhoto } from "../lib/photos";

/** Circular player photo that falls back to initials, like Contacts. */
export function Avatar({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  // undefined while looking, null when there is no photo.
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const retried = useRef(false);
  useEffect(() => {
    let live = true;
    retried.current = false;
    setSrc(undefined);
    firstPhoto(id).then((u) => live && setSrc(u));
    return () => {
      live = false;
    };
  }, [id]);

  const onError = () => {
    const failed = src!;
    // Wikimedia turns away bursts of image requests, so try a photo once more
    // after a pause before falling back.
    if (!failed.includes("espncdn.com") && !retried.current) {
      retried.current = true;
      window.setTimeout(() => setAttempt((n) => n + 1), 1500 + Math.random() * 1500);
      return;
    }
    setSrc(undefined);
    nextPhoto(id, name, failed).then(setSrc);
  };

  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {src ? (
        <img key={`${src}#${attempt}`} src={src} alt="" loading="lazy" onError={onError} />
      ) : src === null ? (
        <span className="avatar-initials">{initials}</span>
      ) : null}
    </span>
  );
}
