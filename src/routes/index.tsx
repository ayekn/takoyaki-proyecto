import { createFileRoute } from "@tanstack/react-router";
import CashRegisterApp from "@/components/CashRegister";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Caja POS Argentina — Gestión de Caja" },
      {
        name: "description",
        content:
          "Sistema de gestión de caja para retail argentino: apertura, ventas, cambio inteligente, historial, auditoría y cierre.",
      },
      { property: "og:title", content: "Caja POS Argentina — Gestión de Caja" },
      {
        property: "og:description",
        content:
          "Apertura, ventas, cambio inteligente, historial, auditoría y cierre de caja.",
      },
    ],
  }),
  component: Index,
});

function Index() {
  return <CashRegisterApp />;
}
