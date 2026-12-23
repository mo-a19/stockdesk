"use client";

import { cn } from "cn";
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  ChevronsUpDown,
  ClipboardList,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Settings,
  TriangleAlert,
  Truck,
  UserRound,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { Role } from "@/db/schema";
import { can, type Permission, roleLabels } from "@/lib/permissions";
import { signOut } from "@/server/actions/auth";
import { Logo } from "./logo";
import { ThemeMenuItems } from "./theme-menu";

type NavItem = { href: string; label: string; icon: typeof Menu; permission: Permission; phone?: boolean; counts?: "lowStock" };

const items: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, permission: "stock.view", phone: true },
  { href: "/products", label: "Products", icon: Package, permission: "stock.view", phone: true },
  { href: "/orders", label: "Orders", icon: ClipboardList, permission: "orders.receive", phone: true },
  { href: "/low-stock", label: "Low stock", icon: TriangleAlert, permission: "stock.view", counts: "lowStock" },
  { href: "/suppliers", label: "Suppliers", icon: Truck, permission: "suppliers.manage" },
  { href: "/locations", label: "Locations", icon: MapPin, permission: "stock.view", phone: true },
  { href: "/transfers", label: "Transfers", icon: ArrowLeftRight, permission: "stock.view" },
  { href: "/history", label: "Stock history", icon: History, permission: "stock.view" },
  { href: "/reports", label: "Reports", icon: ChartNoAxesCombined, permission: "reports.view" },
  { href: "/team", label: "Team", icon: Users, permission: "team.manage" },
  { href: "/settings", label: "Settings", icon: Settings, permission: "settings.manage" },
];

export type NavUser = { name: string; email: string; role: Role; company: string; lowStock: number };

function useNav(user: NavUser) {
  const pathname = usePathname();
  return items
    .filter((item) => can(user.role, item.permission))
    .map((item) => ({
      ...item,
      count: item.counts ? user[item.counts] : 0,
      active: pathname === item.href || pathname.startsWith(`${item.href}/`),
    }));
}

function Count({ value }: { value: number }) {
  if (value === 0) return null;
  return (
    <span className="ml-auto rounded-full bg-warning-fill px-2 text-xs leading-5 font-semibold text-[oklch(0.25_0.04_70)] tabular-nums">
      {value > 99 ? "99+" : value}
    </span>
  );
}

export function Sidebar({ user }: { user: NavUser }) {
  const nav = useNav(user);
  return (
    <aside aria-label="Sidebar" className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-sidebar text-sidebar-foreground md:flex">
      <Link href="/dashboard" className="px-5 pt-5 pb-1 text-sidebar-accent-foreground">
        <Logo />
      </Link>
      <p className="truncate px-5 pb-5 pl-14.5 text-sm text-sidebar-foreground/80" title={user.company}>
        {user.company}
      </p>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3">
        <ul className="flex flex-col gap-0.5">
          {nav.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                className={cn(
                  "relative flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                  item.active && "bg-sidebar-accent text-sidebar-accent-foreground",
                )}
              >
                <item.icon
                  className={cn("size-4.5", item.active && "text-sidebar-primary")}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                {item.label}
                <Count value={item.count} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <UserMenu user={user} />
      </div>
    </aside>
  );
}

function UserMenu({ user }: { user: NavUser }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left outline-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        <Initials name={user.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-sidebar-accent-foreground">{user.name}</span>
          <span className="block text-xs">{roleLabels[user.role]}</span>
        </span>
        <ChevronsUpDown className="size-4" aria-hidden="true" />
        <span className="sr-only">Open account menu</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-54">
        <UserMenuItems user={user} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenuItems({ user }: { user: NavUser }) {
  return (
    <>
      <DropdownMenuLabel className="truncate font-normal">{user.email}</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuItem asChild>
        <Link href="/account">
          <UserRound aria-hidden="true" /> Your login
        </Link>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <ThemeMenuItems />
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => void signOut()}>
        <LogOut aria-hidden="true" /> Log out
      </DropdownMenuItem>
    </>
  );
}

function Initials({ name }: { name: string }) {
  const letters = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground"
    >
      {letters}
    </span>
  );
}

export function PhoneHeader({ user }: { user: NavUser }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 bg-sidebar px-4 text-sidebar-accent-foreground md:hidden">
      <Link href="/dashboard" className="flex min-w-0 items-center gap-3">
        <Logo />
        <span className="truncate text-sm text-sidebar-foreground/80">{user.company}</span>
      </Link>
      <DropdownMenu>
        <DropdownMenuTrigger className="rounded-full p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <Initials name={user.name} />
          <span className="sr-only">Open account menu</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <UserMenuItems user={user} />
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}

const tabClass =
  "flex h-full w-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground outline-none focus-visible:bg-accent aria-[current=page]:text-primary";

export function PhoneTabs({ user }: { user: NavUser }) {
  const [open, setOpen] = useState(false);
  const nav = useNav(user);
  const tabs = nav.filter((item) => item.phone);
  const rest = nav.filter((item) => !item.phone);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex h-16">
        {tabs.map((item) => (
          <li key={item.href} className="min-w-0 flex-1">
            <Link href={item.href} aria-current={item.active ? "page" : undefined} className={tabClass}>
              <item.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
              {item.label}
            </Link>
          </li>
        ))}
        {rest.length > 0 && (
          <li className="min-w-0 flex-1">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger className={cn(tabClass, rest.some((item) => item.active) && "text-primary")}>
                <span className="relative">
                  <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
                  {rest.some((item) => item.count > 0) && (
                    <span aria-hidden="true" className="absolute -top-1 -right-1.5 size-2.5 rounded-full bg-warning-fill" />
                  )}
                </span>
                More
              </SheetTrigger>
              <SheetContent side="bottom" className="max-h-[80dvh] rounded-t-2xl pb-6">
                <SheetHeader>
                  <SheetTitle>More</SheetTitle>
                  <SheetDescription className="sr-only">Other pages in StockDesk</SheetDescription>
                </SheetHeader>
                <ul className="overflow-y-auto px-2">
                  {rest.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={item.active ? "page" : undefined}
                        className="flex h-12 items-center gap-3 rounded-lg px-3 text-base font-medium outline-none hover:bg-accent focus-visible:bg-accent aria-[current=page]:text-primary"
                      >
                        <item.icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                        {item.label}
                        <Count value={item.count} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </SheetContent>
            </Sheet>
          </li>
        )}
      </ul>
    </nav>
  );
}
