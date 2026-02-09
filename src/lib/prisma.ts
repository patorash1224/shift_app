import { PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'

const prismaClientSingleton = () => {
  let connectionString = (process.env.DATABASE_URL || '').trim()
  
  if ((connectionString.startsWith('"') && connectionString.endsWith('"')) ||
      (connectionString.startsWith("'") && connectionString.endsWith("'"))) {
    connectionString = connectionString.substring(1, connectionString.length - 1)
  }

  if (!connectionString) {
    throw new Error("DATABASE_URL is missing or empty. Please check your environment variables.")
  }

  try {
    // Supabase requires SSL in many serverless environments
    const isSupabase = connectionString.includes('supabase.co') || connectionString.includes('pooler.supabase.com')
    
    const pool = new Pool({ 
      connectionString,
      ssl: isSupabase ? { rejectUnauthorized: false } : undefined,
      max: 1 // Limit connections in serverless environment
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
