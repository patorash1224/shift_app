"use strict";
"use client";

import { useState, useEffect, useCallback } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Trash2, Plus, Save, Share2 } from "lucide-react";
import { getStaffList, syncStaffList, getRequirements, saveRequirements } from "@/app/actions/scheduler";

type Availability = {
  dayOfWeek: number; // 0=Sun, 1=Mon...
  start: number; // 0-24
  end: number;   // 0-24
};

type Staff = {
  id: string | number; // ID can be string (temp) or number (db)
  name: string;
  availabilities: Availability[];
  assignedHours: number; // for logic
};

type Requirement = {
  id: string;
  dayOfWeek: number;
  start: number;
  end: number;
  count: number;
};

type Assignment = {
  id: string;
  staffId: string | number;
  staffName: string;
  dayOfWeek: number;
  start: number;
  end: number;
};

const DAYS = ["日", "月", "火", "水", "木", "金", "土"];

export default function ShiftScheduler({ boardId }: { boardId: string }) {
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [activeTab, setActiveTab] = useState("staff");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Load data on mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const [fetchedStaff, fetchedReqs] = await Promise.all([
          getStaffList(boardId),
          getRequirements(boardId)
        ]);

        if (fetchedStaff.length > 0) {
          const mappedStaff: Staff[] = fetchedStaff.map((s: any) => ({
             id: s.id,
             name: s.name,
             assignedHours: 0,
             availabilities: s.availabilities.length > 0 ? s.availabilities.map((a: any) => ({
                dayOfWeek: a.dayOfWeek,
                start: parseInt(a.startTime),
                end: parseInt(a.endTime)
             })) : DAYS.map((_, i) => ({ dayOfWeek: i, start: 0, end: 24 }))
          }));
          setStaffList(mappedStaff);
        } else {
           // Default initial data if empty
           setStaffList([
            {
              id: "temp-1",
              name: "山田 太郎",
              availabilities: DAYS.map((_, i) => ({ dayOfWeek: i, start: 9, end: 18 })),
              assignedHours: 0,
            }
           ]);
        }

        if (fetchedReqs.length > 0) {
            const mappedReqs: Requirement[] = fetchedReqs.map((r: any) => ({
                id: `req-${r.dayOfWeek}-${r.startTime}`, 
                dayOfWeek: r.dayOfWeek,
                start: parseInt(r.startTime),
                end: parseInt(r.endTime),
                count: r.requiredHeadcount
            }));
            
            const newReqs = DAYS.map((_, i) => {
                const found = mappedReqs.find(r => r.dayOfWeek === i);
                return found || {
                    id: `req-${i}`,
                    dayOfWeek: i,
                    start: 9,
                    end: 18,
                    count: 2,
                };
            });
            setRequirements(newReqs);
        } else {
            setRequirements(
                DAYS.map((_, i) => ({
                  id: `req-${i}`,
                  dayOfWeek: i,
                  start: 9,
                  end: 18,
                  count: 2,
                }))
            );
        }

      } catch (e) {
        console.error("Failed to load data", e);
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [boardId]);

  const saveData = useCallback(async () => {
    setIsSaving(true);
    try {
        const payloadReqs = Array(7).fill(null).map((_, i) => {
            const r = requirements.find(req => req.dayOfWeek === i);
            return r ? [r] : [];
        });

        await Promise.all([
            syncStaffList(boardId, staffList),
            saveRequirements(boardId, payloadReqs) 
        ]);
        
        // Only alert if we are explicitly saving (not auto-save before geneartion, but distinct UI action?)
        // For now, let's return true/false or just run.
    } catch (e) {
        console.error("Save failed", e);
        alert("保存に失敗しました。");
        throw e;
    } finally {
        setIsSaving(false);
    }
  }, [boardId, staffList, requirements]);

  const handleManualSave = async () => {
      await saveData();
      alert("保存しました！");
  }


  // --- Staff Actions ---
  const addStaff = () => {
    const newStaff: Staff = {
      id: Math.random().toString(36).substr(2, 9),
      name: `スタッフ ${staffList.length + 1}`,
      availabilities: DAYS.map((_, i) => ({ dayOfWeek: i, start: 0, end: 24 })),
      assignedHours: 0,
    };
    setStaffList([...staffList, newStaff]);
  };

  const removeStaff = (id: string | number) => {
    setStaffList(staffList.filter((s) => s.id !== id));
  };

  const updateStaffName = (id: string | number, name: string) => {
    setStaffList(staffList.map((s) => (s.id === id ? { ...s, name } : s)));
  };

  const updateAvailability = (staffId: string | number, dayIndex: number, newValues: number[]) => {
    setStaffList(
      staffList.map((s) => {
        if (s.id !== staffId) return s;
        const newAvail = [...s.availabilities];
        newAvail[dayIndex] = { ...newAvail[dayIndex], start: newValues[0], end: newValues[1] };
        return { ...s, availabilities: newAvail };
      })
    );
  };

  // --- Requirement Actions ---
  const updateRequirement = (id: string, field: keyof Requirement, value: number) => {
    setRequirements(
      requirements.map((r) => (r.id === id ? { ...r, [field]: value } : r))
    );
  };

  // --- Shift Generation Logic ---
  const generateShift = async () => {
    // Auto-save before generation
    try {
        await saveData();
    } catch(e) {
        return; // Stop if save failed
    }

    // Reset assignments
    const newAssignments: Assignment[] = [];
    
    // Clone staff list to track assigned hours during generation
    const tempStaffList = staffList.map(s => ({...s, assignedHours: 0}));

    const needs: number[][] = Array(7).fill(0).map(() => Array(24).fill(0));
    
    requirements.forEach(req => {
      for (let h = req.start; h < req.end; h++) {
        needs[req.dayOfWeek][h] = Math.max(needs[req.dayOfWeek][h], req.count);
      }
    });

    for (let d = 0; d < 7; d++) {
      const consecutiveHours = new Map<string | number, number>();
      const shiftStatus = new Map<string | number, 0 | 1 | 2 | 3 | 4>();
      const currentStintHours = new Map<string | number, number>();
      
      for (let h = 0; h < 24; h++) {
        const countNeeded = needs[d][h];
        let currentCount = 0;
        
        const candidates = tempStaffList.filter(s => {
          const avail = s.availabilities[d];
          const isAvailable = h >= avail.start && h < avail.end;
          
          const status = shiftStatus.get(s.id) || 0;
          
          // Rule: If Finished (4), cannot work.
          if (status === 4) return false;
          
          if (!isAvailable) return false;

          // Force Break Logic
          const consect = consecutiveHours.get(s.id) || 0;
          if (consect >= 4) return false;
          
          // Min 2-Hour Rule Check
          if (status === 0 || status === 2) {
             if (h === 23) return false;
             const availNext = h + 1 >= avail.start && h + 1 < avail.end;
             if (!availNext) return false;
             if (needs[d][h+1] === 0) return false;
          }

          return true;
        }).sort((a, b) => {
            const stintA = currentStintHours.get(a.id) || 0;
            const stintB = currentStintHours.get(b.id) || 0;
            if (stintA === 1 && stintB !== 1) return -1;
            if (stintB === 1 && stintA !== 1) return 1;
            return a.assignedHours - b.assignedHours;
        });

        const assignedInThisHour = new Set<string | number>();

        if (countNeeded > 0) {
            for (const staff of candidates) {
              if (currentCount >= countNeeded) break;
              
              newAssignments.push({
                  id: Math.random().toString(36),
                  staffId: staff.id,
                  staffName: staff.name,
                  dayOfWeek: d,
                  start: h,
                  end: h + 1,
              });
              
              staff.assignedHours++;
              assignedInThisHour.add(staff.id);
              currentCount++;
            }
        }
        
        tempStaffList.forEach(s => {
            const isAssigned = assignedInThisHour.has(s.id);
            const currentStatus = shiftStatus.get(s.id) || 0;
            let nextStatus = currentStatus;
            
            if (isAssigned) {
                consecutiveHours.set(s.id, (consecutiveHours.get(s.id) || 0) + 1);
                currentStintHours.set(s.id, (currentStintHours.get(s.id) || 0) + 1);
                
                if (currentStatus === 0) nextStatus = 1;
                else if (currentStatus === 1) nextStatus = 1;
                else if (currentStatus === 2) nextStatus = 3;
                else if (currentStatus === 3) nextStatus = 3;
            } else {
                consecutiveHours.set(s.id, 0);
                currentStintHours.set(s.id, 0);
                
                if (currentStatus === 1) nextStatus = 2;
                else if (currentStatus === 2) nextStatus = 2;
                if (currentStatus === 3) nextStatus = 4;
            }
            shiftStatus.set(s.id, nextStatus as any);
        });
      }
    }
    
    setAssignments(newAssignments);
    setStaffList(tempStaffList); 
    setActiveTab("result");
  };

  const renderScheduleGrid = () => {
    const needs: number[][] = Array(7).fill(0).map(() => Array(24).fill(0));
    requirements.forEach(req => {
      for (let h = req.start; h < req.end; h++) {
        needs[req.dayOfWeek][h] = Math.max(needs[req.dayOfWeek][h], req.count);
      }
    });

    return (
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse border border-slate-200 text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className="border p-2 min-w-[100px]">時間 / 曜日</th>
              {DAYS.map(d => <th key={d} className="border p-2 min-w-[120px]">{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 24 }).map((_, hour) => (
              <tr key={hour} className="odd:bg-white even:bg-slate-50">
                <td className="border p-2 text-center text-xs text-muted-foreground">{hour}:00</td>
                {DAYS.map((_, dayIndex) => {
                  const assignedHere = assignments.filter(a => a.dayOfWeek === dayIndex && a.start === hour);
                  const needed = needs[dayIndex][hour];
                  const missing = Math.max(0, needed - assignedHere.length);

                  return (
                    <td key={dayIndex} className="border p-1 align-top h-12">
                      {assignedHere.map(a => (
                        <div key={a.id} className="bg-blue-100 text-blue-800 text-xs px-1 py-0.5 rounded mb-1 truncate">
                          {a.staffName}
                        </div>
                      ))}
                      {missing > 0 && (
                         <div className="bg-red-100 text-red-600 text-xs px-1 py-0.5 rounded mb-1 text-center font-bold">
                           不足 {missing}名
                         </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const copyUrl = () => {
    navigator.clipboard.writeText(window.location.href);
    alert("URLをコピーしました！");
  };

  if (isLoading) {
      return <div className="p-8 text-center">読み込み中...</div>;
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
        <h2 className="text-xl font-bold">シフトボード</h2>
        <Button variant="outline" size="sm" onClick={copyUrl} className="w-full sm:w-auto">
            <Share2 className="mr-2 h-4 w-4" /> このボードを共有
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full space-y-6">
        <TabsList className="grid w-full grid-cols-3 h-auto sm:h-12 bg-slate-100 p-1">
          <TabsTrigger value="staff" className="text-xs sm:text-lg py-2">従業員登録</TabsTrigger>
          <TabsTrigger value="requirements" className="text-xs sm:text-lg py-2">必要人数</TabsTrigger>
          <TabsTrigger value="result" className="text-xs sm:text-lg py-2">生成結果</TabsTrigger>
        </TabsList>

        {/* Staff Tab */}
        <TabsContent value="staff">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                  <CardTitle>スタッフ情報の入力</CardTitle>
                  <CardDescription>名前と勤務可能な時間帯を設定してください。</CardDescription>
              </div>
              <Button onClick={handleManualSave} disabled={isSaving} className="w-full sm:w-auto">
                  <Save className="mr-2 h-4 w-4" /> 
                  {isSaving ? "保存中..." : "設定を保存"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-6">
              {staffList.map((staff) => (
                <div key={staff.id} className="border p-4 rounded-lg bg-slate-50 relative">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute top-2 right-2 text-red-500 hover:text-red-700 hover:bg-red-50"
                    onClick={() => removeStaff(staff.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  
                  <div className="grid gap-2 mb-4">
                    <Label htmlFor={`name-${staff.id}`}>名前</Label>
                    <Input
                      id={`name-${staff.id}`}
                      value={staff.name}
                      onChange={(e) => updateStaffName(staff.id, e.target.value)}
                      placeholder="例: 佐藤 花子"
                      className="max-w-md bg-white"
                    />
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-sm font-medium text-muted-foreground">勤務可能時間 (0:00 - 24:00)</h4>
                    {DAYS.map((day, dayIndex) => (
                      <div key={dayIndex} className="flex flex-col space-y-2 sm:space-y-0 sm:grid sm:grid-cols-12 sm:gap-4 items-center border-b sm:border-0 pb-4 sm:pb-0">
                        <div className="w-full sm:col-span-1 text-sm font-bold text-left sm:text-center">{day}曜日</div>
                        <div className="w-full sm:col-span-8">
                          <Slider
                            defaultValue={[staff.availabilities[dayIndex].start, staff.availabilities[dayIndex].end]}
                            value={[staff.availabilities[dayIndex].start, staff.availabilities[dayIndex].end]}
                            min={0}
                            max={24}
                            step={1}
                            minStepsBetweenThumbs={1}
                            onValueChange={(val) => updateAvailability(staff.id, dayIndex, val)}
                            className="py-2"
                          />
                        </div>
                        <div className="w-full sm:col-span-3 text-xs text-right text-muted-foreground">
                          {staff.availabilities[dayIndex].start}:00 - {staff.availabilities[dayIndex].end}:00
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              
              <Button onClick={addStaff} className="w-full" variant="outline">
                <Plus className="mr-2 h-4 w-4" /> スタッフを追加
              </Button>
            </CardContent>
            <CardFooter>
              <Button onClick={() => setActiveTab("requirements")} className="ml-auto">
                次へ: 必要人数設定
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* Requirements Tab */}
        <TabsContent value="requirements">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                  <CardTitle>必要人数の設定</CardTitle>
                  <CardDescription>各曜日の時間帯ごとに必要なスタッフの人数を指定してください。</CardDescription>
              </div>
              <Button onClick={handleManualSave} disabled={isSaving} className="w-full sm:w-auto">
                  <Save className="mr-2 h-4 w-4" /> 
                  {isSaving ? "保存中..." : "設定を保存"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-6">
              {requirements.map((req, index) => (
                 <div key={req.id} className="border p-4 rounded-lg bg-slate-50">
                    <div className="flex items-center justify-between mb-2">
                       <span className="font-bold text-lg">{DAYS[req.dayOfWeek]}曜日</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                       <div className="space-y-4">
                          <Label className="block">時間帯 ({req.start}:00 - {req.end}:00)</Label>
                          <Slider
                             value={[req.start, req.end]}
                             min={0}
                             max={24}
                             step={1}
                             minStepsBetweenThumbs={1}
                             onValueChange={(val) => {
                                updateRequirement(req.id, "start", val[0]);
                                updateRequirement(req.id, "end", val[1]);
                             }}
                             className="py-2"
                          />
                       </div>
                       <div className="space-y-4">
                          <Label className="block">必要人数: {req.count}人</Label>
                          <Slider
                             value={[req.count]}
                             min={0}
                             max={10}
                             step={1}
                             onValueChange={(val) => updateRequirement(req.id, "count", val[0])}
                             className="py-2"
                          />
                       </div>
                    </div>
                 </div>
              ))}
              <div className="text-sm text-muted-foreground mt-4">
                 ※現在は各曜日1つの設定のみサポートされています。
              </div>
            </CardContent>
             <CardFooter className="flex flex-col sm:flex-row justify-between gap-4">
              <Button variant="outline" onClick={() => setActiveTab("staff")} className="w-full sm:w-auto">
                戻る
              </Button>
              <Button onClick={generateShift} className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white shadow-lg">
                シフトを自動生成する（保存して生成）
              </Button>
            </CardFooter>
          </Card>
        </TabsContent>

        {/* Result Tab */}
        <TabsContent value="result">
           <Card>
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                 <CardTitle>シフト生成結果</CardTitle>
                 <CardDescription>生成された週間シフト表です。</CardDescription>
              </div>
              <Button onClick={() => window.print()} variant="outline" className="w-full sm:w-auto">
                 印刷 / PDF保存
              </Button>
            </CardHeader>
             <CardContent>
               {/* Ad Space Above Result */}
               <div className="w-full h-20 bg-gray-100 mb-4 flex items-center justify-center text-xs text-gray-400 border border-dashed">
                  [広告スペース: シフト結果上]
               </div>

               {assignments.length > 0 ? (
                 renderScheduleGrid()
               ) : (
                 <div className="p-10 text-center text-muted-foreground">
                   シフトがまだ生成されていません。「必要人数設定」タブから生成ボタンを押してください。
                 </div>
               )}

               {/* Ad Space Below Result (Inside Card) */}
               <div className="w-full h-20 bg-gray-100 mt-4 flex items-center justify-center text-xs text-gray-400 border border-dashed">
                  [広告スペース: シフト結果下]
               </div>
            </CardContent>
            <CardFooter>
               <Button onClick={() => setActiveTab("staff")} variant="outline" className="mr-auto">
                 設定に戻る
               </Button>
            </CardFooter>
          </Card>

          <Card className="mt-8">
             <CardHeader>
                <CardTitle>スタッフ別 割当時間合計</CardTitle>
             </CardHeader>
             <CardContent>
                <ul className="space-y-2">
                   {staffList.map(s => (
                      <li key={s.id} className="flex justify-between border-b pb-2">
                         <span>{s.name}</span>
                         <span className="font-bold">{s.assignedHours} 時間</span>
                      </li>
                   ))}
                </ul>
             </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
