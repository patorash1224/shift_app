import ShiftScheduler from "@/components/shift-scheduler";
import { getBoard } from "@/app/actions/scheduler";
import { notFound } from "next/navigation";

export default async function BoardPage({
    params,
  }: {
    params: Promise<{ id: string }>;
  }) {
    const { id } = await params;
    
    try {
        const board = await getBoard(id);

        if (!board) {
            notFound();
        }

        return (
            <div className="container mx-auto py-8">
                <ShiftScheduler boardId={id} />
            </div>
        );
    } catch (e: any) {
        return (
            <div className="container mx-auto py-8 p-4 bg-red-50 text-red-700 border border-red-200 rounded-lg">
                <h1 className="text-xl font-bold mb-2">Server Error</h1>
                <p className="mb-2">An error occurred while loading the board:</p>
                <code className="block p-2 bg-red-100 rounded text-sm overflow-auto">
                    {e.message || String(e)}
                </code>
                <p className="mt-4 text-sm">
                    Checks: Environment variables (DATABASE_URL), Database connection settings.
                </p>
            </div>
        )
    }
}
