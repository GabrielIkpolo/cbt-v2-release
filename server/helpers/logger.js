/**
 * Logger Utility — Centralized, Colored Console Logging
 * 
 * Provides structured logging for all application actions:
 * - Registration, Login, Logout
 * - Exam operations (start, save, submit)
 * - Admin operations
 * - Errors with full context
 */

const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m'
};

const prefixes = {
    INFO:     `${colors.blue}[INFO]${colors.reset}`,
    SUCCESS:  `${colors.green}[✓ OK]${colors.reset}`,
    ERROR:    `${colors.red}[✗ ERR]${colors.reset}`,
    WARN:     `${colors.yellow}[⚠ WARN]${colors.reset}`,
    ACTION:   `${colors.magenta}[ACTION]${colors.reset}`,
    DB:       `${colors.cyan}[DB]${colors.reset}`,
    AUTH:     `${colors.green}[AUTH]${colors.reset}`,
    EXAM:     `${colors.yellow}[EXAM]${colors.reset}`,
    ADMIN:    `${colors.magenta}[ADMIN]${colors.reset}`,
    SSE:      `${colors.blue}[SSE]${colors.reset}`,
    ESSAY:    `${colors.cyan}[ESSAY]${colors.reset}`,
    FILE:     `${colors.gray}[FILE]${colors.reset}`,
    HTTP:     `${colors.dim}[HTTP]${colors.reset}`,
    SECURITY: `${colors.red}[🔒 SEC]${colors.reset}`
};

/**
 * Get a timestamp string
 */
const timestamp = () => {
    const now = new Date();
    return now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3 }) + '.' + String(now.getMilliseconds()).padStart(3, '0');
};

/**
 * Main logger function
 */
const log = (prefixKey, message, data = null) => {
    const prefix = prefixes[prefixKey] || `[${prefixKey}]`;
    const ts = timestamp();
    
    if (data !== null && data !== undefined) {
        let displayData;
        try {
            // Handle circular references and large objects
            displayData = JSON.stringify(data, (key, value) => {
                if (key === 'password' || key === '__v') return '[REDACTED]';
                if (typeof value === 'object' && value !== null) {
                    // Truncate long strings
                    if (typeof value === 'string' && value.length > 200) return value.substring(0, 200) + '...';
                    // Skip large buffers/blobs
                    if (value.buffer || value._bsontype) return '[Binary Data]';
                }
                return value;
            }, 2);
        } catch (e) {
            displayData = '[Cannot serialize data]';
        }
        
        console.log(`${colors.gray}${ts}${colors.reset} ${prefix} ${message}`);
        if (displayData && displayData !== '{}') {
            console.log(`    ${colors.dim}↳${colors.reset} ${displayData}`);
        }
    } else {
        console.log(`${colors.gray}${ts}${colors.reset} ${prefix} ${message}`);
    }
};

/**
 * Error logger — always includes stack trace in development
 */
const error = (prefixKey, message, err = null) => {
    const prefix = prefixes[prefixKey] || `[${prefixKey}]`;
    const ts = timestamp();
    
    console.log(`${colors.red}${ts}${colors.reset} ${prefix} ${colors.red}${message}${colors.reset}`);
    
    if (err) {
        console.log(`    ${colors.dim}↳ Message: ${err.message || err}${colors.reset}`);
        
        // Show stack trace in development only
        if (process.env.NODE_ENV !== 'production' && err.stack) {
            const stackLines = err.stack.split('\n').slice(0, 5);
            console.log(`    ${colors.dim}↳ Stack:${colors.reset}`);
            stackLines.forEach(line => {
                console.log(`      ${colors.gray}${line.trim()}${colors.reset}`);
            });
        }
        
        // Log full error to stderr for monitoring tools
        if (process.stderr) {
            process.stderr.write(`${ts} ERROR: ${message}\n`);
            if (err.stack) process.stderr.write(err.stack + '\n');
        }
    }
};

/**
 * Shortcut methods for common logging patterns
 */
