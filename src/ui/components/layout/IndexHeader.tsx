"use client";

import Image from "next/image";
import { useId, type ReactNode, type Ref } from "react";
import { Icon } from "../icons/Icon";

const indexArtwork = { blog: "/coast.svg", product: "/demo/sunset.svg", journey: "/coast.svg" };

/** Shared compact header. The toolbar is open; only the input has a boundary. */
export function IndexHeader({ art, title, description, query, onQuery, placeholder, count, clearLabel = "Clear search", inputRef }: {
  art: "blog" | "product" | "journey";
  title: string; description?: string; query: string; onQuery: (value: string) => void;
  placeholder: string; count?: ReactNode; clearLabel?: string; inputRef?: Ref<HTMLInputElement>;
}) {
  const inputId = useId();
  return <header className="coast-index-header" data-index-art={art}>
    <div className="coast-index-intro"><h1 lang="en">{title}</h1>{description ? <p>{description}</p> : null}</div>
    <div className="coast-search-toolbar">
      <div className="coast-search-field">
        <label className="coast-search-label" htmlFor={inputId}><Icon name="search" size={18} /><span className="sr-only">{placeholder}</span></label>
        <input ref={inputRef} id={inputId} type="search" value={query} onChange={event => onQuery(event.target.value)} placeholder={placeholder} autoComplete="off" />
        {query ? <button type="button" onClick={() => onQuery("")} aria-label={clearLabel}><Icon name="x" size={16} /></button> : null}
      </div>
      {count !== undefined ? <span className="coast-result-count" role="status">{count}</span> : null}
    </div>
    <span className="coast-index-art" aria-hidden="true">
      <picture><Image src={indexArtwork[art]} alt="" fill unoptimized sizes="(max-width:640px) 88vw, 560px" /></picture>
    </span>
  </header>;
}
