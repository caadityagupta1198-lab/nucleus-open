import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Globe, Heart, Lock, Mail, User } from 'lucide-react'
import { api } from '../api.js'
import NucleusWordmark from '../components/NucleusWordmark.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/ToastContext.jsx'

function EcosystemIllustration() {
  return (
    <svg viewBox="0 0 600 360" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Nucleus SaaS platform modules diagram">
      {/* Subtle dashed curves */}
      <path d="M98 118 C65 110, 62 160, 108 158" stroke="#4a403a" strokeWidth="1.2" strokeDasharray="4 4" fill="none" />
      <path d="M475 95 C520 92, 535 128, 505 150" stroke="#4a403a" strokeWidth="1.2" strokeDasharray="4 4" fill="none" />
      <path d="M88 265 L125 265" stroke="#d5cbc0" strokeWidth="1.2" />

      {/* Sparkle diamonds */}
      <rect x="66" y="74" width="10" height="10" rx="2" transform="rotate(45 66 74)" fill="#f59e0b" />
      <rect x="524" y="64" width="10" height="10" rx="2" transform="rotate(45 524 64)" fill="#f59e0b" />
      <rect x="540" y="218" width="9" height="9" rx="2" transform="rotate(45 540 218)" fill="#f59e0b" />
      <rect x="44" y="250" width="8" height="8" rx="2" transform="rotate(45 44 250)" fill="#fde09a" />
      <circle cx="570" cy="148" r="4" fill="#e6dfd7" />
      <circle cx="28" cy="186" r="4" fill="#e6dfd7" />

      {/* Central ERP Grid Frame */}
      <rect x="165" y="78" width="236" height="202" rx="14" fill="#fdfcfa" stroke="#ddd5cc" strokeWidth="1.4" />
      <line x1="165" y1="108" x2="401" y2="108" stroke="#e8e1d9" strokeWidth="1.2" />
      <circle cx="185" cy="93" r="4" fill="#e4dcd3" />
      <rect x="200" y="89" width="138" height="8" rx="4" fill="#efe9e1" />

      {/* Internal table grid lines */}
      <line x1="185" y1="145" x2="381" y2="145" stroke="#ede7df" strokeWidth="1.2" />
      <line x1="185" y1="185" x2="381" y2="185" stroke="#ede7df" strokeWidth="1.2" />
      <line x1="185" y1="225" x2="381" y2="225" stroke="#ede7df" strokeWidth="1.2" />
      <line x1="252" y1="120" x2="252" y2="262" stroke="#ede7df" strokeWidth="1.2" />
      <line x1="316" y1="120" x2="316" y2="262" stroke="#ede7df" strokeWidth="1.2" />

      {/* Sales Bar Chart Card */}
      <rect x="108" y="138" width="84" height="58" rx="10" fill="#f59e0b" />
      <rect x="124" y="166" width="8" height="16" rx="2" fill="#ffffff" />
      <rect x="137" y="158" width="8" height="24" rx="2" fill="#ffffff" />
      <rect x="150" y="162" width="8" height="20" rx="2" fill="#ffffff" />
      <rect x="163" y="149" width="8" height="33" rx="2" fill="#ffffff" />
      <text x="111" y="132" fontSize="10" fontWeight="600" fill="#5c534c" fontFamily="Inter, sans-serif">Sales</text>

      {/* Insights Line Chart Card */}
      <rect x="330" y="182" width="166" height="94" rx="12" fill="#ffffff" stroke="#e6dfd7" strokeWidth="1.2" />
      <path d="M348 232 C366 202, 388 242, 412 208 C430 185, 456 212, 476 204" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" fill="none" />
      <rect x="348" y="246" width="128" height="6" rx="3" fill="#fde3a8" />
      <rect x="348" y="259" width="96" height="5" rx="2.5" fill="#f3eee8" />
      <circle cx="332" cy="186" r="14" fill="#f59e0b" />
      <path d="M326 190 L336 181 M336 181 L329 181 M336 181 L336 188" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

      {/* Decorative icon nodes */}
      <circle cx="204" cy="68" r="21" fill="#faf8f5" stroke="#ddd5cc" strokeWidth="1.2" />
      <path d="M204 59 L212 63 V69 C212 73 208 76 204 77 C200 76 196 73 196 69 V63 Z" stroke="#af917f" strokeWidth="1.4" fill="none" />

      <circle cx="384" cy="68" r="24" fill="#faf8f5" stroke="#ddd5cc" strokeWidth="1.2" />
      <rect x="374" y="61" width="18" height="13" rx="2" stroke="#af917f" strokeWidth="1.4" fill="none" />
      <line x1="378" y1="65" x2="388" y2="65" stroke="#af917f" strokeWidth="1.4" />

      <circle cx="430" cy="144" r="18" fill="#faf8f5" stroke="#ddd5cc" strokeWidth="1.2" />
      <rect x="421" y="138" width="14" height="10" rx="1.5" stroke="#af917f" strokeWidth="1.3" fill="none" />
      <circle cx="425" cy="150" r="2" fill="#af917f" />
      <circle cx="433" cy="150" r="2" fill="#af917f" />

      <circle cx="222" cy="284" r="19" fill="#faf8f5" stroke="#ddd5cc" strokeWidth="1.2" />
      <rect x="213" y="278" width="18" height="12" rx="2" stroke="#af917f" strokeWidth="1.3" fill="none" />
      <circle cx="222" cy="284" r="2.2" fill="#af917f" />

      {/* Conversations Amber Bubble */}
      <circle cx="88" cy="232" r="15" fill="#f59e0b" />
      <rect x="81" y="226" width="14" height="10" rx="2" fill="#ffffff" />
      <line x1="84" y1="230" x2="92" y2="230" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" />

      {/* Brown Module Pills matching nucleus.poshn.app */}
      <g fontFamily="Inter, sans-serif" fontSize="11.5" fontWeight="600" fill="#ffffff" textAnchor="middle">
        <rect x="120" y="64" width="84" height="24" rx="12" fill="#623922" />
        <text x="162" y="80">Integrations</text>

        <rect x="400" y="54" width="76" height="24" rx="12" fill="#623922" />
        <text x="438" y="70">Purchases</text>

        <rect x="444" y="132" width="72" height="24" rx="12" fill="#623922" />
        <text x="480" y="148">Shipping</text>

        <rect x="86" y="242" width="96" height="24" rx="12" fill="#623922" />
        <text x="134" y="258">Conversations</text>

        <rect x="228" y="294" width="66" height="24" rx="12" fill="#623922" />
        <text x="261" y="310">Finance</text>

        <rect x="448" y="216" width="66" height="24" rx="12" fill="#623922" />
        <text x="481" y="232">Insights</text>
      </g>

      <text x="492" y="96" fontSize="10" fill="#6e635a" fontFamily="Inter, sans-serif">Payments</text>
      <text x="518" y="236" fontSize="9.5" fill="#6e635a" fontFamily="Inter, sans-serif" transform="rotate(62 518 236)">Accounting</text>
    </svg>
  )
}

