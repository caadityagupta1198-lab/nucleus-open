import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './components/AppShell.jsx'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import { ToastProvider } from './context/ToastContext.jsx'
import AuctionsPage from './pages/AuctionsPage.jsx'
import BankModulePage from './pages/BankModulePage.jsx'
import ConversationsPage from './pages/ConversationsPage.jsx'
import CustomerPaymentsPage from './pages/CustomerPaymentsPage.jsx'
import DealSettingsPage from './pages/DealSettingsPage.jsx'
import InsightsPage from './pages/InsightsPage.jsx'
import IntegrationsHubPage from './pages/IntegrationsHubPage.jsx'
import InvoicesPage from './pages/InvoicesPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import OnboardingPage from './pages/OnboardingPage.jsx'
import PartiesPage from './pages/PartiesPage.jsx'
import PaymentRequestsPage from './pages/PaymentRequestsPage.jsx'
import PurchaseBillsPage from './pages/PurchaseBillsPage.jsx'
import PurchaseOrdersPage from './pages/PurchaseOrdersPage.jsx'
import ShippingPage from './pages/ShippingPage.jsx'
import SkusPage from './pages/SkusPage.jsx'
import SystemGuidePage from './pages/SystemGuidePage.jsx'
import TransactionsPage from './pages/TransactionsPage.jsx'
import VendorPaymentsPage from './pages/VendorPaymentsPage.jsx'
import ZohoIntegrationPage from './pages/ZohoIntegrationPage.jsx'
import NucleusWordmark from './components/NucleusWordmark.jsx'
import { Link } from 'react-router-dom'

function GuideRoute() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
        Loading Naitya Portal...
      </div>
    )
  }
  if (user) {
    return (
      <AppShell>
        <SystemGuidePage />
      </AppShell>
    )
  }
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-canvas, #fdfbf9)' }}>
      <header
        style={{
          height: 58,
          background: '#fff',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <Link to="/" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
          <NucleusWordmark />
        </Link>
        <Link to="/" className="btn btn-primary btn-sm">
          Log In
        </Link>
      </header>
      <main style={{ maxWidth: 1120, margin: '0 auto', padding: '24px 20px 48px' }}>
        <SystemGuidePage isPublic />
      </main>
    </div>
  )
}

function ProtectedLayout({ children }) {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
        Loading Naitya Portal...
      </div>
    )
  }
  if (!user) return <Navigate to="/" replace />
  return <AppShell>{children}</AppShell>
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return null
  if (user) return <Navigate to="/sales/purchase-orders" replace />
  return children
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<PublicRoute><LoginPage /></PublicRoute>} />
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route path="/guide" element={<GuideRoute />} />

            <Route path="/sales/purchase-orders" element={<ProtectedLayout><PurchaseOrdersPage /></ProtectedLayout>} />
            <Route path="/sales/invoices" element={<ProtectedLayout><InvoicesPage /></ProtectedLayout>} />
            <Route path="/sales/deal-settings" element={<ProtectedLayout><DealSettingsPage /></ProtectedLayout>} />
            <Route path="/purchases/bills" element={<ProtectedLayout><PurchaseBillsPage /></ProtectedLayout>} />
            <Route path="/purchases/payments" element={<ProtectedLayout><VendorPaymentsPage /></ProtectedLayout>} />
            <Route path="/purchases/auctions" element={<ProtectedLayout><AuctionsPage /></ProtectedLayout>} />
            <Route path="/shipping" element={<ProtectedLayout><ShippingPage /></ProtectedLayout>} />
            <Route path="/catalog/skus" element={<ProtectedLayout><SkusPage /></ProtectedLayout>} />
            <Route path="/catalog/parties" element={<ProtectedLayout><PartiesPage /></ProtectedLayout>} />
            <Route path="/users/onboarding" element={<ProtectedLayout><OnboardingPage /></ProtectedLayout>} />
            <Route path="/accounts/payment-requests" element={<ProtectedLayout><PaymentRequestsPage /></ProtectedLayout>} />
            <Route path="/accounts/transactions" element={<ProtectedLayout><TransactionsPage /></ProtectedLayout>} />
            <Route path="/cashflow/customer-payments" element={<ProtectedLayout><CustomerPaymentsPage /></ProtectedLayout>} />
            <Route path="/integrations" element={<ProtectedLayout><IntegrationsHubPage /></ProtectedLayout>} />
            <Route path="/integrations/zoho" element={<ProtectedLayout><ZohoIntegrationPage /></ProtectedLayout>} />
            <Route path="/integrations/bank" element={<ProtectedLayout><BankModulePage /></ProtectedLayout>} />
            <Route path="/insights" element={<ProtectedLayout><InsightsPage /></ProtectedLayout>} />
            <Route path="/conversations" element={<ProtectedLayout><ConversationsPage /></ProtectedLayout>} />

            <Route path="*" element={<Navigate to="/sales/purchase-orders" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  )
}
