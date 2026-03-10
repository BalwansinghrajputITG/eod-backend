const nodemailer = require('nodemailer');

const sendEmail = async (options) => {
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const message = {
      from: `${process.env.FROM_NAME} <${process.env.FROM_EMAIL}>`,
      to: options.email,
      subject: options.subject,
      html: options.html,
    };

    await transporter.sendMail(message);
    console.log(`Email sent to ${options.email}`);
  } catch (error) {
    console.error('Email sending failed:', error.message);
  }
};

const sendEODSubmittedEmail = async (user, report, managerEmails) => {
  const dateStr = new Date(report.date).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 20px; border-radius: 8px 8px 0 0;">
        <h2 style="color: white; margin: 0;">EOD Report Submitted</h2>
      </div>
      <div style="padding: 20px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 8px 8px;">
        <p><strong>${user.name}</strong> submitted their EOD report for <strong>${dateStr}</strong></p>

        <div style="background: #f9fafb; padding: 15px; border-radius: 6px; margin: 15px 0;">
          <h4 style="color: #059669; margin-top: 0;">Tasks Completed</h4>
          <p style="white-space: pre-wrap;">${report.tasksCompleted}</p>
        </div>

        ${report.tasksInProgress ? `
        <div style="background: #fffbeb; padding: 15px; border-radius: 6px; margin: 15px 0;">
          <h4 style="color: #d97706; margin-top: 0;">Tasks In Progress</h4>
          <p style="white-space: pre-wrap;">${report.tasksInProgress}</p>
        </div>` : ''}

        ${report.blockers ? `
        <div style="background: #fef2f2; padding: 15px; border-radius: 6px; margin: 15px 0;">
          <h4 style="color: #dc2626; margin-top: 0;">Blockers</h4>
          <p style="white-space: pre-wrap;">${report.blockers}</p>
        </div>` : ''}

        <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">
          This is an automated notification from EOD Manager.
        </p>
      </div>
    </div>
  `;

  for (const email of managerEmails) {
    await sendEmail({
      email,
      subject: `EOD Report: ${user.name} - ${dateStr}`,
      html,
    });
  }
};

module.exports = { sendEmail, sendEODSubmittedEmail };
