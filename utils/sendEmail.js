const nodemailer = require("nodemailer");

const sendEmail = async (options) => {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || "smtp.hostinger.com",
    port: Number(process.env.SMTP_PORT || 587),
    auth: {
      user: process.env.SMTP_USER || "oms@geoplanetsolution.com",
      pass: process.env.SMTP_PASS || "Oms@5451",
    },
  });

  const message = {
    from: `${process.env.FROM_NAME || "Catalogue Builder Admin"} <${process.env.FROM_EMAIL || "oms@geoplanetsolution.com"}>`,
    to: options.email,
    subject: options.subject,
    text: options.message,
    html: options.html,
    attachments: options.attachments || [],
  };

  const info = await transporter.sendMail(message);
  console.log("Message sent: %s", info.messageId);
};

module.exports = sendEmail;
