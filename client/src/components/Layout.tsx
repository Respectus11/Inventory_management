import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ClipboardList,
  LogOut,
  Menu,
  Package,
  ShoppingCart,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../services/apiClient';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/analytics',
    label: 'Dashboard & Analytics',
    icon: <BarChart3 className="h-4 w-4" />,
    roles: ['OWNER', 'ADMIN'],
  },
  {
    to: '/pos',
    label: 'POS Checkout',
    icon: <ShoppingCart className="h-4 w-4" />,
    roles: ['CASHIER', 'OWNER'],
  },
  {
    to: '/products',
    label: 'Product Catalog',
    icon: <Package className="h-4 w-4" />,
    roles: ['CASHIER', 'INVENTORY_CLERK', 'OWNER', 'ADMIN'],
  },
  {
    to: '/inventory',
    label: 'Inventory & Alerts',
    icon: <Boxes className="h-4 w-4" />,
    roles: ['INVENTORY_CLERK', 'OWNER', 'ADMIN'],
  },
  {
    to: '/suppliers',
    label: 'Suppliers & POs',
    icon: <Truck className="h-4 w-4" />,
    roles: ['INVENTORY_CLERK', 'OWNER', 'ADMIN'],
  },
  {
    to: '/admin',
    label: 'Users & Audit Logs',
    icon: <Users className="h-4 w-4" />,
    roles: ['OWNER', 'ADMIN'],
  },
];

export const Layout: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (!user) return null;

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 transform bg-[#143058] text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="h-6 w-6 text-teal-400" />
            <div>
              <span className="block text-base font-bold tracking-tight">RetailFlow</span>
              <span className="block text-[11px] text-slate-300">Group 03 • Supply Chain</span>
            </div>
          </div>
          <button onClick={() => setMobileOpen(false)} className="lg:hidden text-slate-300 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-4 space-y-1 px-3">
          {visibleNav.map((item) => {
            const label =
              user.role === 'CASHIER' && item.to === '/products' ? 'Price Lookup' : item.label;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#0F766E] text-white shadow-sm'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                {item.icon}
                <span>{label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 border-t border-white/10 p-4">
          <div className="mb-3">
            <p className="text-sm font-semibold text-white truncate">{user.full_name}</p>
            <p className="text-xs text-teal-300 font-medium">{user.role.replace('_', ' ')}</p>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/20"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="no-print flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="text-sm font-medium text-slate-500">
            Automated Inventory &amp; Supply Chain Tracking System
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-[#143058]">
              {user.username} ({user.role})
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
