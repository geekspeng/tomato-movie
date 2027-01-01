import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useEffectOnce } from "react-use";
import { create } from "zustand";
import { immer } from "zustand/middleware/immer";

interface HistoryRoute {
  path: string;
}

interface HistoryStore {
  routes: HistoryRoute[];
  registerRoute(route: HistoryRoute): void;
}

export const useHistoryStore = create(
  immer<HistoryStore>((set) => ({
    routes: [],
    registerRoute(route) {
      set((s) => {
        s.routes.push(route);
      });
    },
  })),
);

export function useHistoryListener() {
  const location = useLocation();
  const registerRoute = useHistoryStore((s) => s.registerRoute);
  useEffect(() => {
    registerRoute({ path: location.pathname });
  }, [location.pathname, registerRoute]);

  useEffectOnce(() => {
    registerRoute({ path: location.pathname });
  });
}

/** 浏览历史里最近一个非播放器路由（播放页返回按钮的目标=进来的列表/搜索页） */
export function useLastNonPlayerLink() {
  const routes = useHistoryStore((s) => s.routes);
  const location = useLocation();
  const lastNonPlayerLink = useMemo(() => {
    const reversedRoutes = [...routes].reverse();
    const route = reversedRoutes.find(
      (v) =>
        !v.path.startsWith("/media") && // 不能是播放页
        location.pathname !== v.path && // 不能是当前页
        !v.path.startsWith("/s/") && // 不能是快速搜索中转
        !v.path.startsWith("/onboarding"),
    );
    return route?.path ?? "/";
  }, [routes, location]);
  return lastNonPlayerLink;
}
