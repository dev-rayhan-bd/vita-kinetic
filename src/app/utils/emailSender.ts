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
 const logoUrl = "https://i.ibb.co.com/Kpm451ky/logo.png"; 

 
const brandedHtml = html.replace(
  '</table>', 
  `<tr>
    <td style="padding: 20px 0 10px 0; text-align: center;">
      <img src="${logoUrl}" alt="VitaKinetic Logo" style="width: 80px; max-width: 80px; height: auto; display: inline-block; outline: none; border: none; text-decoration: none;">
    </td>
  </tr>
  </table>`
);

  const info = await transporter.sendMail({
    from: '"VitaKinetic" <no-reply@vitakinetic.com>',
    to: email,
    subject: `${subject}`,
    html: brandedHtml,
  });

  //  console.log("Message sent: %s", info.messageId);
};

export default emailSender;
