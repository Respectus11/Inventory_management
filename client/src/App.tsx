import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, getDefaultRouteForRole, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { RoleGuard } from './components/RoleGuard';
import { LoginPage } from './pages/LoginPage';
import { CheckoutPOS } from './pages/CheckoutPOS';
import { ProductCatalog } from './pages/ProductCatalog';
import { InventoryOps } from './pages/InventoryOps';
import { SuppliersPO } from './pages/SuppliersPO';
import { AnalyticsView } from './pages/AnalyticsView';
import { AdminUsersAudit } from './pages/AdminUsersAudit';

const HomeRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getDefaultRouteForRole(user.role)} replace />;
};

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomeRedirect />} />

          <Route element={<Layout />}>
            <Route
              path="/pos"
              element={
                <RoleGuard allowedRoles={['CASHIER', 'OWNER']}>
                  <CheckoutPOS />
                </RoleGuard>
              }
            />
            <Route
              path="/products"
              element={
                <RoleGuard allowedRoles={['CASHIER', 'INVENTORY_CLERK', 'OWNER', 'ADMIN']}>
                  <ProductCatalog />
                </RoleGuard>
              }
            />
            <Route
              path="/inventory"
              element={
                <RoleGuard allowedRoles={['INVENTORY_CLERK', 'OWNER', 'ADMIN']}>
                  <InventoryOps />
                </RoleGuard>
              }
            />
            <Route
              path="/suppliers"
              element={
                <RoleGuard allowedRoles={['INVENTORY_CLERK', 'OWNER', 'ADMIN']}>
                  <SuppliersPO />
                </RoleGuard>
              }
            />
            <Route
              path="/analytics"
              element={
                <RoleGuard allowedRoles={['OWNER', 'ADMIN']}>
                  <AnalyticsView />
                </RoleGuard>
              }
            />
            <Route
              path="/admin"
              element={
                <RoleGuard allowedRoles={['OWNER', 'ADMIN']}>
                  <AdminUsersAudit />
                </RoleGuard>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
