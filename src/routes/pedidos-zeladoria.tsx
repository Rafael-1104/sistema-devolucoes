import { createFileRoute, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/pedidos-zeladoria")({
  component: () => <Outlet />,
});
