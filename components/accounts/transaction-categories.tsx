"use client";

import { useState } from "react";
import useSWR from "swr";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/page-header";
import { useToast } from "@/hooks/use-toast";
import { Tags, Plus } from "lucide-react";

interface Category { id: string; name: string; type: "INCOME" | "EXPENSE"; isSystem: boolean; isActive: boolean }
const fetcher = (url: string) => fetch(url).then((r) => r.json());

export function TransactionCategories() {
  const { toast } = useToast();
  const { data, mutate, isLoading } = useSWR<{ categories: Category[] }>(
    "/api/accounts/categories",
    fetcher,
    { revalidateOnFocus: false }
  );
  const categories = data?.categories ?? [];

  const [name, setName] = useState("");
  const [type, setType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [saving, setSaving] = useState(false);

  const addCategory = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await fetch("/api/accounts/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type }),
      });
      if (res.ok) {
        toast({ title: "Added", description: "Category created" });
        setName("");
        mutate();
      } else {
        const e = await res.json();
        toast({ title: "Error", description: e.error || "Failed", variant: "destructive" });
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Category) => {
    const res = await fetch("/api/accounts/categories", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: c.id, isActive: !c.isActive }),
    });
    if (res.ok) mutate();
    else toast({ title: "Error", description: "Failed to update", variant: "destructive" });
  };

  const income = categories.filter((c) => c.type === "INCOME");
  const expense = categories.filter((c) => c.type === "EXPENSE");

  const List = ({ title, items }: { title: string; items: Category[] }) => (
    <Card className="border-violet-200">
      <CardHeader><CardTitle className="text-violet-900">{title}</CardTitle></CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="text-muted-foreground text-sm py-4">Loading…</div>
        ) : items.length === 0 ? (
          <div className="text-muted-foreground text-sm py-4">No categories</div>
        ) : (
          <div className="divide-y">
            {items.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-2">
                <div className="flex items-center gap-2">
                  <span className={c.isActive ? "" : "text-muted-foreground line-through"}>{c.name}</span>
                  {c.isSystem && <Badge variant="outline" className="text-xs">Default</Badge>}
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  {c.isActive ? "Active" : "Inactive"}
                  <Switch checked={c.isActive} onCheckedChange={() => toggleActive(c)} />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Transaction Categories" subtitle="Manage income and expense categories" icon={Tags} />

      <Card className="border-violet-200">
        <CardHeader><CardTitle className="text-violet-900">Add Category</CardTitle></CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Internet Bill" className="w-56" />
            </div>
            <div className="space-y-1">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as "INCOME" | "EXPENSE")}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="INCOME">Income</SelectItem>
                  <SelectItem value="EXPENSE">Expense</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button onClick={addCategory} disabled={saving} className="bg-violet-600 hover:bg-violet-700">
              <Plus className="mr-2 h-4 w-4" /> Add
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Categories linked to transactions are never deleted — switch them off to hide them from new entries.
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <List title="Income Categories" items={income} />
        <List title="Expense Categories" items={expense} />
      </div>
    </div>
  );
}
