import prisma from "../helpers/prisma.js";
import logger from "../helpers/logger.js";
import jwt from "jsonwebtoken";
import authHelpers from "../helpers/authHelpers.js";
import { validate } from "email-validator";
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PASSPORT_STORAGE_PATH = path.join(__dirname, '..', 'fileStorage', 'passports');

// Ensure passport storage directory exists
if (!fs.existsSync(PASSPORT_STORAGE_PATH)) {
    fs.mkdirSync(PASSPORT_STORAGE_PATH, { recursive: true });
}


// Registers a User
const register = async (req, res) => {
    const startTime = Date.now();
    
    logger.action('Registration request received', {
        name: req.body.name,
        email: req.body.email,
        hasPassword: !!req.body.password,
        passwordLength: req.body.password?.length || 0,
        hasRegistrationNumber: !!req.body.registrationNumber,
        schoolId: req.body.schoolId,
        facultyId: req.body.facultyId,
        departmentId: req.body.departmentId,
        level: req.body.level,
        role: req.body.role,
        hasPassportFile: !!req.file
    });

    const { 
        name, email, password, registrationNumber, 
        schoolId, facultyId, departmentId,
        department,
        level,
        role, takenExam 
    } = req.body;

    let passportFilename = null;
    
    // Handle optional passport photo upload (if file was uploaded)
    if (req.file) {
        try {
            // Validate file type
            const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
            if (!allowedTypes.includes(req.file.mimetype)) {
                return res.status(400).json({ Error: "Invalid file type. Only images are allowed." });
            }

            // Validate file size (max 5MB)
            const maxSize = 5 * 1024 * 1024;
            if (req.file.size > maxSize) {
                return res.status(400).json({ Error: "File too large. Maximum size is 5MB." });
            }

            // Generate unique filename
            const originalName = req.file.originalname;
            const extension = path.extname(originalName);
            const timestamp = Date.now();
            passportFilename = `passport_${timestamp}${extension}`;
            
            // Write file to disk
            fs.writeFileSync(path.join(PASSPORT_STORAGE_PATH, passportFilename), req.file.buffer);
            logger.fileUpload(`Passport photo saved: ${passportFilename}`, { size: req.file.size });
            
        } catch (fileError) {
            logger.fileError('Failed to save passport photo', fileError);
            // Continue with registration even if photo fails
        }
    }

    try {
        // Perform input validations
        logger.info('Validating registration inputs...');
        
        if (!name) {
            logger.warn('Registration failed: Name is required', { email });
            return res.json({ Error: "Name is required" });
        }

        if (!email || !validate(email)) {
            logger.warn('Registration failed: Invalid email', { email, provided: req.body.email });
            return res.json({ Error: "Real email required" });
        }

        if (!password || password.length < 6) {
            logger.warn('Registration failed: Password too short', { 
                hasPassword: !!password, 
                length: password?.length || 0,
                minRequired: 6 
            });
            return res.json({ error: "Passsword must be at least 6 characters long" });
        }

        logger.info('Input validation passed');

        // Check if email is already taken 
        logger.db('Checking for existing email...', { email });
        const existingEmail = await prisma.user.findUnique({
            where: { email: email },
        });

        if (existingEmail) {
            logger.warn('Registration failed: Email already registered', { email });
            return res.json({ Error: "Email aready exists" });
        }

        // Checks if registration number already exists 
        if (registrationNumber) {
            logger.db('Checking for existing registration number...', { registrationNumber });
            const existingRegNumber = await prisma.user.findUnique({
                where: { registrationNumber: registrationNumber },
            });

            if (existingRegNumber) {
                logger.warn('Registration failed: Registration number already exists', { registrationNumber });
                return res.json({ Error: "Registration number already exists" });
            }
        }

        // Hash the password before saving it 
        logger.db('Hashing password...');
        const hashedPassword = await authHelpers.hashPassword(password);

        // create the user with hierarchical department structure
        logger.db('Creating user in database...', { name, email, role: role || 'STUDENT' });
        const newUser = await prisma.user.create({
            data: {
                name,
                email,
                password: hashedPassword,
                registrationNumber,
                // NEW: Hierarchical fields (primary)
                schoolId: schoolId || null,
                facultyId: facultyId || null,
                departmentId: departmentId || null,
                // Legacy field kept for backward compatibility
                departmentLegacy: department || null,
                level: level || null,
                role: role || 'STUDENT',
                takenExam: takenExam || 0,
                // Passport photo (if uploaded during registration)
                passportPhoto: passportFilename || null,
            },
        });

        logger.success('User registered successfully', { 
            id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role 
        });

        // Generate JWT token 
        logger.auth('Generating authentication token...');
        const token = jwt.sign({ userId: newUser.id }, process.env.JWT_SECRETE, { expiresIn: '1d' }); //userId is from jwt token

        // Set httpOnly cookie for SSE/EventSource compatibility (Firefox fix)
        res.cookie('cbt_token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 24 * 60 * 60 * 1000 // 24 hours
        });

        // Return the token and user information (without password)
        const { password: _, ...userWithoutPassword } = newUser;
        
        logger.success(`Registration completed`, { 
            userId: newUser.id, email: newUser.email 
        });

        return res.status(200).json({ token, user: userWithoutPassword });

    } catch (error) {
        logger.error('Registration failed', error);
        return res.status(500).json({ Error: "Internal Server Error" });

    }
}

//Login
const login = async (req, res) => {
    const startTime = Date.now();
    const { email, password } = req.body;
    
    logger.action('Login attempt', { 
        email,
        hasPassword: !!password,
        passwordLength: password?.length || 0 
    });

    try {
        // Validate the inputs 
        if (!email || !validate(email)) {
            logger.warn('Login failed: Invalid or missing email', { providedEmail: req.body.email });
            return res.json({ error: "email is required" });
        }

        if (!password || password.length < 6) {
            logger.warn('Login failed: Password too short', { 
                hasPassword: !!password, length: password?.length || 0, minRequired: 6 
            });
            return res.json({ error: "password is required and must be at least 6 character's long" });
        }

        //Find user by email
        logger.db('Looking up user by email...', { email });
        const user = await prisma.user.findUnique({
            where: { email: email },
        });

        // If user not found or password incorrect, return error 
        if (!user) {
            logger.warn('Login failed: User not found', { email });
            return res.json({ error: "Invalid email or password" });
        }

        logger.db('Verifying password hash...');
        const isPasswordValid = await authHelpers.comparePassword(password, user.password);

        if (!isPasswordValid) {
            logger.warn('Login failed: Invalid password', { email });
            return res.json({ error: "Invalid email or password" });
        }

        // Generate JWT token 
        logger.auth('Login successful — generating token...', { userId: user.id, email: user.email, role: user.role });
        const token = jwt.sign({userId: user.id}, process.env.JWT_SECRETE, {expiresIn: '1d'});

        // Set httpOnly cookie for SSE/EventSource compatibility (Firefox fix)
        res.cookie('cbt_token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 24 * 60 * 60 * 1000 // 24 hours
        });

        // Return the token and user information 
        delete user.password;
        
        const duration = Date.now() - startTime;
        logger.success(`Login completed in ${duration}ms`, { userId: user.id, email });

        return res.status(200).json({token, user});

    } catch (error) {
        const duration = Date.now() - startTime;
        logger.error(`Login failed after ${duration}ms`, error);
        return res.status(500).json({ Error: "Internal Server Error" });
    }
}

export default { register, login }