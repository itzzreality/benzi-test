import React, { useState } from 'react';
import {
  BookOpen,
  ClipboardCheck,
  LogOut,
  Menu,
  RotateCcw,
  Settings,
  Shield,
  Users,
  X,
} from 'lucide-react';
import type { UserAccount } from '../types/lms';
import { PWAInstallButton } from './PWAControls';
import { BenzilLogo } from './UIPrimitives';

export type NavSection = 'batches' | 'students' | 'tests' | 'admins' | 'my-results' | 'settings';

interface DashboardShellProps {
  user: UserAccount;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenCredits: () => void;
  onSignOut: () => void;
  onResetDemoData: () => void;
  pageTitle: string;
  pageBreadcrumb?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  user,
  activeSection,
  onSelectSection,
  onOpenCredits,
  onSignOut,
  onResetDemoData,
  pageTitle,
  pageBreadcrumb,
  headerAction,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    user.role === 'student'
      ? [
          { id: 'batches', label: 'My Batches', icon: BookOpen },
          { id: 'my-results', label: 'My Results', icon: ClipboardCheck },
          { id: 'settings', label: 'Settings', icon: Settings },
        ]
      : user.role === 'owner'
        ? [
            { id: 'batches', label: 'Batches', icon: BookOpen },
            { id: 'students', label: 'Students', icon: Users },
            { id: 'tests', label: 'Test Portal', icon: ClipboardCheck },
            { id: 'admins', label: 'Manage Admins', icon: Shield },
            { id: 'settings', label: 'Settings', icon: Settings },
          ]
        : [
            { id: 'batches', label: 'Batches', icon: BookOpen },
            { id: 'students', label: 'Students', icon: Users },
            { id: 'tests', label: 'Test Portal', icon: ClipboardCheck },
            { id: 'settings', label: 'Settings', icon: Settings },
          ];

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  const roleLabel = user.role === 'owner' ? 'Owner' : user.role === 'admin' ? 'Admin' : 'Student';

  const sidebarContent = (
    <div className="bg-forest-gradient flex h-full flex-col text-emerald-50">
      <div className="flex h-20 items-center justify-between border-b border-white/10 px-4">
        <BenzilLogo variant="dark" onClick={onOpenCredits} className="h-12" />
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-emerald-200 hover:bg-white/10 hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition whitespace-nowrap ${
                isActive
                  ? 'bg-emerald-500 text-[#042119] font-semibold shadow-sm'
                  : 'text-emerald-100/85 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-4 space-y-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="truncate text-xs text-emerald-200/80">
            {roleLabel} · {user.email}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-2 text-xs font-medium text-white transition hover:bg-white/20 whitespace-nowrap"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
          {user.role !== 'student' && (
            <button
              type="button"
              onClick={onResetDemoData}
              title="Reset local workspace"
              aria-label="Reset local workspace"
              className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/10 p-2 text-emerald-100 transition hover:bg-white/20 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F8F5] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-[#041E17]/65"
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-emerald-950/10 bg-white px-4 sm:px-6 lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-1.5 text-[#072019] hover:bg-emerald-50 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              {pageBreadcrumb && (
                <p className="hidden truncate text-xs font-medium text-emerald-800/70 sm:block">
                  {pageBreadcrumb}
                </p>
              )}
              <h1 className="truncate font-display text-base font-bold tracking-tight text-[#072019] sm:text-lg">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="subtle" />
            {headerAction}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};
