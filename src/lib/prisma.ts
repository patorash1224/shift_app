import { PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'

const prismaClientSingleton = () => {
  let connectionString = (process.env.DATABASE_URL || '').trim()
  
  // Diagnostic logs (length and masked version)
  if (connectionString) {
      const parts = connectionString.split('@')
      const hostPart = parts.length > 1 ? parts[1] : 'no-host-part'
      console.log(`[Prisma Init] URL length: ${connectionString.length}, Host starts with: ${hostPart.substring(0, 10)}...`)
  } else {
      console.error("[Prisma Init] DATABASE_URL IS EMPTY")
  }

  if ((connectionString.startsWith('"') && connectionString.endsWith('"')) ||
      (connectionString.startsWith("'") && connectionString.endsWith("'"))) {
    connectionString = connectionString.substring(1, connectionString.length - 1)
  }

  if (!connectionString) {
    throw new Error("DATABASE_URL is missing or empty.")
  }

  try {
    const isSupabase = connectionString.includes('supabase.co') || connectionString.includes('pooler.supabase.com')
    
    // Explicitly check for valid URL before passing to pg
    try {
        new URL(connectionString)
    } catch (e: any) {
        throw new Error(`The DATABASE_URL is not a valid URL format. Please check for illegal characters or missing parts. (Error: ${e.message})`)
    }

    const pool = new Pool({ 
      connectionString,
      ssl: isSupabase ? { rejectUnauthorized: false } : undefined,
      max: 1 
    })
    
    const adapter = new PrismaPg(pool)
    return new PrismaClient({ adapter })
  } catch (e: any) {
    console.error("Prisma Initialization Error:", e)
    throw e
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof prismaClientSingleton> | undefined
}

const prisma = globalForPrisma.prisma ?? prismaClientSingleton()

export default prisma

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
