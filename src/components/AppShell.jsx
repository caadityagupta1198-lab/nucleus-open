import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FileText,
  Home,
  Inbox,
  Landmark,
  LogOut,
  Menu,
  Package,
  Plug,
  Repeat,
  Search,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Users,
} from 'lucide-react'
import NucleusWordmark from './NucleusWordmark.jsx'
import { useAuth } from '../context/AuthContext.jsx'

const NAV_TREE = [
  { key: 'home', label: 'Home', icon: Home, to: '/insights' },
  {
    key: 'users',
    label: 'Users',
    icon: Users,
    children: [
      { to: '/users/onboarding', label: 'Onboarding & KYC' },
      { to: '/catalog/parties', label: 'Customers & Vendors' },
    ],
  },
  {
    key: 'catalogue',
    label: 'Catalogue',
    icon: Package,
    children: [
      { to: '/catalog/skus', label: 'Products & SKUs' },
    ],
  },
  {
    key: 'trade',
    label: 'Trade',
    icon: Repeat,
    children: [
      { to: '/purchases/auctions', label: 'RFQs & Auctions' },
    ],
  },
  {
    key: 'sales',
    label: 'Sales',
    icon: ShoppingCart,
    children: [
      { to: '/sales/purchase-orders', label: 'Purchase Orders' },
      { to: '/sales/invoices', label: 'Invoices' },
      { to: '/sales/deal-settings', label: 'Deal Settings' },
    ],
  },
  {
    key: 'purchases',
    label: 'Purchases',
    icon: ShoppingBag,
    children: [
      { to: '/purchases/bills', label: 'Purchase Bills' },
      { to: '/purchases/payments', label: 'Vendor Payouts' },
    ],
  },
  { key: 'shipping', label: 'Shipping', icon: Truck, to: '/shipping' },
  {
    key: 'accounts',
    label: 'Accounts',
    icon: Landmark,
    children: [
      { to: '/accounts/payment-requests', label: 'Payment Requests' },
      { to: '/accounts/transactions', label: 'Transactions' },
    ],
  },
  { key: 'inbox', label: 'Inbox', icon: Inbox, to: '/conversations' },
  {
    key: 'cashflow',
    label: 'Cashflow Manager',
    icon: CreditCard,
    children: [
      { to: '/cashflow/customer-payments', label: 'Customer Payments' },
    ],
  },
  {
    key: 'integrations',
    label: 'Integrations',
    icon: Plug,
    children: [
      { to: '/integrations', label: 'Tools & API Hub' },
      { to: '/integrations/zoho', label: 'Zoho Books Sync' },
      { to: '/integrations/bank', label: 'Bank Modules' },
    ],
  },
  { key: 'analytics', label: 'Analytics', icon: BarChart3, to: '/insights' },
  { key: 'guide', label: 'System Guide', icon: BookOpen, to: '/guide' },
]

const ROUTE_META = {
  '/sales/purchase-orders': { section: 'Sales', title: 'Purchase Orders', group: 'sales' },
  '/sales/invoices': { section: 'Sales', title: 'Invoices', group: 'sales' },
  '/sales/deal-settings': { section: 'Sales', title: 'Deal Settings', group: 'sales' },
  '/purchases/bills': { section: 'Purchases', title: 'Purchase Bills', group: 'purchases' },
  '/purchases/payments': { section: 'Purchases', title: 'Vendor Payouts', group: 'purchases' },
  '/purchases/auctions': { section: 'Trade', title: 'RFQs & Auctions', group: 'trade' },
  '/shipping': { section: 'Shipping', title: 'Proof & Dispatches', group: 'shipping' },
  '/catalog/skus': { section: 'Catalogue', title: 'Products & SKUs', group: 'catalogue' },
  '/catalog/parties': { section: 'Users', title: 'Customers & Vendors', group: 'users' },
  '/users/onboarding': { section: 'Users', title: 'Onboarding & KYC', group: 'users' },
  '/accounts/payment-requests': { section: 'Accounts', title: 'Payment Requests', group: 'accounts' },
  '/accounts/transactions': { section: 'Accounts', title: 'Transactions', group: 'accounts' },
  '/cashflow/customer-payments': { section: 'Cashflow Manager', title: 'Customer Payments', group: 'cashflow' },
  '/integrations': { section: 'Integrations', title: 'Tools & API Hub', group: 'integrations' },
  '/integrations/zoho': { section: 'Integrations', title: 'Zoho Books Sync', group: 'integrations' },
  '/integrations/bank': { section: 'Integrations', title: 'Bank Modules', group: 'integrations' },
  '/insights': { section: 'Analytics', title: 'Insights', group: 'analytics' },
  '/conversations': { section: 'Inbox', title: 'Conversations', group: 'inbox' },
  '/guide': { section: 'Resources', title: 'System Guide', group: 'guide' },
}

