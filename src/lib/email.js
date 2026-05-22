import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || '',
  port: parseInt(process.env.SMTP_PORT || '587', 10),
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
});

const FROM_EMAIL = process.env.SMTP_FROM || 'PostHive <noreply@posthive.com>';

/**
 * Common HTML wrapper layout to maintain premium, consistent email branding
 */
const emailLayout = (title, content) => `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background-color: #f4f4f7;
      color: #333333;
      margin: 0;
      padding: 0;
      -webkit-text-size-adjust: none;
    }
    .wrapper {
      width: 100%;
      background-color: #f4f4f7;
      padding: 40px 0;
    }
    .container {
      max-width: 540px;
      margin: 0 auto;
      background-color: #ffffff;
      border: 1px solid #e8e8f1;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.03);
    }
    .gradient-bar {
      height: 6px;
      background: linear-gradient(90deg, #4f46e5 0%, #6366f1 50%, #818cf8 100%);
    }
    .content {
      padding: 40px;
    }
    .logo {
      display: block;
      margin: 0 auto 30px auto;
      text-align: center;
    }
    .logo-text {
      font-size: 24px;
      font-weight: 800;
      color: #1f2937;
      margin-top: 8px;
      letter-spacing: -0.025em;
    }
    h1 {
      font-size: 22px;
      font-weight: 700;
      color: #1f2937;
      margin-top: 0;
      margin-bottom: 16px;
      text-align: center;
      letter-spacing: -0.02em;
    }
    p {
      font-size: 15px;
      line-height: 1.6;
      color: #4b5563;
      margin-top: 0;
      margin-bottom: 24px;
    }
    .button-container {
      text-align: center;
      margin: 32px 0;
    }
    .button {
      display: inline-block;
      background-color: #4f46e5;
      color: #ffffff !important;
      text-decoration: none;
      padding: 12px 28px;
      font-size: 15px;
      font-weight: 600;
      border-radius: 10px;
      box-shadow: 0 4px 6px -1px rgba(79, 70, 229, 0.2), 0 2px 4px -1px rgba(79, 70, 229, 0.1);
    }
    .code-box {
      background-color: #f3f4f6;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      padding: 16px;
      font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, Courier, monospace;
      font-size: 28px;
      font-weight: 700;
      color: #4f46e5;
      text-align: center;
      letter-spacing: 6px;
      margin: 24px auto;
      max-width: 240px;
    }
    .steps {
      margin: 32px 0;
      padding: 0;
      list-style-type: none;
    }
    .step-item {
      display: table;
      margin-bottom: 16px;
    }
    .step-number {
      display: table-cell;
      width: 24px;
      height: 24px;
      background-color: #e0e7ff;
      color: #4f46e5;
      font-weight: bold;
      font-size: 12px;
      border-radius: 50%;
      text-align: center;
      vertical-align: middle;
    }
    .step-content {
      display: table-cell;
      padding-left: 12px;
      vertical-align: top;
    }
    .step-title {
      font-weight: 600;
      color: #1f2937;
      margin-bottom: 2px;
    }
    .step-desc {
      font-size: 13px;
      color: #6b7280;
    }
    .footer {
      background-color: #f9fafb;
      border-top: 1px solid #f3f4f6;
      padding: 24px 40px;
      text-align: center;
    }
    .footer-text {
      font-size: 12px;
      color: #9ca3af;
      margin: 0;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="gradient-bar"></div>
      <div class="content">
        <div class="logo">
          <div style="width: 44px; height: 44px; background-color: #4f46e5; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; margin: 0 auto;">
            <span style="color: white; font-weight: 900; font-size: 22px;">H</span>
          </div>
          <div class="logo-text">PostHive</div>
        </div>
        ${content}
      </div>
      <div class="footer">
        <p class="footer-text">© 2026 PostHive. All rights reserved.</p>
        <p class="footer-text" style="margin-top: 4px;">You received this email because you signed up for a PostHive account.</p>
      </div>
    </div>
  </div>
</body>
</html>
`;

/**
 * General helper to send an email with fallback logging for local dev without SMTP configured
 */
