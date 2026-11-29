import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Search, ShieldCheck, UserPlus, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { httpRequest } from "@/api/httpClient";
import { useAuth } from "@/lib/AuthContext";

function initialOf(value) {
  return String(value || "成").trim().slice(0, 1).toUpperCase();
}

function MemberAvatar({ name }) {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#384877] text-xs font-semibold text-white">
      {initialOf(name)}
    </span>
  );
}

/**
 * 数据看板管理员管理：只有管理员能进入本页，管理员拥有数据看板与上线日志的完整权限。
 * 如果只想共享上线日志，请使用「上线日志」页的协作成员管理，不会授予管理员或数据看板权限。
 */
export default function AdminMembersCard({ className = "" }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === "admin";
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [confirmingId, setConfirmingId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const membersQuery = useQuery({
    queryKey: ["admin-members", debounced],
    queryFn: () =>
      httpRequest(`/api/admin/members${debounced ? `?q=${encodeURIComponent(debounced)}` : ""}`),
    enabled: isAdmin,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["admin-members"] });

  const addMember = useMutation({
    mutationFn: (userId) =>
      httpRequest("/api/admin/members", { method: "POST", body: { user_id: userId } }),
    onSuccess: (res) => {
      toast.success(`已将 ${res?.member?.display_name || "该成员"} 加入看板`);
      setSearch("");
      setDebounced("");
      refresh();
    },
    onError: (error) => toast.error(error?.data?.message || error?.message || "添加成员失败"),
  });

  const removeMember = useMutation({
    mutationFn: (userId) => httpRequest(`/api/admin/members/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("已移出看板成员");
      setConfirmingId(null);
      refresh();
    },
    onError: (error) => {
      toast.error(error?.data?.message || error?.message || "移除成员失败");
      setConfirmingId(null);
    },
  });

  if (!isAdmin) return null;

  const admins = membersQuery.data?.admins || [];
  const results = membersQuery.data?.results || [];

  return (
    <Card className={`border-[#c9d5ef] bg-white ${className}`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base text-[#384877]">
              <Users className="h-4 w-4" />
              管理员成员
            </CardTitle>
            <CardDescription className="mt-1 text-xs leading-5 text-[#384877]/60">
              管理员拥有数据看板与上线日志的完整权限。只想共享上线日志，请到「上线日志」页添加协作成员。
            </CardDescription>
          </div>
          <span className="shrink-0 rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] text-[#384877]">
            {admins.length} 人
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#384877]/35" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索邮箱 / 手机号 / 姓名，添加管理员"
            className="h-10 rounded-xl border-[#c9d5ef] pl-9 text-[16px] sm:text-sm"
          />
          {membersQuery.isFetching && (
            <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#384877]/40" />
          )}
        </div>

        {debounced && (
          <div>
            <div className="mb-2 flex items-center justify-between text-[11px] text-[#384877]/50">
              <span>搜索结果</span>
              <span>只显示已注册的普通用户</span>
            </div>
            {results.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#c9d5ef] px-3 py-3 text-center text-xs text-[#384877]/45">
                没有找到匹配的普通用户；请确认对方已注册账号
              </p>
            ) : (
              <div className="space-y-2">
                {results.map((member) => {
                  const adding = addMember.isPending && addMember.variables === member.id;
                  return (
                    <div
                      key={member.id}
                      className="flex items-center gap-3 rounded-xl border border-dashed border-[#c9d5ef] px-3 py-2.5"
                    >
                      <MemberAvatar name={member.display_name} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium text-[#384877]">
                          {member.display_name}
                        </div>
                        <div className="truncate text-[11px] text-[#384877]/50">
                          {member.email || member.phone || "—"}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => addMember.mutate(member.id)}
                        disabled={addMember.isPending}
                        className="h-8 shrink-0 rounded-full bg-[#384877] px-3 text-[11px] text-white hover:bg-[#2e3a62]"
                      >
                        {adding ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <UserPlus className="mr-1 h-3.5 w-3.5" />}
                        加入
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div>
          <div className="mb-2 flex items-center gap-1.5 text-[11px] text-[#384877]/50">
            <ShieldCheck className="h-3.5 w-3.5" />
            当前管理员
          </div>
          <div className="space-y-2">
            {admins.map((member) => {
              const isSelf = member.id === user?.id;
              return (
                <div key={member.id} className="flex items-center gap-3 rounded-xl bg-[#F7F8FC] px-3 py-2.5">
                  <MemberAvatar name={member.display_name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-[13px] font-medium text-[#384877]">
                        {member.display_name}
                      </span>
                      {isSelf && (
                        <span className="rounded-full bg-white px-1.5 py-0.5 text-[9px] text-[#384877]/60">我</span>
                      )}
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[9px] text-emerald-700">
                        <Check className="h-2.5 w-2.5" /> 管理员
                      </span>
                    </div>
                    <p className="truncate text-[11px] text-[#384877]/50">
                      {member.email || member.phone || "—"}
                    </p>
                  </div>
                  {isSelf ? (
                    <span className="shrink-0 text-[10px] text-[#384877]/40">当前账号</span>
                  ) : confirmingId === member.id ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmingId(null)}
                        className="h-8 rounded-full px-2 text-[11px]"
                      >
                        取消
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => removeMember.mutate(member.id)}
                        disabled={removeMember.isPending}
                        className="h-8 rounded-full bg-rose-600 px-3 text-[11px] text-white hover:bg-rose-700"
                      >
                        {removeMember.isPending ? "移除中…" : "确认移出"}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmingId(member.id)}
                      className="h-8 shrink-0 rounded-full px-2.5 text-[11px] text-[#384877]/60 hover:text-rose-600"
                    >
                      <X className="mr-1 h-3.5 w-3.5" />
                      移除
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <p className="rounded-xl bg-[#F7F4EC] px-3 py-2 text-[11px] leading-5 text-[#6b5c45]">
          加入后会立刻获得完整管理员权限；对方刷新页面后，侧边栏会出现「数据看板」和「上线日志」。请只添加信任的成员。
        </p>
      </CardContent>
    </Card>
  );
}
