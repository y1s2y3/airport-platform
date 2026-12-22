/**
 * Web 端登录会话（原型 Mock）
 *
 * 仅用于「打开平台先到登录页」的入口判断：
 * 未登录访问平台根路径 `/` 会进登录页，已登录进工作台。
 * 后台页面本身不做未登录拦截（演示口径，后台可直接访问）。
 */
import { ref } from 'vue'

const STORAGE_SESSION = 'web-login-session'

export const webLoggedIn = ref(false)
export const webLoginAccount = ref('')

function readSession() {
  try {
    // localStorage 为持久会话；sessionStorage 仅用于兼容旧标签页
    return localStorage.getItem(STORAGE_SESSION) || sessionStorage.getItem(STORAGE_SESSION)
  } catch {
    return null
  }
}

export function hydrateWebSession() {
  try {
    const raw = readSession()
    if (!raw) return
    const data = JSON.parse(raw)
    if (data?.account) {
      webLoggedIn.value = true
      webLoginAccount.value = String(data.account)
      // 把旧标签页里的会话迁移到 localStorage，避免下次新标签页又要登录
      localStorage.setItem(STORAGE_SESSION, raw)
    }
  } catch {
    /* ignore */
  }
}

export function loginWeb(account) {
  const acc = String(account == null ? '' : account).trim()
  webLoggedIn.value = true
  webLoginAccount.value = acc
  try {
    const payload = JSON.stringify({ account: acc, at: Date.now() })
    sessionStorage.setItem(STORAGE_SESSION, payload)
    // 持久化到 localStorage：刷新、新标签页、重启预览服务后都不用重新登录
    localStorage.setItem(STORAGE_SESSION, payload)
  } catch {
    /* ignore */
  }
  return { ok: true }
}

export function logoutWeb() {
  webLoggedIn.value = false
  webLoginAccount.value = ''
  try {
    sessionStorage.removeItem(STORAGE_SESSION)
    localStorage.removeItem(STORAGE_SESSION)
  } catch {
    /* ignore */
  }
}
