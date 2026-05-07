import jwt, { Secret, SignOptions } from "jsonwebtoken";

export const generateToken = (
  payload: { id: string; email: string; role: string, purpose: string},
  secret: Secret,
  expiresIn: string,
   
) => {
  return jwt.sign(payload, secret, {
    algorithm: "HS256",
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });
};

export const refreshToken = (
  payload: { id: string; email: string; role: string, purpose: string},
  secret: Secret,
  expiresIn: string
) => {
  return jwt.sign(payload, secret, {
    algorithm: "HS256",
    expiresIn: expiresIn as SignOptions['expiresIn'],
  });
}