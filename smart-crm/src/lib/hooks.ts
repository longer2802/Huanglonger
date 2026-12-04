import { useEffect, useMemo, useState } from "react";
import { getFile, getSession, list, subscribe } from "./db";
import { getSettings } from "./store";
import { deriveTasks, type Task } from "./tasks";
import type { Collection, CollectionMap, ID, Settings, Tag } from "./types";

/** 讀取非同步資料，任何資料變更時自動重新讀取 */
export function useLive<T>(fn: () => Promise<T>, deps: unknown[] = []): { data: T | undefined; error: string | null; loading: boolean } {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => subscribe("*", () => setTick((t) => t + 1)), []);
  useEffect(() => {
    let alive = true;
    fn().then(
      (r) => {
        if (!alive) return;
        setData(r);
        setError(null);
      },
      (e) => alive && setError(String(e?.message ?? e)),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);
  return { data, error, loading: data === undefined && !error };
}

export function useCollection<C extends Collection>(c: C) {
  return useLive(() => list(c), [c]);
}

export function useSettings(): Settings | undefined {
  return useLive(() => getSettings()).data;
}

export function useTags(): Tag[] {
  return useLive(() => list("tags")).data ?? [];
}

export function useTagMap() {
  const tags = useTags();
  return useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
}

export function useTasks(horizonDays = 31): { tasks: Task[]; loading: boolean } {
  const { data } = useLive(async () => {
    const [customers, opportunities, cases, appointments, customTasks, states, settings] = await Promise.all([
      list("customers"),
      list("salesOpportunities"),
      list("serviceCases"),
      list("appointments"),
      list("tasks"),
      list("taskStates"),
      getSettings(),
    ]);
    return deriveTasks({ customers, opportunities, cases, appointments, customTasks, states, settings }, undefined, horizonDays);
  }, [horizonDays]);
  return { tasks: data ?? [], loading: !data };
}

export function useWorkspace() {
  return useLive(async () => getSession().workspaceId).data;
}

/** 照片：從 IndexedDB 取出 Blob 轉成暫時網址，元件卸載時釋放 */
export function usePhotoUrl(id?: ID | "") {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) {
      setUrl(null);
      return;
    }
    let u: string | null = null;
    let alive = true;
    getFile(id).then((f) => {
      if (!alive || !f) return;
      u = URL.createObjectURL(f.blob);
      setUrl(u);
    });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [id]);
  return url;
}

// ---------------- 路由（hash） ----------------

export interface Route {
  path: string[];
  query: URLSearchParams;
}

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, "");
  const [p, q] = h.split("?");
  return { path: p.split("/").filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q ?? "") };
}

export function useRoute(): Route {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => setR(parse());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return r;
}

export function go(href: string) {
  location.hash = href.replace(/^#/, "");
}

export type { CollectionMap };
