import jwt, { Secret, SignOptions } from 'jsonwebtoken';
import config from '../../config';

const generateOtpToken = (email: string) => {
  const otp = Math.floor(100000 + Math.random() * 900000); 
  const secret = config.jwt.otp_secret as Secret; 

  const otpToken = jwt.sign(
    { email, otp },
    secret,
    { expiresIn: config.jwt.otp_expires_in as SignOptions['expiresIn'] }
  );

  return { otp, otpToken };
};

export default generateOtpToken;