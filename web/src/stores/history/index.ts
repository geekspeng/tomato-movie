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

export function useLastNonPlayerLink() {
  const routes = useHistoryStore((s) => s.routes);
  const location = useLocation();
  const lastNonPlayerLink = useMemo(() => {
    const reversedRoutes = [...routes];
    reversedRoutes.reverse();
    const route = reversedRoutes.find(
      (v) =>
        !v.path.startsWith("/media") && // cannot be a player link
        location.pathname !== v.path && // cannot be current link
        !v.path.startsWith("/s/") && // cannot be a quick search link
        !v.path.startsWith("/onboarding"), // cannot be an onboarding link
    );
    return route?.path ?? "/";
  }, [routes, location]);
  return lastNonPlayerLink;
}

/** 最近一个既不是播放器、也不是详情页的路由（详情页返回用，避免与播放器来回打转） */
export function useLastNonPlayerAndDetailLink() {
  const routes = useHistoryStore((s) => s.routes);
  const location = useLocation();
  return useMemo(() => {
    const reversedRoutes = [...routes].reverse();
    const route = reversedRoutes.find(
      (v) =>
        !v.path.startsWith("/media") &&
        !v.path.startsWith("/detail") &&
        location.pathname !== v.path &&
        !v.path.startsWith("/s/") &&
        !v.path.startsWith("/onboarding"),
    );
    return route?.path ?? "/";
  }, [routes, location]);
}
