import express from 'express';
import passportUploadController from '../controller/passportUploadController.js';
import authMiddleware from '../helpers/authMiddleware.js';
import multer from 'multer';

const router = express.Router();

// Configure multer for memory storage (same as registration route)
const storage = multer.memoryStorage();
const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed!'), false);
        }
    }
});

// All routes require authentication
router.use(authMiddleware.requireSignin);

/**
 * POST /api/passport/upload
 * Upload passport photo for authenticated user
 */
router.post('/upload', upload.single('passportPhoto'), passportUploadController.uploadPassportPhoto);

/**
 * DELETE /api/passport/delete
 * Delete user's passport photo
 */
router.delete('/delete', passportUploadController.deletePassportPhoto);

export default router;
