import type { CSSProperties, ReactNode } from "react";
import Image from "next/image";
import type { Locale } from "@/types";
import { SceneStage } from "./SceneStage";
import { motionMedia } from "./scene-layers";

type Props = { kind: "coast" | "moon"; lang: Locale; title: string; tagline?: string; children?: ReactNode };
const layers = [["sky", 72], ["sea", 46], ["cape", 0]] as const;
const pixel = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export function SceneHero({ kind, title, tagline, children }: Props) {
  const surface = kind === "moon" ? "moon" : "sea";
  return (
    <section className={"coast-scene coast-scene-" + surface} data-scene-hero={surface} data-scene-kind={kind}>
      <div className="coast-scene-art">
        <SceneStage>
          {kind === "moon" ? <Image src="/night.svg" alt="" fill unoptimized priority /> : <>
            <picture className="coast-scene-still">
              <source media={motionMedia} srcSet={pixel} />
              <Image src="/coast.svg" alt="" fill unoptimized loading="eager" fetchPriority="high" />
            </picture>
            {layers.map(([name, travel]) => (
              <picture key={name} className="coast-scene-layer" style={{ "--scene-travel": travel + "px" } as CSSProperties}>
                <source media={motionMedia} srcSet={"/" + name + ".svg"} />
                <Image src={pixel} alt="" fill unoptimized loading="eager" />
              </picture>
            ))}
          </>}
        </SceneStage>
      </div>
      <div className="coast-scene-copy">
        <h1>{title}</h1>
        {tagline && <p className="coast-scene-tagline">{tagline}</p>}
        {children}
      </div>
    </section>
  );
}
