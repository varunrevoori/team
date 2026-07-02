import nodemailer from 'nodemailer';

let transporter: nodemailer.Transporter | null = null;

async function getTransporter(): Promise<nodemailer.Transporter> {
  if (transporter) return transporter;
  const testAccount = await nodemailer.createTestAccount();
  transporter = nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: { user: testAccount.user, pass: testAccount.pass },
  });
  console.log(`[Email] Using Ethereal test account: ${testAccount.user}`);
  return transporter;
}

export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  try {
    const t = await getTransporter();
    const info = await t.sendMail({
      from: '"TeamFlow" <noreply@teamflow.dev>',
      to,
      subject,
      html,
    });
    console.log(`[Email] Sent to ${to} — Preview: ${nodemailer.getTestMessageUrl(info)}`);
  } catch (err) {
    console.error('[Email] Failed to send email:', err);
  }
}
