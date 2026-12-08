import {
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  PackagePlus,
  PackageSearch,
  Search,
  type LucideIcon,
} from "lucide-react";

type Item = { label: string; to: string; icon: LucideIcon };
type Group = { title: string; items: Item[] };

export const navGroups: Group[] = [
  {
    title: "Navegação",
    items: [{ label: "Visão geral", to: "/", icon: LayoutDashboard }],
  },
  {
    title: "Operações",
    items: [
      { label: "Nova devolução", to: "/nova-devolucao", icon: PackagePlus },
      { label: "Devoluções", to: "/devolucoes", icon: PackageSearch },
      { label: "Pedidos da Zeladoria", to: "/pedidos-zeladoria", icon: ClipboardList },
    ],
  },
  {
    title: "Consulta",
    items: [
      { label: "Consulta de Código", to: "/consulta-codigo", icon: Search },
      { label: "Histórico de Material", to: "/historico-material", icon: History },
    ],
  },
  {
    title: "Documentos",
    items: [{ label: "Relatórios", to: "/relatorios", icon: FileText }],
  },
];

export function isNavItemActive(pathname: string, to: string) {
  return pathname === to || (to === "/pedidos-zeladoria" && pathname.startsWith(`${to}/`));
}
