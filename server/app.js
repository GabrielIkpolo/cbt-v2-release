
import prisma from "./helpers/prisma.js";

// Error handling for uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('There was an uncaught error', err);
  process.exit(1); // Exiting the process is often recommended to avoid undefined behavior
});

// Error handling for unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1); // Exiting the process is often recommended to avoid undefined behavior
});

// When ctrl C is presses to terminate the application 
process.on('SIGINT', async () => {
  await prisma.$disconnect();
  process.exit(0);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('Process terminated');
  await prisma.$disconnect(); // Perform clean-up tasks here if necessary
  process.exit(0);
});

import express from "express";
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from "dotenv";
import cors from "cors";
import morgan from "morgan";
import logger from "./helpers/logger.js";
import testRoute from "./routes/testRoute.js";
import questionRoutes from './routes/questionRoutes.js';
import csvRoutes from './routes/csvRoute.js';
import examRoutes from './routes/examRoutes.js';
// REMOVED: studentRoutes — Student model deprecated, all users managed via User model
import examResultRoutes from './routes/examResultRoutes.js';
// REMOVED: candidateRoutes — Candidate model deprecated, all users managed via User model
import examInProgressRoutes from './routes/examInProgressRoutes.js';
import userRoutes from "./routes/userRoutes.js";
import registrationRoutes from "./routes/registrationRoutes.js";
import loginRoutes from './routes/loginRoutes.js';
import answerdQuestionsRoutes from "./routes/answeredQuestionsRoutes.js"
import oneUserManagementRoutes from "./routes/oneUserManagementRoutes.js";
import adminSettingsRoutes from "./routes/adminSettingsRoutes.js";
import passportRoutes from "./routes/passportRoutes.js";
import essayRoutes from "./routes/essayRoutes.js";
import sseRoutes from "./routes/sseRoutes.js";
import feedbackRoutes from "./routes/feedbackRoutes.js";
import userRoleRoutes from "./routes/userRoleRoutes.js";
import manualQuestionRoutes from "./routes/manualQuestionRoutes.js";
import examStatusRoutes from "./routes/examStatusRoutes.js";
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);


const app = express();
// Activates dotenv for use
dotenv.config();
const port = process.env.PORT || 5000;
const allowedOrigins = process.env.ALLOWED_ORIGINS

// delcared some middleware used 
// Custom HTTP request logger (more detailed than morgan)
app.use((req, res, next) => {
    const start = Date.now();
    
    // Log when response finishes
    res.on('finish', () => {
        const duration = Date.now() - start;
        logger.httpReq(req.method, req.originalUrl, res.statusCode, duration);
    });
    
    next();
});

app.use([express.json(), morgan("dev")]);


// Static files configuration
const imageStoragePath = path.join(__dirname, 'fileStorage', 'images');

// Ensure the directory exists

if (!fs.existsSync(imageStoragePath)) {
  fs.mkdirSync(imageStoragePath, { recursive: true });
}

// CORS configuration — use specific origin for credentials support (Firefox fix)
const corsOptions = {
    origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : ['http://localhost:5173'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
};
app.use(cors(corsOptions));


// Running the routes 
app.use('/api', testRoute);
app.use('/api', questionRoutes);
app.use('/api', csvRoutes);
app.use('/api/exams', examRoutes);
// REMOVED: app.use('/api', studentRoutes) — Student model deprecated

// ============================================
// EXAM RESULT ROUTES - SINGLE MOUNT POINT
// All exam result endpoints under /api/user-exam-result
// ============================================
app.use('/api/user-exam-result', examResultRoutes);

// REMOVED: app.use('/api', candidateRoutes) — Candidate model deprecated
app.use('/api', examInProgressRoutes);
app.use('/api/check-answer', examInProgressRoutes); // special route for checking answer
app.use('/api', userRoutes);
app.use('/api/resetAllExam', userRoutes);  // for the reset takenExam
app.use('/api/get-the-users', userRoutes); // query route here. See userRoutes for surfix 

app.use('/api', registrationRoutes);
app.use('/api', loginRoutes);
app.use('/api/save-user-response', examInProgressRoutes); // special route for saving examInProgress
app.use('/api/delete-all-exam-in-progress', examInProgressRoutes);
app.use('/api', answerdQuestionsRoutes);
app.use('/api', oneUserManagementRoutes);
app.use('/api/admin/settings', adminSettingsRoutes); // School/Faculty/Department management
app.use('/api/passport', passportRoutes); // Passport photo upload
app.use('/api/essays', essayRoutes); // Essay answers and grading
app.use('/api/sse', sseRoutes); // Server-Sent Events for live monitoring
app.use('/api/feedback', feedbackRoutes); // User feedback and suggestions
app.use('/api/admin/user-roles', userRoleRoutes); // User role management (Student/Lecturer/Admin)
app.use('/api/admin/questions', manualQuestionRoutes); // Manual question entry
app.use('/api/admin/exam-status', examStatusRoutes); // Exam active/inactive status management


// Serve static image files
app.use('/api/images', express.static(imageStoragePath));

// Serve static passport photo files
const passportStoragePath = path.join(__dirname, 'fileStorage', 'passports');
if (fs.existsSync(passportStoragePath)) {
    app.use('/api/passports', express.static(passportStoragePath));
}



// Return 404 for non accounted routes
app.all('*', (req, res) => {
  res.status(404).json({
    msg: "Requested resource does not exist"
  });
});

// Global error handler
app.use((err, req, res, next) => {
  res.status(500).json({ message: "Something broke!" });
});


app.listen(port, () => {
  logger.serverStart(port);
});













