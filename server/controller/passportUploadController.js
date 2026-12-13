import prisma from '../helpers/prisma.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Passport photo storage directory
const PASSPORT_STORAGE_PATH = path.join(__dirname, '..', 'fileStorage', 'passports');

// Ensure the directory exists
if (!fs.existsSync(PASSPORT_STORAGE_PATH)) {
    fs.mkdirSync(PASSPORT_STORAGE_PATH, { recursive: true });
}

/**
 * Upload passport photo for a user
 */
const uploadPassportPhoto = async (req, res) => {
    try {
        // Debug: log what multer parsed from FormData
        console.log('[PASSPORT UPLOAD] req.body keys:', Object.keys(req.body || {}));
        console.log('[PASSPORT UPLOAD] userId from body:', req.body?.userId);
        console.log('[PASSPORT UPLOAD] req.file exists:', !!req.file);
        
        const userId = req.body?.userId;
        
        if (!userId) {
            return res.status(400).json({ error: "User ID is required. Received body keys: " + Object.keys(req.body || {}).join(', ') });
        }

        // Check if file was uploaded
        if (!req.file) {
            return res.status(400).json({ error: "No file uploaded" });
        }

        // Validate file type (only images allowed)
        const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
        if (!allowedTypes.includes(req.file.mimetype)) {
            return res.status(400).json({ 
                error: "Invalid file type. Only JPEG, PNG, GIF, and WebP images are allowed." 
            });
        }

        // Validate file size (max 5MB)
        const maxSize = 5 * 1024 * 1024; // 5MB
        if (req.file.size > maxSize) {
            return res.status(400).json({ 
                error: "File too large. Maximum size is 5MB." 
            });
        }

        // Generate unique filename with user ID and timestamp
        const originalName = req.file.originalname;
        const extension = path.extname(originalName);
        const timestamp = Date.now();
        const uniqueFilename = `passport_${userId}_${timestamp}${extension}`;
        
        console.log('[PASSPORT UPLOAD] Saving file:', uniqueFilename);
        
        // Full file path
        const filePath = path.join(PASSPORT_STORAGE_PATH, uniqueFilename);
        
        // Write file to disk (multer already saved it to memory via memoryStorage)
        fs.writeFileSync(filePath, req.file.buffer);
        console.log('[PASSPORT UPLOAD] File written to:', filePath);

        // Update user record with passport photo path
        console.log('[PASSPORT UPLOAD] Updating DB: userId =', userId, ', filename =', uniqueFilename);
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: { passportPhoto: uniqueFilename }
        });
        console.log('[PASSPORT UPLOAD] DB updated successfully. New passportPhoto:', updatedUser.passportPhoto);

        return res.status(200).json({ 
            message: "Passport photo uploaded successfully",
            filename: uniqueFilename,
            url: `/api/passports/${uniqueFilename}`
        });

    } catch (error) {
        console.error('[PASSPORT UPLOAD] ERROR:', error.message);
        console.error('[PASSPORT UPLOAD] Stack:', error.stack);
        return res.status(500).json({ error: "Internal server error: " + error.message });
    }
};

/**
 * Delete user's passport photo
 */
const deletePassportPhoto = async (req, res) => {
    try {
        const userId = req.body.userId;
        
        if (!userId) {
            return res.status(400).json({ error: "User ID is required" });
        }

        // Get current user to find existing photo
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { passportPhoto: true }
        });

        if (!user || !user.passportPhoto) {
            return res.status(404).json({ error: "No passport photo found" });
        }

        // Delete file from disk
        const filePath = path.join(PASSPORT_STORAGE_PATH, user.passportPhoto);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }

        // Update user record to remove photo reference
        await prisma.user.update({
            where: { id: userId },
            data: { passportPhoto: null }
        });

        return res.status(200).json({ message: "Passport photo deleted successfully" });

    } catch (error) {
        console.error('Error deleting passport photo:', error);
        return res.status(500).json({ error: "Internal server error" });
    }
};

export default {
    uploadPassportPhoto,
    deletePassportPhoto
};
