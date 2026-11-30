import type { ComponentProps } from "react";
import { lazy, Suspense } from "react";
import type { TheoryPanel } from "./TheoryPanel";

const Panel = lazy(() =>
  import("./TheoryPanel").then((module) => ({ default: module.TheoryPanel })),
);

export function Theory(props: ComponentProps<typeof TheoryPanel>) {
  return (
    <Suspense fallback={null}>
      <Panel {...props} />
    </Suspense>
  );
}
