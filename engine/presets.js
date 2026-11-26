module.exports = [
  {
    id: 'mobile-login',
    label: 'Mobile Login',
    width: 390,
    height: 844,
    html: `<div style="min-height:844px;background:#FAFAFA;padding:56px 28px 40px;display:flex;flex-direction:column;justify-content:space-between;font-family:'Segoe UI',sans-serif;">
  <div>
    <div style="width:44px;height:44px;border-radius:12px;background:#111827;display:flex;align-items:center;justify-content:center;margin-bottom:32px;">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="3" width="7" height="7" rx="1"></rect>
        <rect x="14" y="3" width="7" height="7" rx="1"></rect>
        <rect x="3" y="14" width="7" height="7" rx="1"></rect>
        <rect x="14" y="14" width="7" height="7" rx="1"></rect>
      </svg>
    </div>

    <h1 style="margin:0 0 8px;font-size:28px;font-weight:700;color:#111827;letter-spacing:-0.5px;">Welcome back</h1>
    <p style="margin:0 0 36px;font-size:15px;color:#6B7280;line-height:22px;">Sign in to continue to your workspace.</p>

    <div style="margin-bottom:18px;">
      <label style="display:block;font-size:13px;font-weight:600;color:#374151;margin-bottom:8px;">Email address</label>
      <input type="email" placeholder="alex@studio.com" style="width:100%;height:48px;padding:0 14px;border-radius:10px;border:1px solid #E5E7EB;background:#FFFFFF;font-size:14px;color:#111827;" />
    </div>

    <div style="margin-bottom:12px;">
      <label style="display:block;font-size:13px;font-weight:600;color:#374151;margin-bottom:8px;">Password</label>
      <input type="password" placeholder="Enter your password" style="width:100%;height:48px;padding:0 14px;border-radius:10px;border:1px solid #E5E7EB;background:#FFFFFF;font-size:14px;color:#111827;" />
    </div>

    <div style="text-align:right;margin-bottom:28px;">
      <span style="font-size:13px;font-weight:600;color:#111827;">Forgot password?</span>
    </div>

    <button style="width:100%;height:50px;border:none;border-radius:10px;background:#111827;color:#FFFFFF;font-size:15px;font-weight:600;box-shadow:0 8px 20px rgba(17,24,39,0.16);">Sign in</button>

    <div style="display:flex;align-items:center;margin:24px 0;">
      <div style="flex:1;height:1px;background:#E5E7EB;"></div>
      <span style="padding:0 12px;font-size:12px;color:#9CA3AF;">OR</span>
      <div style="flex:1;height:1px;background:#E5E7EB;"></div>
    </div>

    <button style="width:100%;height:48px;border:1px solid #E5E7EB;border-radius:10px;background:#FFFFFF;color:#111827;font-size:14px;font-weight:600;">Continue with Google</button>
  </div>

  <p style="text-align:center;margin:0;font-size:13px;color:#6B7280;">Don't have an account? <span style="color:#111827;font-weight:600;">Create one</span></p>
</div>`,
    css: '',
  },
  {
    id: 'saas-hero',
    label: 'SaaS Landing',
    width: 1440,
    height: 900,
    html: `<div style="min-height:900px;background:#FFFFFF;font-family:'Segoe UI',sans-serif;color:#0F172A;">
  <header style="height:76px;padding:0 72px;border-bottom:1px solid #F1F5F9;display:flex;align-items:center;justify-content:space-between;">
    <div style="display:flex;align-items:center;gap:10px;">
      <div style="width:28px;height:28px;border-radius:8px;background:#0F172A;"></div>
      <span style="font-size:16px;font-weight:700;color:#0F172A;">Kanso</span>
    </div>
    <nav style="display:flex;align-items:center;gap:32px;">
      <span style="font-size:14px;color:#475569;font-weight:500;">Product</span>
      <span style="font-size:14px;color:#475569;font-weight:500;">Pricing</span>
      <span style="font-size:14px;color:#475569;font-weight:500;">Changelog</span>
      <span style="font-size:14px;color:#475569;font-weight:500;">Docs</span>
    </nav>
    <div style="display:flex;align-items:center;gap:12px;">
      <span style="font-size:14px;font-weight:600;color:#334155;padding:10px 14px;">Log in</span>
      <div style="padding:10px 18px;border-radius:8px;background:#0F172A;color:#FFFFFF;font-size:14px;font-weight:600;">Get Started</div>
    </div>
  </header>

  <main style="max-width:1080px;margin:0 auto;padding:88px 24px 64px;text-align:center;">
    <div style="display:inline-block;padding:6px 14px;border-radius:999px;border:1px solid #E2E8F0;background:#F8FAFC;font-size:12px;font-weight:600;color:#475569;margin-bottom:24px;">New Release · Version 2.0</div>
    <h1 style="margin:0 auto 20px;max-width:740px;font-size:56px;line-height:64px;font-weight:700;letter-spacing:-1.5px;color:#0F172A;">Design with clarity.<br/>Ship without friction.</h1>
    <p style="margin:0 auto 36px;max-width:560px;font-size:18px;line-height:28px;color:#64748B;">A calm, minimalist workspace for teams who care deeply about craft, speed, and focus.</p>
    <div style="display:flex;justify-content:center;gap:14px;margin-bottom:64px;">
      <div style="padding:14px 28px;border-radius:10px;background:#0F172A;color:#FFFFFF;font-size:15px;font-weight:600;box-shadow:0 12px 28px rgba(15,23,42,0.16);">Start free trial</div>
      <div style="padding:14px 28px;border-radius:10px;border:1px solid #E2E8F0;background:#FFFFFF;color:#0F172A;font-size:15px;font-weight:600;">View live demo</div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px;text-align:left;">
      <div style="padding:28px;border-radius:16px;border:1px solid #E2E8F0;background:#FFFFFF;box-shadow:0 4px 16px rgba(15,23,42,0.04);">
        <div style="font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">01 · Speed</div>
        <h3 style="margin:0 0 8px;font-size:18px;font-weight:700;color:#0F172A;">Instant Feedback</h3>
        <p style="margin:0;font-size:14px;line-height:22px;color:#64748B;">Every interaction responds in under 50ms so your creative flow never breaks.</p>
      </div>
      <div style="padding:28px;border-radius:16px;border:1px solid #E2E8F0;background:#FFFFFF;box-shadow:0 4px 16px rgba(15,23,42,0.04);">
        <div style="font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">02 · Systems</div>
        <h3 style="margin:0 0 8px;font-size:18px;font-weight:700;color:#0F172A;">Reusable Tokens</h3>
        <p style="margin:0;font-size:14px;line-height:22px;color:#64748B;">Keep typography, color scales, and spacing consistent across every screen.</p>
      </div>
      <div style="padding:28px;border-radius:16px;border:1px solid #E2E8F0;background:#FFFFFF;box-shadow:0 4px 16px rgba(15,23,42,0.04);">
        <div style="font-size:13px;font-weight:600;color:#64748B;margin-bottom:8px;">03 · Handoff</div>
        <h3 style="margin:0 0 8px;font-size:18px;font-weight:700;color:#0F172A;">Clean Exports</h3>
        <p style="margin:0;font-size:14px;line-height:22px;color:#64748B;">Move seamlessly between code and editable vector layers without manual redrawing.</p>
      </div>
    </div>
  </main>
</div>`,
    css: '',
  },
  {
    id: 'pricing-card',
    label: 'Pricing Card',
    width: 420,
    height: 540,
    html: `<div style="min-height:540px;background:#F8FAFC;padding:36px;display:flex;align-items:center;justify-content:center;font-family:'Segoe UI',sans-serif;">
  <div style="width:100%;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:20px;padding:32px;box-shadow:0 16px 40px rgba(15,23,42,0.08);">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
      <span style="font-size:14px;font-weight:700;color:#0F172A;">Pro Plan</span>
      <span style="padding:4px 10px;border-radius:999px;background:#EEF2FF;color:#4338CA;font-size:11px;font-weight:700;">POPULAR</span>
    </div>
    <div style="display:flex;align-items:baseline;gap:6px;margin-bottom:10px;">
      <span style="font-size:44px;font-weight:700;color:#0F172A;letter-spacing:-1px;">$29</span>
      <span style="font-size:14px;color:#64748B;">/ month</span>
    </div>
    <p style="margin:0 0 24px;font-size:14px;line-height:20px;color:#64748B;">Everything you need for high-craft product design and rapid prototyping.</p>
    <div style="height:1px;background:#F1F5F9;margin-bottom:20px;"></div>
    <div style="display:flex;flex-direction:column;gap:12px;margin-bottom:28px;">
      <div style="font-size:14px;color:#334155;">✓  Unlimited HTML to XD conversions</div>
      <div style="font-size:14px;color:#334155;">✓  Editable vector shapes & typography</div>
      <div style="font-size:14px;color:#334155;">✓  Custom desktop & mobile viewports</div>
      <div style="font-size:14px;color:#334155;">✓  Priority local rendering engine</div>
    </div>
    <button style="width:100%;height:46px;border:none;border-radius:10px;background:linear-gradient(135deg,#0F172A 0%,#334155 100%);color:#FFFFFF;font-size:14px;font-weight:600;">Upgrade to Pro</button>
  </div>
</div>`,
    css: '',
  },
];
