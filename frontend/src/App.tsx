import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { Accounts } from "./pages/Accounts";
import { Analytics } from "./pages/Analytics";
import { Categories } from "./pages/Categories";
import { FixedDeposit } from "./pages/FixedDeposit";
import { Income } from "./pages/Income";
import { Recurring } from "./pages/Recurring";
import { Login } from "./pages/Login";
import { Organisations } from "./pages/Organisations";
import { Overview } from "./pages/Overview";
import { Pivot } from "./pages/Pivot";
import { Settings } from "./pages/Settings";
import { Transactions } from "./pages/Transactions";
import { AccountsProvider } from "./state/AccountsProvider";
import { AuthProvider, useAuth } from "./state/AuthProvider";
import { CurrencyProvider } from "./state/CurrencyProvider";
import type { Me } from "./api/client";
import { RatesProvider } from "./state/RatesProvider";
import { ThemeProvider } from "./state/ThemeProvider";
import { UiProvider } from "./state/UiProvider";

function AuthenticatedApp({ me }: { me: Me }) {
  return (
    <CurrencyProvider initial={me.defaultDisplayCurrency}>
      <RatesProvider>
        <AccountsProvider>
          <UiProvider>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<Overview />} />
                <Route path="transactions" element={<Transactions />} />
                <Route path="recurring" element={<Recurring />} />
                <Route path="income" element={<Income />} />
                <Route path="analytics" element={<Analytics />} />
                <Route path="pivot" element={<Pivot />} />
                <Route path="accounts" element={<Accounts />} />
                <Route path="deposit" element={<FixedDeposit />} />
                <Route path="categories" element={<Categories />} />
                <Route path="organisations" element={<Organisations />} />
                <Route path="settings" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </UiProvider>
        </AccountsProvider>
      </RatesProvider>
    </CurrencyProvider>
  );
}

function AppGate() {
  const { state } = useAuth();

  if (state.status === "loading") {
    return (
      <div className="splash" role="status">
        Loading Nanayam…
      </div>
    );
  }

  if (state.status === "setup" || state.status === "anonymous") {
    return <Login />;
  }

  return <AuthenticatedApp me={state.me} />;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </ThemeProvider>
  );
}
