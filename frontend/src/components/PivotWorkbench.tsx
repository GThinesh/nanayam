import perspective, { type Client, type Table } from "@perspective-dev/client";
import perspectiveViewer from "@perspective-dev/viewer";
import "@perspective-dev/viewer-datagrid";
import "@perspective-dev/viewer-charts";
import "@perspective-dev/viewer/dist/css/themes.css";
import { PerspectiveViewer } from "@perspective-dev/react";
import type {
  PerspectiveClickEventDetail,
  ViewerConfigUpdate,
} from "@perspective-dev/viewer";
import { useEffect, useMemo, useState } from "react";
import type { DatasetRow } from "../lib/analytics";

import CLIENT_WASM from "@perspective-dev/viewer/dist/wasm/perspective-viewer.wasm?url";
import SERVER_WASM from "@perspective-dev/server/dist/wasm/perspective-server.wasm?url";

let engine: Promise<void> | null = null;
let worker: Promise<Client> | null = null;

/** Initialises the Perspective engine and worker at most once per page. */
function ensurePerspective(): Promise<Client> {
  if (!worker) {
    engine =
      engine ??
      perspectiveViewer.init({
        server: () => fetch(SERVER_WASM),
        viewer: () => fetch(CLIENT_WASM),
      });
    worker = engine.then(() => perspective.worker());
  }
  return worker;
}

interface PivotWorkbenchProps {
  rows: readonly DatasetRow[];
  config: ViewerConfigUpdate;
  onDrill: (detail: PerspectiveClickEventDetail) => void;
}

/**
 * Hosts the Excel-style pivot grid. The heavy engine loads lazily with this
 * module, so the rest of the app never pays for it.
 */
export default function PivotWorkbench({ rows, config, onDrill }: PivotWorkbenchProps) {
  const [table, setTable] = useState<Table | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ensurePerspective()
      .then((client) => client.table(rows as unknown as Record<string, unknown>[]))
      .then((created) => {
        if (!active) {
          created.free();
          return;
        }
        setTable(created);
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : "The pivot engine failed to start.");
      });
    return () => {
      active = false;
    };
  }, [rows]);

  // Free the previous table once the new one has rendered.
  useEffect(() => {
    const current = table;
    return () => {
      current?.free();
    };
  }, [table]);

  const stableConfig = useMemo(() => config, [config]);

  if (error) {
    return (
      <p className="form-error" role="alert">
        {error}
      </p>
    );
  }

  if (!table) {
    return (
      <p className="panel-sub" role="status">
        Loading the pivot engine…
      </p>
    );
  }

  return (
    <PerspectiveViewer
      className="pivot-viewer"
      client={table}
      config={stableConfig}
      onClick={onDrill}
    />
  );
}
