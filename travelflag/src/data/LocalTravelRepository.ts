import * as repo from '../lib/repo'
import type { TravelRepository } from './TravelRepository'

/** 第一階段：全部資料存在這台裝置的 IndexedDB（關閉 App、重新整理後仍保留） */
export const LocalTravelRepository: TravelRepository = {
  kind: 'local',
  listFlags: repo.listFlags,
  getFlag: repo.getFlag,
  saveFlag: repo.saveFlag,
  deleteFlag: repo.deleteFlag,
  saveAsset: repo.saveAsset,
  listVisits: repo.listVisits,
  getVisit: repo.getVisit,
  addVisit: repo.addVisit,
  updateVisit: repo.updateVisit,
  deleteVisit: repo.deleteVisit,
  listPhotos: repo.listPhotos,
  listFavorites: repo.listFavorites,
  listHistory: repo.listHistory,
}
