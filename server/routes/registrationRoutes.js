import express from 'express';
import registrationController from '../controller/registrationController.js';
import multer from 'multer';

const router = express.Router();

// Configure multer for memory storage (files stored in RAM before processing)
const storage = multer.memoryStorage();
const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: (req, file, cb) => {
        // Accept only image files for passport photos
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed!'), false);
        }
    }
});

/**
 * POST /api/register
 * Register a new user with optional passport photo upload
 */
router.post('/register', upload.single('passportPhoto'), registrationController.register);

/**
 * POST /api/login
 * Login existing user
 */
router.post('/login', registrationController.login);

export default router;