const logger = {
    // General
    info: (msg, data) => log('INFO', msg, data),
    success: (msg, data) => log('SUCCESS', msg, data),
    warn: (msg, data) => log('WARN', msg, data),
    
    // Errors
    error: (msg, err) => error('ERROR', msg, err),
    dbError: (msg, err) => error('DB', msg, err),
    
    // Database operations
    db: (msg, data) => log('INFO', `🗄 ${msg}`, data),
    
    // Authentication
    auth: (msg, data) => log('AUTH', msg, data),
    authSuccess: (msg, data) => log('AUTH', `✓ ${msg}`, data),
    authFail: (msg, data) => error('AUTH', msg, data),
    
    // Actions (user operations)
    action: (msg, data) => log('ACTION', msg, data),
    
    // Exams
    examStart: (msg, data) => log('EXAM', `▶ ${msg}`, data),
    examSave: (msg, data) => log('EXAM', `💾 ${msg}`, data),
    examSubmit: (msg, data) => log('EXAM', `📤 ${msg}`, data),
    examTimeout: (msg, data) => error('EXAM', `⏰ ${msg}`, data),
    
    // Admin
    adminAction: (msg, data) => log('ADMIN', msg, data),
    
    // SSE
    sseConnect: (msg, data) => log('SSE', msg, data),
    sseDisconnect: (msg, data) => log('SSE', `✕ ${msg}`, data),
    sseEvent: (msg, data) => log('SSE', `📡 ${msg}`, data),
    
    // Essays
    essaySubmit: (msg, data) => log('ESSAY', msg, data),
    essayGrade: (msg, data) => log('ESSAY', `🤖 ${msg}`, data),
    essayOverride: (msg, data) => log('ESSAY', `✍️ ${msg}`, data),
    
    // Files
    fileUpload: (msg, data) => log('FILE', msg, data),
    fileError: (msg, err) => error('FILE', msg, err),
    
    // HTTP requests
    httpReq: (method, url, statusCode, duration) => {
        const color = statusCode >= 500 ? colors.red : statusCode >= 400 ? colors.yellow : colors.green;
        console.log(`${colors.gray}${timestamp()}${colors.reset} ${prefixes.HTTP} ${colors.dim}${method}${colors.reset} ${url} → ${color}${statusCode}${colors.reset} (${duration}ms)`);
    },
    
    // Server events
    serverStart: (port) => {
        console.log(`\n${colors.green}${colors.bright}╔═══════════════════════════════════════════════════╗${colors.reset}`);
        console.log(`${colors.green}${colors.bright}║${colors.reset}  ${colors.cyan}CBT-V2 Server Started${colors.reset}                          ${colors.green}${colors.bright}║${colors.reset}`);
        console.log(`${colors.green}${colors.bright}╚═══════════════════════════════════════════════════╝${colors.reset}`);
        console.log(`  ${colors.gray}├──${colors.reset} Port:    ${colors.blue}${port}${colors.reset}`);
        console.log(`  ${colors.gray}├──${colors.reset} Env:     ${process.env.NODE_ENV || 'development'}`);
        console.log(`  ${colors.gray}├──${colors.reset} LLM:     ${process.env.LLM_PROVIDER || 'keyword (fallback)'}`);
        console.log(`  ${colors.gray}└──${colors.reset} Started: ${timestamp()}\n`);
    },
    
    serverShutdown: () => {
        console.log(`\n${colors.yellow}${colors.bright}╔═══════════════════════════════════════════════════╗${colors.reset}`);
        console.log(`${colors.yellow}${colors.bright}║${colors.reset}  ${colors.cyan}CBT-V2 Server Shutting Down${colors.reset}                     ${colors.yellow}${colors.bright}║${colors.reset}`);
        console.log(`${colors.yellow}${colors.bright}╚═══════════════════════════════════════════════════╝${colors.reset}\n`);
    },
    
    // Security
    security: (msg, data) => log('SECURITY', `🛡 ${msg}`, data),
    securityAlert: (msg, data) => error('SECURITY', `🚨 ${msg}`, null)
};

export default logger;
