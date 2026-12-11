import type { ReactNode } from "react";

interface PageHeaderProps {
  kicker: string;
  title: string;
  children?: ReactNode;
}

export function PageHeader({ kicker, title, children }: PageHeaderProps) {
  return (
    <header className="topbar">
      <div>
        <p className="page-kicker">{kicker}</p>
        <h1>{title}</h1>
      </div>
      <div className="topbar-actions">{children}</div>
    </header>
  );
}