async function sendMail({ to, subject, html }) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    console.log('\n--- DEVELOPER MOCK EMAIL ---');
    console.log(`To: ${to}`);
    console.log(`Subject: ${subject}`);
    console.log('----------------------------\n');
    return;
  }

  try {
    await transporter.sendMail({
      from: FROM_EMAIL,
      to,
      subject,
      html,
    });
  } catch (err) {
    console.error(`Error sending email to ${to}:`, err);
    throw new Error('Email sending failed. Please check SMTP configuration.');
  }
}

/**
 * Send account verification email containing confirmation link + 6-digit code
 */
export async function sendVerificationEmail(email, name, token, code) {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const verifyUrl = `${appUrl}/api/auth/verify?token=${token}`;

  const html = emailLayout(
    'Verify your email address',
    `<h1>Confirm Your Email</h1>
     <p>Hi ${name || 'there'},</p>
     <p>Welcome to PostHive! We are excited to help you publish and manage your social media content efficiently. Please confirm your email address using the verification code below:</p>
     <div class="code-box">${code}</div>
     <p>Or click the button below to verify your account directly:</p>
     <div class="button-container">
       <a href="${verifyUrl}" class="button" target="_blank">Verify Email Address</a>
     </div>
     <p style="font-size: 13px; color: #9ca3af;">If the button doesn't work, copy and paste this link in your browser: <br>${verifyUrl}</p>
     <p>This verification request will expire in 24 hours. If you did not register for a PostHive account, you can safely ignore this email.</p>`
  );

  await sendMail({
    to: email,
    subject: 'Confirm your PostHive account',
    html,
  });
}

/**
 * Send welcome email after account is verified
 */
export async function sendWelcomeEmail(email, name) {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  const dashboardUrl = `${appUrl}/dashboard`;

  const html = emailLayout(
    'Welcome to PostHive!',
    `<h1>Welcome to PostHive, ${name || 'Creator'}!</h1>
     <p>Your account is officially verified! PostHive gives you the power to manage your platforms, store your assets, and share your posts with the world—all from a single, unified interface.</p>
     <p>Here are 3 quick steps to get you publishing:</p>
     <div class="steps">
       <div class="step-item">
         <div class="step-number">1</div>
         <div class="step-content">
           <div class="step-title">Connect your Social Accounts</div>
           <div class="step-desc">Go to the Platforms tab to link Facebook, YouTube, X, TikTok, Bluesky, or Mastodon.</div>
         </div>
       </div>
       <div class="step-item">
         <div class="step-number">2</div>
         <div class="step-content">
           <div class="step-title">Upload your Creative Assets</div>
           <div class="step-desc">Drop images and video files into your media library (powered by Cloudflare R2).</div>
         </div>
       </div>
       <div class="step-item">
         <div class="step-number">3</div>
         <div class="step-content">
           <div class="step-title">Compose & Post Everywhere</div>
           <div class="step-desc">Write your caption, attach media, select platforms, and publish instantly.</div>
         </div>
       </div>
     </div>
     <div class="button-container">
       <a href="${dashboardUrl}" class="button" target="_blank">Go to Dashboard</a>
     </div>
     <p>We are thrilled to be part of your social media workflow. If you have any questions or feedback, feel free to contact us.</p>`
  );

  await sendMail({
    to: email,
    subject: 'Welcome to PostHive! 🎉',
    html,
  });
}

/**
 * Send password reset email containing link
 */
export async function sendPasswordResetEmail(email, token) {
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '');
  // The reset page route: /reset-password?token=token
  const resetUrl = `${appUrl}/reset-password?token=${token}`;

  const html = emailLayout(
    'Reset your password',
    `<h1>Reset Your Password</h1>
     <p>Hello,</p>
     <p>We received a request to reset the password associated with your PostHive account. Click the button below to choose a new password:</p>
     <div class="button-container">
       <a href="${resetUrl}" class="button" target="_blank">Reset Password</a>
     </div>
     <p style="font-size: 13px; color: #9ca3af;">If the button doesn't work, copy and paste this link in your browser: <br>${resetUrl}</p>
     <p>For security, this link is only valid for 1 hour. If you did not request a password reset, you can safely ignore this email; your password will remain unchanged.</p>`
  );

  await sendMail({
    to: email,
    subject: 'Reset your PostHive password',
    html,
  });
}
