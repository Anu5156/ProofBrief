import { useEffect, useRef, type RefObject } from "react";
import type { Status } from "@/lib/schema";

/** The line that ties a point to the client's words. Decoration only, on wide screens. */
export function Thread({ desk, id, status }: { desk: RefObject<HTMLDivElement | null>; id: string; status: Status }) {
  const path = useRef<SVGPathElement>(null);

  useEffect(() => {
    const root = desk.current;
    const line = path.current;
    if (!root || !line) return;
    if (!id) {
      line.setAttribute("d", "");
      return;
    }
    let frame = 0;
    const draw = () => {
      frame = 0;
      const mark = root.querySelector("mark[data-selected]");
      const sheet = root.querySelector(".source");
      const gem = root.querySelector(`#row-${CSS.escape(id)} .gem`);
      if (!mark || !sheet || !gem) return line.setAttribute("d", "");
      const o = root.getBoundingClientRect();
      // Nothing to measure while a phone shows only one side.
      const m = [...mark.getClientRects()].at(-1);
      if (!m) return line.setAttribute("d", "");
      const s = sheet.getBoundingClientRect();
      const g = gem.getBoundingClientRect();
      const x1 = s.right - o.left;
      // Stay on the edge of the sheet when the phrase is scrolled out of view.
      const y1 = Math.min(Math.max(m.top + m.height / 2, s.top + 12), s.bottom - 12) - o.top;
      const x2 = g.left - o.left - 6;
      const y2 = g.top + g.height / 2 - o.top;
      const bend = (x2 - x1) * 0.6;
      line.setAttribute("d", `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`);
    };
    const queue = () => {
      frame ||= requestAnimationFrame(draw);
    };
    draw();
    const watch = new ResizeObserver(queue);
    watch.observe(root);
    root.querySelectorAll(".sheet, .points, .group").forEach((e) => watch.observe(e));
    // Capture also hears the sheet's own scrolling.
    window.addEventListener("scroll", queue, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("scroll", queue, { capture: true });
    };
  }, [desk, id, status]);

  return (
    <svg className={`thread ${status}`} aria-hidden="true">
      <path key={id} ref={path} pathLength={1} />
    </svg>
  );
}
