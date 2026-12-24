import React from 'react';
import { Navigate, Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { getDefaultRouteForRole, useAuth } from '../context/AuthContext';
import { UserRole } from '../services/apiClient';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({ allowedRoles, children }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        Loading session...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center p-6">
        <div className="max-w-md rounded-xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Access Denied</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your role (<span className="font-semibold">{user.role}</span>) does not have permission to view this page.
          </p>
          <Link
            to={getDefaultRouteForRole(user.role)}
            className="mt-6 inline-block rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
          >
            Return to Home Module
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
