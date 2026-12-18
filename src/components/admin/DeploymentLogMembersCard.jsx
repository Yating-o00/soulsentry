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
 * 上线日志协作成员：管理员邀请已注册用户查看发布记录。
 * 协作成员只获得上线日志权限，不会变成管理员，也看不到数据看板。
 */
export default function DeploymentLogMembersCard({ className = "" }) {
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
    queryKey: ["deployment-log-members", debounced],
    queryFn: () =>
      httpRequest(`/api/admin/deployment-members${debounced ? `?q=${encodeURIComponent(debounced)}` : ""}`),
    enabled: isAdmin,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["deployment-log-members"] });

  const addMember = useMutation({
    mutationFn: (userId) =>
      httpRequest("/api/admin/deployment-members", { method: "POST", body: { user_id: userId } }),
    onSuccess: (res) => {
      if (res?.already_admin) {
        toast.info("对方已经是管理员，默认拥有上线日志权限");
      } else if (res?.already_member) {
        toast.info("对方已经是上线日志协作成员");
      } else {
        toast.success(`已将 ${res?.member?.display_name || "该成员"} 加入上线日志协作`);
      }
      setSearch("");
      setDebounced("");
      refresh();
    },
    onError: (error) => toast.error(error?.data?.message || error?.message || "添加协作成员失败"),
  });

  const removeMember = useMutation({
    mutationFn: (userId) => httpRequest(`/api/admin/deployment-members/${userId}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("已撤销该成员的上线日志权限");
      setConfirmingId(null);
      refresh();
    },
    onError: (error) => {
      toast.error(error?.data?.message || error?.message || "撤销权限失败");
      setConfirmingId(null);
    },
  });

  if (!isAdmin) return null;

  const members = membersQuery.data?.members || [];
  const results = membersQuery.data?.results || [];

  return (
    <Card className={`border-[#c9d5ef] bg-white ${className}`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base text-[#384877]">
              <Users className="h-4 w-4" />
              上线日志协作成员
            </CardTitle>
            <CardDescription className="mt-1 text-xs leading-5 text-[#384877]/60">
              邀请已注册用户查看发布记录、耗时和故障；协作成员不会获得数据看板权限。
            </CardDescription>
          </div>
          <span className="shrink-0 rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[11px] text-[#384877]">
            {members.length} 人
          </span>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#384877]/35" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="搜索邮箱 / 手机号 / 姓名，添加协作成员"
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
              <span>只显示已注册且尚未加入的普通用户</span>
            </div>
            {results.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#c9d5ef] px-3 py-3 text-center text-xs text-[#384877]/45">
                没有找到可加入的普通用户；请确认对方已注册账号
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
            当前协作成员
          </div>
          {members.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#c9d5ef] px-3 py-3 text-center text-xs text-[#384877]/45">
              还没有协作成员。搜索账号并加入后，对方刷新页面即可看到「上线日志」。
            </p>
          ) : (
            <div className="space-y-2">
              {members.map((member) => {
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
                          <Check className="h-2.5 w-2.5" /> 协作中
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-[#384877]/50">
                        {member.email || member.phone || "—"}
                      </p>
                    </div>
                    {confirmingId === member.id ? (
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
                          {removeMember.isPending ? "撤销中…" : "确认撤销"}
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
                        撤销
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="rounded-xl bg-[#F7F4EC] px-3 py-2 text-[11px] leading-5 text-[#6b5c45]">
          协作成员刷新页面后，侧边栏只会出现「上线日志」，数据看板仍然仅管理员可见。管理员在「数据看板」页添加的成员拥有完整管理员权限。
        </p>
      </CardContent>
    </Card>
  );
}
