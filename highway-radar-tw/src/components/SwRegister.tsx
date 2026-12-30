'use client'
import { useEffect } from 'react'

/** 註冊 Service Worker（可加入主畫面、離線時仍能開啟 App 外殼；路況資料一律重新取得） */
export default function SwRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  return null
}
