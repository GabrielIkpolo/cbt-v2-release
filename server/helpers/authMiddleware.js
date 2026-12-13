import jwt from 'jsonwebtoken';
import prisma from './prisma.js';

/**
 * Parse cookies from the Cookie header (built-in, no cookie-parser needed)
 * @param {string} cookieHeader - The raw Cookie header value
 * @returns {object} Parsed cookies
 */
const parseCookies = (cookieHeader) => {
    const cookies = {};
    if (!cookieHeader) return cookies;
    
    cookieHeader.split(';').forEach(cookieStr => {
        const [name, ...valueParts] = cookieStr.trim().split('=');
        if (name && valueParts.length > 0) {
            cookies[name] = decodeURIComponent(valueParts.join('='));
        }
    });
    return cookies;
};


const requireSignin = async (req, res, next) => {
    try {
        let token = null;

        // 1. Check for token in Authorization header (standard API calls)
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.slice(7);
        }

        // 2. Check for token in cookies (for SSE/EventSource connections — Firefox compatible)
        if (!token || token === 'null' || token === 'undefined') {
            const cookies = parseCookies(req.headers.cookie);
            if (cookies.cbt_token) {
                token = cookies.cbt_token;
            }
        }

        // 3. Fallback: check query parameter (legacy support, not recommended)
        if (!token || token === 'null' || token === 'undefined') {
            const queryToken = req.query.token;
            if (queryToken && queryToken !== 'null' && queryToken !== 'undefined') {
                token = queryToken;
            }
        }

        console.log("REQUEST Headers===>", req.headers);

        // Check if the token exists
        if (!token) {
            return res.status(401).json({ error: "Unauthorized: Token is missing" });
        }

        // Verify the token
        jwt.verify(token, process.env.JWT_SECRETE, async (err, decoded) => {
            if (err) {
                return res.status(401).json({ error: "Unauthorized: Invalid token" });
            }

            // Fetch user data based on the decoded token
            const user = await prisma.user.findUnique({
                where: { id: decoded.userId },
            });

            // Attach the user object to the request for further processing
            req.user = user;
            next();
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
}

 
const isLecturer = async (req, res, next) => {

    try {
        const user = await prisma.user.findUnique({
            where: { email: req.user.email },
        });

        if (user.role == 0) {
            return res.json("Not Authorised to see resource");
        }
        next();

    } catch (error) {
        console.error(error);
        return res.status(500).json({ Error: "Internal Server Error" });
    }
}

const isAdmin = async (req, res, next) => {

    try {
        const user = await prisma.user.findUnique({
            where: { email: req.user.email },
        });

        if (user.role !== 2) {
            return res.json("Unathorized");
        }

        next();
    } catch (error) {
        console.error(error)
        return res.status(500).json({ error: "Internal Server Error" });
    }
}

/**
 * Allows ADMIN and LECTURER roles only (string enum roles).
 * Must be used AFTER requireSignin so req.user is populated.
 * Used to gate question upload/management endpoints for the limited
 * lecturer role (lecturers may manage questions but not other admin areas).
 */
const isLecturerOrAdmin = async (req, res, next) => {
    try {
        const role = req.user?.role;
        if (role !== 'ADMIN' && role !== 'LECTURER') {
            return res.status(403).json({ error: "Forbidden: lecturer or admin access required" });
        }
        next();
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: "Internal Server Error" });
    }
}

export default { requireSignin, isLecturer, isAdmin, isLecturerOrAdmin }