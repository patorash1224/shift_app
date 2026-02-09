import ShiftScheduler from "@/components/shift-scheduler";
import { getBoard } from "@/app/actions/scheduler";
import { notFound } from "next/navigation";

export default async function BoardPage({
    params,
  }: {
    params: Promise<{ id: string }>;
  }) {
    const { id } = await params;
    const board = await getBoard(id);

    if (!board) {
        notFound();
    }

    return (
        <div className="container mx-auto py-8">
            <ShiftScheduler boardId={id} />
        </div>
    );
}
