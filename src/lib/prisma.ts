import { PrismaClient } from '@prisma/client'
import { Pool } from 'pg'
import { PrismaPg } from '@prisma/adapter-pg'

const prismaClientSingleton = () => {
  let connectionString = process.env.DATABASE_URL?.trim() || ''
  
  // Remove surrounding quotes if they exist (common in some env setups)
  if ((connectionString.startsWith('"') && connectionString.endsWith('"')) ||
      (connectionString.startsWith("'") && connectionString.endsWith("'"))) {
    connectionString = connectionString.substring(1, connectionString.length - 1)
  }

  if (!connectionString) {
    console.error("Error: DATABASE_URL is not defined or empty.")
    throw new Error("DATABASE_URL is missing")
  }

  try {
    const pool = new Pool({ connectionString })
    const adapter = new PrismaPg(pool)
    return new PrismaClient({ adapter })
  } catch (e: any) {
    console.error("Error initializing Prisma client:", e.message)
    throw e
  }
}

declare global {
  var prisma: undefined | ReturnType<typeof prismaClientSingleton>
}

const prisma = globalThis.prisma ?? prismaClientSingleton()

export default prisma

if (process.env.NODE_ENV !== 'production') globalThis.prisma = prisma
