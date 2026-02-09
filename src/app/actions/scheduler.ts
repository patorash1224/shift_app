'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'

// --- Board Check ---
export async function getBoard(boardId: string) {
  return await prisma.shiftBoard.findUnique({
    where: { id: boardId }
  })
}

// --- Staff ---

export async function getStaffList(boardId: string) {
  const staff = await prisma.staff.findMany({
    where: { boardId },
    include: { availabilities: true },
    orderBy: { createdAt: 'asc' }
  })
  return staff
}

export async function syncStaffList(boardId: string, staffList: any[]) {
    // Basic validation
    const board = await getBoard(boardId)
    if (!board) throw new Error('Board not found')

    const currentStaff = await prisma.staff.findMany({
        where: { boardId },
        select: { id: true }
    })
    
    // IDs coming from client might be numbers (existing) or strings (new/temp)
    // We only care about matching existing numeric IDs
    const incomingIds = staffList.filter((s: any) => typeof s.id === 'number').map((s: any) => s.id)
    const toDelete = currentStaff.filter((s: { id: number }) => !incomingIds.includes(s.id)).map((s: { id: number }) => s.id)
    
    // Transaction
    await prisma.$transaction(async (tx: any) => {
        // Delete missing
        if (toDelete.length > 0) {
            await tx.staff.deleteMany({
                where: { id: { in: toDelete } }
            })
        }

        // Upsert others
        for (const s of staffList) {
            const availabilitiesData = s.availabilities.map((a: any) => ({
                dayOfWeek: a.dayOfWeek,
                startTime: a.start.toString(),
                endTime: a.end.toString()
            }))

            if (typeof s.id === 'number') {
                // Update
                await tx.staff.update({
                    where: { id: s.id },
                    data: {
                        name: s.name,
                        availabilities: {
                            deleteMany: {},
                            create: availabilitiesData
                        }
                    }
                })
            } else {
                // Create
                await tx.staff.create({
                    data: {
                        boardId,
                        name: s.name,
                        availabilities: {
                            create: availabilitiesData
                        }
                    }
                })
            }
        }
    })
    
    revalidatePath(`/board/${boardId}`)
}

// --- Requirements ---

export async function getRequirements(boardId: string) {
    return await prisma.shiftRequirement.findMany({
        where: { boardId }
    })
}

export async function saveRequirements(boardId: string, requirements: any[][]) {
    const board = await getBoard(boardId)
    if (!board) throw new Error('Board not found')

    // requirements is 7 arrays (days) of { start, end, count }
    // Flatten
    const flatReqs = requirements.flatMap((dayReqs, dayIndex) => 
        dayReqs.map((r: any) => ({
            dayOfWeek: dayIndex,
            startTime: r.start.toString(), // assuming r.start is number 0-23
            endTime: r.end.toString(),
            requiredHeadcount: r.count
        }))
    )

    await prisma.$transaction(async (tx: any) => {
        await tx.shiftRequirement.deleteMany({ where: { boardId } })
        
        if (flatReqs.length > 0) {
            await tx.shiftRequirement.createMany({
                data: flatReqs.map(r => ({
                    ...r,
                    boardId
                }))
            })
        }
    })
    
    revalidatePath(`/board/${boardId}`)
}

// --- Board Management ---

export async function createBoard() {
    const board = await prisma.shiftBoard.create({
        data: {}
    })
    return board
}

