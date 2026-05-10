import nodemailer from 'nodemailer';
import config from '../../config';

const emailSender = async (subject: string, email: string, html: string) => {
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: config.emailSender.email,
      pass: config.emailSender.app_pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
  });

 
  const logoUrl = "https://res.cloudinary.com/da1uxchgo/image/upload/v1778401805/Mask_group_bqgdpl.png"; 

  const logoHtml = `
    <div style="text-align: center; margin-top: 20px; padding-bottom: 20px;">
      <img src="${logoUrl}" alt="VitaKinetic Logo" style="width: 50px; height: auto; display: inline-block; outline: none; border: none; text-decoration: none;">
    </div>
  `;


  const brandedHtml = `
    <div style="background-color: #f9f9f9; padding: 20px 0; font-family: Arial, sans-serif;">
      ${html}
      ${logoHtml}
    </div>
  `;

  const info = await transporter.sendMail({
    from: '"VitaKinetic" <no-reply@vitakinetic.com>',
    to: email,
    subject: `${subject}`,
    html: brandedHtml,
  });

  console.log("Email sent successfully to:", email);
};

export default emailSender;