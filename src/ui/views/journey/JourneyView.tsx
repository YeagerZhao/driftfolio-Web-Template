import { JourneyView as Gallery, type JourneyGalleryProps } from "./JourneyGallery";
export function JourneyView(props: JourneyGalleryProps) {
  return <Gallery key={props.lang + ":" + (props.initialPage.query.albumId || "all") + ":" + props.initialPage.revision} {...props}/>;
}
