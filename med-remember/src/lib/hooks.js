import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

/** 目前登入者的個人資料（本人可直接讀寫，RLS 限本人） */
export function useProfile() {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user?.id,
    queryFn: async () => {
      const r = await base44.entities.UserProfile.filter({ created_by_id: user.id }, { limit: 1 });
      return (Array.isArray(r) ? r : r.items)[0] || null;
    },
  });
  const qc = useQueryClient();
  const save = async (patch) => {
    const cur = q.data;
    const rec = cur ? await base44.entities.UserProfile.update(cur.id, patch) : await base44.entities.UserProfile.create({ display_name: user?.full_name || "我", ...patch });
    qc.setQueryData(["profile", user?.id], { ...(cur || {}), ...rec, ...patch });
    return rec;
  };
  return { profile: q.data, loading: q.isLoading, save, refetch: q.refetch };
}

/** 呼叫伺服器函式並以 react-query 快取 */
export function useFn(fn, key, data, opts = {}) {
  const call = useServerFn(fn);
  return useQuery({ queryKey: [...key, data], queryFn: () => call({ data: data || {} }), ...opts });
}

export function useOnline() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    setOn(navigator.onLine);
    const a = () => setOn(true), b = () => setOn(false);
    window.addEventListener("online", a);
    window.addEventListener("offline", b);
    return () => { window.removeEventListener("online", a); window.removeEventListener("offline", b); };
  }, []);
  return on;
}

export function useNow(ms = 30000) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export const actionId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
