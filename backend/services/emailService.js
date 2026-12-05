const nodemailer = require('nodemailer');
require('dotenv').config();

async function sendStatusNotification({ toEmail, requestId, building, room, newStatus, assignedName, remarks }) {
  const enabled = process.env.ENABLE_EMAIL === 'true';
  const subject = `[CampusCare] Request #${requestId} Status Update: ${newStatus}`;
  const message =
    `Hello,\n\nFacility Request #${requestId} (${building}, ${room}) is now "${newStatus}".` +
    (assignedName && assignedName !== 'Unassigned' ? `\nAssigned Personnel: ${assignedName}` : '') +
    (remarks ? `\nUpdate Remarks: "${remarks}"` : '') +
    `\n\n- College of Science Facility Management`;

  if (!enabled) {
    console.log(`[Email Spoke - Simulated] To: ${toEmail} | Subject: ${subject}`);
    return { sent: true, simulated: true, subject };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    await transporter.sendMail({
      from: `"CampusCare COS" <${process.env.SMTP_USER}>`,
      to: toEmail,
      subject,
      text: message
    });
    return { sent: true, simulated: false, subject };
  } catch (error) {
    console.error('[Email Spoke Error]:', error.message);
    return { sent: false, error: error.message };
  }
}

module.exports = { sendStatusNotification };
