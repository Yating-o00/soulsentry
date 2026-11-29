import Taro from "@tarojs/taro";
import { getToken, clearToken } from "./auth";

const BASE_API = process.env.TARO_APP_API || "https://www.xinzhan-soulsentry.cn/api";

function showError(message) {
  Taro.showToast({ title: message || "请求失败", icon: "none", duration: 2500 });
}

export function request(options = {}) {
  const { silent, ...rest } = options;
  const token = getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(rest.header || {})
  };

  const url = rest.url.startsWith("http") ? rest.url : `${BASE_API}${rest.url}`;

  return Taro.request({
    ...rest,
    url,
    header: headers,
    timeout: rest.timeout || 60000
  })
    .then((res) => {
      const { statusCode, data } = res;

      if (statusCode >= 200 && statusCode < 300) {
        return data;
      }

      if (statusCode === 401) {
        const hadToken = Boolean(token);
        clearToken();
        const pages = Taro.getCurrentPages();
        const currentPath = pages.length > 0 ? pages[pages.length - 1].route : "";
        const isLoginPage = currentPath === "pages/login/index" || currentPath === "pages/index/index";

        // 游客浏览时未登录，不强制跳转登录页
        if (!hadToken) {
          return Promise.reject(new Error("UNAUTHORIZED_GUEST"));
        }

        if (!isLoginPage && !silent) {
          showError("登录已过期，请重新登录");
          setTimeout(() => {
            Taro.redirectTo({ url: "/pages/login/index" });
          }, 1500);
        }
        return Promise.reject(new Error("UNAUTHORIZED"));
      }

      const message = data?.message || data?.error || `请求失败 (${statusCode})`;
      if (!silent) showError(message);
      const error=new Error(message);error.status=statusCode;error.data=data;
      return Promise.reject(error);
    })
    .catch((err) => {
      if (silent) return Promise.reject(err);
      if (err?.errMsg && err.errMsg.includes("request:fail")) {
        showError("网络连接失败，请检查网络");
      } else if (err?.message === "UNAUTHORIZED") {
        // already handled
      } else {
        showError(err?.message || "请求异常");
      }
      return Promise.reject(err);
    });
}

// 相对路径媒体（打卡照片等）→ 绝对 URL，供 <Image>/canvas 使用
export function absoluteUrl(path) {
  const p = String(path || "").trim();
  if (!p) return "";
  if (p.startsWith("http")) return p;
  const origin = BASE_API.replace(/\/api\/?$/, "");
  return p.startsWith("/") ? origin + p : `${origin}/${p}`;
}

export function get(url, params = {}, options = {}) {
  const query = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");

  return request({
    method: "GET",
    url: query ? `${url}?${query}` : url,
    ...options
  });
}

export function post(url, data = {}, options = {}) {
  return request({ method: "POST", url, data, ...options });
}

export function patch(url, data = {}, options = {}) {
  return request({ method: "PATCH", url, data, ...options });
}

export function del(url, options = {}) {
  return request({ method: "DELETE", url, ...options });
}
