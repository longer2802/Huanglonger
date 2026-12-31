export const storeBase = (storeId: string) => `egc/stores/${storeId}`
export const P = (storeId: string) => {
  const b = storeBase(storeId)
  return {
    base: b,
    owner: `${b}/meta/owner`,
    members: `${b}/members`,
    member: (uid: string) => `${b}/members/${uid}`,
    settings: `${b}/settings`,
    counter: `${b}/counter`,
    events: (date: string) => `${b}/events/${date}`,
    event: (date: string, key: string) => `${b}/events/${date}/${key}`,
    pickups: (date: string) => `${b}/pickups/${date}`,
    pickup: (date: string, key: string) => `${b}/pickups/${date}/${key}`,
    devices: `${b}/devices`,
    device: (id: string) => `${b}/devices/${id}`,
    primary: `${b}/primary`,
    pairings: `${b}/pairing`,
    pairing: (code: string) => `${b}/pairing/${code}`,
    ads: `${b}/ads`,
    ad: (id: string) => `${b}/ads/${id}`,
    packs: `${b}/voicepacks`,
    pack: (id: string) => `${b}/voicepacks/${id}`,
    publicBoard: `egc/public/${storeId}`,
  }
}
