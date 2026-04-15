import { JwtPayload } from 'jsonwebtoken';
import 'multer'; 

declare global {
  namespace Express {
    interface Request {
      user: JwtPayload & { 
        id: string; 
        role: string; 
        email: string;
        isSubscribed?: boolean;
        subscriptionEnd?: Date | null;
        subscriptionPlan?: string | null;
      }
    }
  }
}