import { PrismaClient } from '@prisma/client';

// ============================================
// Enhanced Prisma Client Configuration
// Optimized for concurrent exam sessions (40+ users)
// ============================================

const prisma = new PrismaClient({
  // Log slow queries in development (queries taking > 500ms)
  log: [
    {
      emit: 'event',
      level: 'query',
    },
    {
      emit: 'event',
      level: 'error',
    },
    {
      emit: 'event',
      level: 'warn',
    },
  ],
});

// Emit log events for monitoring
prisma.$on('query', (e) => {
  if (e.duration > 500) {
    console.warn(`[SLOW QUERY] ${e.query} took ${e.duration}ms`);
  }
});

prisma.$on('error', (e) => {
  console.error('[PRISMA ERROR]', e.message);
});

// ============================================
// Connection Pool Monitoring Helpers
// ============================================

/**
 * Get current connection pool status
 * Useful for debugging and monitoring
 */
async function getConnectionStatus() {
  try {
    const serverStatus = await prisma.$runCommandRaw({
      serverStatus: 1,
    });
    
    return {
      connections: serverStatus.connections || {},
      opcounters: serverStatus.opcounters || {},
      uptime: serverStatus.uptime || 0,
    };
  } catch (error) {
    console.error('Failed to get connection status:', error);
    return null;
  }
}

/**
 * Test database connectivity
 */
async function testConnection() {
  try {
    await prisma.$connect();
    console.log('[PRISMA] Database connected successfully');
    
    // Verify replica set membership
    const replStatus = await prisma.$runCommandRaw({
      replSetGetStatus: 1,
    }).catch(() => null);
    
    if (replStatus) {
      console.log(`[PRISMA] Replica Set: ${replStatus.set || 'unknown'}`);
    } else {
      console.log('[PRISMA] Running in standalone mode (no replica set detected)');
    }
    
    return true;
  } catch (error) {
    console.error('[PRISMA] Connection failed:', error.message);
    return false;
  }
}

/**
 * Gracefully disconnect all connections
 */
async function disconnect() {
  await prisma.$disconnect();
  console.log('[PRISMA] All connections closed');
}

// Export enhanced client with utility methods
export default Object.assign(prisma, {
  getConnectionStatus,
  testConnection,
  disconnect,
});