export default function AppShell({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [globalQuery, setGlobalQuery] = useState('')

  const meta = ROUTE_META[location.pathname] || { section: 'Sales', title: 'Purchase Orders', group: 'sales' }
  const [openGroups, setOpenGroups] = useState({
    sales: true,
    purchases: true,
    accounts: true,
    integrations: true,
    cashflow: false,
    users: false,
    catalogue: false,
    trade: false,
  })

  function toggleGroup(key) {
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  async function handleLogout() {
    await logout()
    navigate('/', { replace: true })
  }

  function handleGlobalSearch(e) {
    if (e.key === 'Enter' && globalQuery.trim()) {
      navigate(`/sales/purchase-orders?q=${encodeURIComponent(globalQuery.trim())}`)
    }
  }

  return (
    <div className="nucleus-app">
      <header className="nucleus-topbar">
        <div className="nucleus-topbar-left">
          <div className="nucleus-brand-slot">
            <NavLink to="/sales/purchase-orders" className="nucleus-brand-link">
              <NucleusWordmark />
            </NavLink>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label="Toggle sidebar"
              onClick={() => {
                if (window.innerWidth <= 860) setSidebarOpen((v) => !v)
                else setCollapsed((v) => !v)
              }}
            >
              <Menu size={19} />
            </button>
          </div>

          <div className="nucleus-global-search">
            <Search size={15} />
            <input
              type="search"
              placeholder="Search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              onKeyDown={handleGlobalSearch}
              aria-label="Global search"
            />
          </div>
        </div>

        <div className="nucleus-topbar-right">
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            title="View Payment Requests"
            aria-label="Notifications"
            onClick={() => navigate('/accounts/payment-requests')}
          >
            <Bell size={18} />
          </button>
          <div className="nucleus-profile">
            <div className="nucleus-profile-text">
              <span className="name">{user?.name || 'Operator'}</span>
              <span className="role">{user?.role || 'Accounts'}</span>
            </div>
            <div className="nucleus-avatar-cyan">{user?.avatar_initials || 'AS'}</div>
          </div>
          <button
            id="btn-topbar-logout"
            type="button"
            className="n-topbar-logout"
            onClick={handleLogout}
            title="Log Out of Naitya Portal"
          >
            <LogOut size={15} />
            <span>Log Out</span>
          </button>
        </div>
      </header>

      <div className="nucleus-body">
        <aside className={`nucleus-sidebar ${sidebarOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
          <nav className="nucleus-nav" aria-label="Primary navigation">
            {NAV_TREE.map((item) => {
              const Icon = item.icon
              if (!item.children) {
                return (
                  <NavLink
                    key={item.key}
                    to={item.to}
                    className={({ isActive }) => `n-nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => setSidebarOpen(false)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </NavLink>
                )
              }
              const isOpen = openGroups[item.key] || meta.group === item.key
              return (
                <div key={item.key} className="n-nav-group">
                  <button
                    type="button"
                    className={`n-nav-item n-nav-parent ${meta.group === item.key ? 'group-active' : ''}`}
                    onClick={() => toggleGroup(item.key)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {isOpen ? <ChevronDown size={14} className="caret" /> : <ChevronRight size={14} className="caret" />}
                  </button>
                  {isOpen && (
                    <div className="n-nav-children">
                      {item.children.map((child) => (
                        <NavLink
                          key={child.to}
                          to={child.to}
                          className={({ isActive }) => `n-nav-child ${isActive ? 'active' : ''}`}
                          onClick={() => setSidebarOpen(false)}
                        >
                          {child.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </nav>

          <div className="nucleus-sidebar-footer">
            <button id="btn-logout" type="button" className="n-logout-btn" onClick={handleLogout}>
              <LogOut size={16} />
              <span>Log Out</span>
            </button>
            <div className="nucleus-sidebar-copy">
              Naitya Portal · <FileText size={10} style={{ verticalAlign: -1 }} /> Trade &amp; Finance
            </div>
          </div>
        </aside>

        <main className="nucleus-main">
          <div className="nucleus-breadcrumb">
            <span className="muted">{meta.section}</span>
            <span className="slash">/</span>
            <span className="active">{meta.title}</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  )
}
