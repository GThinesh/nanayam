import { useUi } from "../state/UiProvider";

export function Toast() {
  const { toast } = useUi();

  return (
    <div
      className={toast.visible ? "toast show" : "toast"}
      id="toast"
      role="status"
      aria-live="polite"
    >
      {toast.message}
    </div>
  );
}
