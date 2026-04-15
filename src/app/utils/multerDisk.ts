// import multer from 'multer';
// import path from 'path';

// const storage = multer.diskStorage({
//   destination: (req, file, cb) => {
//     cb(null, path.join(__dirname, '../../../src/uploads/')); // adjust your path
//   },
//   filename: (req, file, cb) => {
//     const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
//     cb(null, `${uniqueSuffix}-${file.originalname}`);
//   },
// });

// export const multerUploadCSV = multer({ storage });
import { Request } from 'express';
import multer from 'multer';
import path from 'path';

const storage = multer.diskStorage({

destination: (req, file, cb: (error: Error | null, destination: string) => void) => {
    cb(null, path.join(__dirname, '../../../src/uploads/'));
},
filename: (req, file, cb: (error: Error | null, filename: string) => void) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `${uniqueSuffix}-${file.originalname}`);
},
});

export const multerUploadCSV = multer({ storage });