export default function LoginPage() {
  const { setUser } = useAuth()
  const { notify } = useToast()
  const navigate = useNavigate()

  const [mode, setMode] = useState('otp') // 'otp' | 'email' | 'register'
  const [step, setStep] = useState(1) // OTP step 1 or 2
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [demoOtpHint, setDemoOtpHint] = useState('')

  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [demoLoginEnabled, setDemoLoginEnabled] = useState(true)

  useEffect(() => {
    api('/api/auth/config')
      .then((cfg) => setDemoLoginEnabled(cfg.demoLoginEnabled !== false))
      .catch(() => {})
  }, [])

  async function handleRequestOtp(e) {
    e.preventDefault()
    setError('')
    const digits = phone.replace(/\D/g, '')
    if (digits.length !== 10) {
      setError('Please enter a valid 10-digit phone number.')
      return
    }
    setBusy(true)
    try {
      const res = await api('/api/auth/otp/request', { method: 'POST', body: { phone: digits } })
      setPhone(digits)
      setDemoOtpHint(res.demoOtp || '')
      if (res.demoOtp) setOtp(res.demoOtp)
      setStep(2)
      notify(res.demoOtp ? 'OTP generated — demo code prefilled' : 'OTP sent to your phone number', 'info')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api('/api/auth/otp/verify', { method: 'POST', body: { phone, otp } })
      setUser(res.user)
      notify(`Welcome back, ${res.user.name}!`)
      navigate('/sales/purchase-orders', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleEmailLogin(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api('/api/auth/login', { method: 'POST', body: { email, password } })
      setUser(res.user)
      notify(`Signed in as ${res.user.name}`)
      navigate('/sales/purchase-orders', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleRegister(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api('/api/auth/register', { method: 'POST', body: { name, company, email, password } })
      setUser(res.user)
      notify('Account created and signed in!')
      navigate('/sales/purchase-orders', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDemoLogin() {
    setError('')
    setBusy(true)
    try {
      const res = await api('/api/auth/demo', { method: 'POST' })
      setUser(res.user)
      notify('Entered Nucleus Open demo workspace')
      navigate('/sales/purchase-orders', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-shell">
      <section className="login-hero">
        <div className="login-hero-brand">
          <NucleusWordmark />
        </div>

        <div className="login-illustration-wrap">
          <EcosystemIllustration />
        </div>

        <div className="login-hero-copy">
          <h1>FULL STACK SAAS SOLUTION FOR THE MSMEs</h1>
          <p>
            Purchases &amp; Sales, SKUs, Stocks, Auctioning, Payables &amp; Receivables,
            Finance &amp; Accounting and more
          </p>
        </div>
      </section>

      <main className="login-panel">
        <header className="login-topbar">
          <a
            href="https://www.linkedin.com/company/poshn"
            target="_blank"
            rel="noreferrer"
            className="login-icon-link"
            aria-label="Poshn LinkedIn"
            title="Poshn on LinkedIn"
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.07 12.11 17.07 13.6V19.5H20.44V13.02Z" />
            </svg>
          </a>
          <a
            href="https://poshn.co/"
            target="_blank"
            rel="noreferrer"
            className="login-icon-link"
            aria-label="Poshn Website"
            title="Visit poshn.co"
          >
            <Globe size={18} />
          </a>
        </header>

        <div className="login-form-wrap">
          <h2>Welcome Back!</h2>
          <p className="login-subtitle">Please login to your account</p>

          <div className="login-tabs" role="tablist" aria-label="Sign in method">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'otp'}
              className={`login-tab ${mode === 'otp' ? 'active' : ''}`}
              onClick={() => { setMode('otp'); setError('') }}
            >
              Phone OTP
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'email'}
              className={`login-tab ${mode === 'email' ? 'active' : ''}`}
              onClick={() => { setMode('email'); setError('') }}
            >
              Email
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`login-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => { setMode('register'); setError('') }}
            >
              Create Account
            </button>
          </div>

          {error && <div className="login-alert login-alert-error">{error}</div>}

          {mode === 'otp' && step === 1 && (
            <form onSubmit={handleRequestOtp}>
              <div className="field">
                <label className="field-label" htmlFor="login-phone">
                  Phone Number <span className="req">*</span>
                </label>
                <hr className="login-divider" style={{ margin: '2px 0 8px' }} />
                <div className="phone-group">
                  <span className="phone-prefix">+91</span>
                  <input
                    id="login-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="Enter your 10 digits phone number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    autoComplete="tel-national"
                    required
                  />
                </div>
              </div>

              <button
                id="btn-request-otp"
                type="submit"
                className="btn btn-primary btn-block"
                style={{ marginTop: 22 }}
                disabled={busy}
              >
                {busy ? 'Sending OTP...' : 'Continue'}
              </button>
            </form>
          )}

          {mode === 'otp' && step === 2 && (
            <form onSubmit={handleVerifyOtp}>
              {demoOtpHint && (
                <div className="login-alert login-alert-info">
                  Self-hosted demo OTP for <strong>+91 {phone}</strong>:{' '}
                  <strong className="tabular">{demoOtpHint}</strong>
                </div>
              )}
              <div className="field">
                <label className="field-label" htmlFor="login-otp">
                  6-Digit Verification Code <span className="req">*</span>
                </label>
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="input tabular"
                  style={{ fontSize: 18, letterSpacing: '0.28em', textAlign: 'center', fontWeight: 700 }}
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  required
                />
              </div>
              <button
                id="btn-verify-otp"
                type="submit"
                className="btn btn-primary btn-block"
                style={{ marginTop: 18 }}
                disabled={busy}
              >
                {busy ? 'Verifying...' : 'Verify & Open Purchase Orders'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                style={{ marginTop: 8 }}
                onClick={() => { setStep(1); setOtp(''); setError('') }}
              >
                Change phone number
              </button>
            </form>
          )}

          {mode === 'email' && (
            <form onSubmit={handleEmailLogin} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="field">
                <label className="field-label" htmlFor="login-email">Email Address</label>
                <div className="input-with-icon">
                  <Mail size={15} />
                  <input
                    id="login-email"
                    type="email"
                    className="input"
                    placeholder="demo@nucleus-open.local"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="login-password">Password</label>
                <div className="input-with-icon">
                  <Lock size={15} />
                  <input
                    id="login-password"
                    type="password"
                    className="input"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
              </div>
              <button id="btn-email-login" type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label className="field-label" htmlFor="reg-name">Full Name</label>
                <div className="input-with-icon">
                  <User size={15} />
                  <input
                    id="reg-name"
                    type="text"
                    className="input"
                    placeholder="e.g. Priya Verma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="reg-company">Company Name</label>
                <input
                  id="reg-company"
                  type="text"
                  className="input"
                  placeholder="e.g. Verma Agro Commodities"
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="reg-email">Email</label>
                <input
                  id="reg-email"
                  type="email"
                  className="input"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="reg-password">Password (6+ chars)</label>
                <input
                  id="reg-password"
                  type="password"
                  className="input"
                  placeholder="Create password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>
              <button id="btn-register" type="submit" className="btn btn-primary btn-block" disabled={busy}>
                {busy ? 'Creating...' : 'Create Free Open-Source Account'}
              </button>
            </form>
          )}

          {demoLoginEnabled && (
            <div className="demo-strip">
              <span>Want to explore immediately?</span>
              <button
                id="btn-demo-workspace"
                type="button"
                className="btn btn-amber btn-block"
                onClick={handleDemoLogin}
                disabled={busy}
              >
                <span>Enter Demo Workspace</span>
                <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>

        <footer className="login-footer">
          <span>
            Nucleus Open (MIT) · Crafted with <Heart size={12} fill="#dc2626" className="heart" style={{ verticalAlign: -1 }} /> for MSMEs
          </span>
        </footer>
      </main>
    </div>
  )
}
