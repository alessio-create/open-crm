import { PRODOTTO } from "@/prodotto";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  LayoutDashboard,
  Kanban,
  Users,
  Activity,
  Building2,
  TrendingUp,
  BarChart3,
  Settings,
  LogOut,
  FileSpreadsheet,
  CheckSquare,
  CalendarDays,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { NavLink } from "react-router-dom";
import { DMark } from "@/components/DMark";

const mainNav = [
  { title: "Panoramica", icon: LayoutDashboard, to: "/dashboard" },
  { title: "Pipeline", icon: Kanban, to: "/pipeline" },
  { title: "Contatti", icon: Users, to: "/contacts" },
  { title: "Aziende", icon: Building2, to: "/companies" },
  { title: "Attività", icon: Activity, to: "/activities" },
  { title: "Da fare", icon: CheckSquare, to: "/tasks" },
  { title: "Calendario", icon: CalendarDays, to: "/calendar" },
  { title: "Previsione", icon: TrendingUp, to: "/forecast" },
  { title: "Report", icon: BarChart3, to: "/reports" },
  { title: "Importa ed esporta", icon: FileSpreadsheet, to: "/data" },
];

export function AppSidebar() {
  const { signOut, user } = useAuth();

  const { data: profile } = useQuery({
    queryKey: ["profile-sidebar", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("avatar_url, full_name").eq("user_id", user!.id).single();
      return data;
    },
    enabled: !!user,
  });

  return (
    <Sidebar>
      <SidebarHeader className="p-4">
        <NavLink to="/" className="flex items-center gap-2">
          <DMark />
          <span className="font-display text-lg font-bold tracking-tight text-sidebar-primary">
            {PRODOTTO.nome}
          </span>
        </NavLink>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNav.map((item) => (
                <SidebarMenuItem key={item.title}>
                  {/* La voce attiva si riconosce dalla classe «active» che NavLink
                      mette da sola. Prima c'era una funzione in className: dentro
                      asChild lo Slot di Radix la convertiva in testo, quindi lo
                      stato attivo non si vedeva mai. */}
                  <SidebarMenuButton
                    asChild
                    className="[&.active]:bg-sidebar-primary [&.active]:font-semibold [&.active]:text-sidebar-primary-foreground [&.active]:hover:bg-sidebar-primary [&.active]:hover:text-sidebar-primary-foreground"
                  >
                    <NavLink to={item.to}>
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 space-y-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild>
              <NavLink to="/settings">
                <Settings className="h-4 w-4" />
                <span>Impostazioni</span>
              </NavLink>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={signOut}>
              <LogOut className="h-4 w-4" />
              <span>Esci</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {user && (
          <div className="flex items-center gap-2 px-2">
            <Avatar className="h-6 w-6">
              <AvatarImage src={profile?.avatar_url || ""} className="object-cover" />
              <AvatarFallback className="text-[10px]">{(profile?.full_name || user.email || "U").slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <p className="truncate text-xs text-sidebar-foreground">
              {profile?.full_name || user.email}
            </p>
          </div>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}
