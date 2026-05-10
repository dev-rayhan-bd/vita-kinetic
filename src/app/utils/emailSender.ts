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


  const styledHtml = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body { margin: 0; padding: 0; background-color: #f6f9f7; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; }
        .wrapper { width: 100%; table-layout: fixed; background-color: #f6f9f7; padding-bottom: 40px; padding-top: 40px; }
        .main-table { width: 100%; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border-spacing: 0; box-shadow: 0 4px 12px rgba(0,0,0,0.05); overflow: hidden; }
        .header { background-color: #ffffff; padding: 35px 20px; text-align: center; border-bottom: 1px solid #f0f0f0; }
        .logo { width: 55px; height: auto; display: inline-block; }
        .brand-name { color: #8FAF9A; font-size: 22px; font-weight: 700; letter-spacing: 1.5px; margin-top: 10px; text-transform: uppercase; }
        .content-area { padding: 40px 35px; color: #444444; line-height: 1.6; font-size: 16px; }
        .footer { background-color: #f9f9f9; padding: 25px; text-align: center; color: #888888; font-size: 13px; border-top: 1px solid #eeeeee; }
        .footer p { margin: 5px 0; }
  
        table { width: 100% !important; }
        h2 { color: #333333; margin-top: 0; }
        strong { color: #222222; }
      </style>
    </head>
    <body>
      <div class="wrapper">
        <table class="main-table">
          <!-- Header with Logo -->
          <tr>
            <td class="header">
              <img src="${logoUrl}" alt="VitaKinetic" class="logo">
              <div class="brand-name">VitaKinetic</div>
            </td>
          </tr>

          <!-- Injected Content from Services -->
          <tr>
            <td class="content-area">
              ${html}
            </td>
          </tr>

          <!-- Standard Footer -->
          <tr>
            <td class="footer">
              <p><strong>&copy; ${new Date().getFullYear()} VitaKinetic Marketplace</strong></p>
              <p>Everything you need for your fitness journey.</p>
          
            </td>
          </tr>
        </table>
      </div>
    </body>
    </html>
  `;

  await transporter.sendMail({
    from: '"VitaKinetic" <no-reply@vitakinetic.com>',
    to: email,
    subject: subject,
    html: styledHtml, 
  });
};

export default emailSender;