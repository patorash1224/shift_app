/** Trigger deploy: 1 */
import { Button } from "@/components/ui/button";
import { redirect } from "next/navigation";
import { createBoard } from "@/app/actions/scheduler";
import { ArrowRight, Calendar, Users, Clock } from "lucide-react";

export default function Home() {
  const handleCreateBoard = async () => {
    "use server";
    const board = await createBoard();
    redirect(`/board/${board.id}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="max-w-3xl text-center space-y-8">
        <h1 className="text-5xl font-extrabold tracking-tight text-slate-900 sm:text-6xl">
          シフト作成を<span className="text-blue-600">もっと簡単</span>に。
        </h1>
        <p className="text-xl text-slate-600 max-w-2xl mx-auto">
          アカウント登録不要。URLを共有するだけで、スタッフの希望を集めてシフトを自動生成。
          面倒な調整作業から解放されましょう。
        </p>
        
        <form action={handleCreateBoard}>
            <Button size="lg" className="text-lg px-8 py-6 rounded-full shadow-lg hover:shadow-xl transition-all">
                無料でシフトボードを作成 <ArrowRight className="ml-2" />
            </Button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mt-16 pt-16 border-t border-slate-200">
            <div className="flex flex-col items-center space-y-4">
                <div className="p-4 bg-blue-100 rounded-full text-blue-600">
                    <Users className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold">登録不要</h3>
                <p className="text-sm text-slate-500">
                    面倒な会員登録は一切ありません。
                    誰でもすぐに使い始められます。
                </p>
            </div>
            <div className="flex flex-col items-center space-y-4">
                <div className="p-4 bg-green-100 rounded-full text-green-600">
                    <Calendar className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold">自動生成</h3>
                <p className="text-sm text-slate-500">
                    スタッフの希望と必要人数から
                    最適なシフトを自動で組み立てます。
                </p>
            </div>
            <div className="flex flex-col items-center space-y-4">
                <div className="p-4 bg-purple-100 rounded-full text-purple-600">
                    <Clock className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold">URL共有</h3>
                <p className="text-sm text-slate-500">
                    作成したシフト表はURLで共有。
                    スマホからでも確認できます。
                </p>
            </div>
        </div>
      </div>
    </div>
  );
}
