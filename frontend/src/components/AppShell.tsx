import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useUi } from "../state/UiProvider";
import { Rail } from "./Rail";
import { Toast } from "./Toast";

const SLIP_ROUTES = new Set(["/", "/transactions"]);

export function AppShell() {
  const { slipOpen, openSlip, closeSlip } = useUi();
  const location = useLocation();
  const hasSlip = SLIP_ROUTES.has(location.pathname);

  useEffect(() => {
    closeSlip();
  }, [location.pathname, closeSlip]);

  return (
    <>
      <div className="app">
        <Rail />
        <main className="main">
          <Outlet />
        </main>
      </div>

      {hasSlip ? (
        <>
          <div
            className={slipOpen ? "slip-backdrop show" : "slip-backdrop"}
            aria-hidden="true"
            onClick={closeSlip}
          />
          <button className="fab" type="button" onClick={openSlip}>
            Record entry
          </button>
        </>
      ) : null}

      <Toast />
    </>
  );
}
