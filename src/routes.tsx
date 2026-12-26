import InvitationPage from "./pages/InvitationPage";
import { lazy, Suspense, type ReactNode } from "react";

// Chargées à la demande : n'alourdissent pas l'invitation publique
const TicketPage = lazy(() => import("./pages/TicketPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));

const Loading = (
  <div className="min-h-screen" style={{ background: "hsl(var(--bleu-brume))" }} aria-busy="true" />
);

export interface RouteConfig {
  name: string;
  path: string;
  element: ReactNode;
  visible?: boolean;
  public?: boolean;
}

export const routes: RouteConfig[] = [
  {
    name: "Invitation de Mariage",
    path: "/",
    element: <InvitationPage />,
    public: true,
  },
  {
    name: "Billet d'invitation",
    path: "/billet/:token",
    element: (
      <Suspense fallback={Loading}>
        <TicketPage />
      </Suspense>
    ),
    visible: false,
    public: true,
  },
  {
    name: "Administration RSVP",
    path: "/admin",
    element: (
      <Suspense fallback={Loading}>
        <AdminPage />
      </Suspense>
    ),
    visible: false,
    public: false,
  },
];
