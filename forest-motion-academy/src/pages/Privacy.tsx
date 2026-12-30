import { Page } from '../components/ui'

export default function Privacy() {
  return (
    <Page title="隱私說明">
      <div className="card space-y-3 p-5 font-bold leading-relaxed">
        <h2 className="text-xl font-black">鏡頭影像</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>鏡頭影像只在這台裝置上，由瀏覽器內的人體姿勢辨識模型（Google MediaPipe Pose Landmarker，開源 Apache-2.0）即時分析。</li>
          <li>影像<b>不會上傳</b>到任何伺服器，<b>不會錄影、不會拍照、不會存檔</b>。只保留當下這一幀的身體關鍵點座標來判斷動作，用完即丟。</li>
          <li>預設使用「虛擬角色」畫面，不顯示真實影像；家長可以在設定改成骨架或鏡像畫面。</li>
          <li>離開遊戲、回到首頁或關閉網頁時，鏡頭會立即關閉。</li>
          <li>辨識模型和程式第一次會從本網站下載，之後存在瀏覽器快取中可離線使用。</li>
        </ul>
        <h2 className="text-xl font-black">學習紀錄</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>玩家暱稱、年級、作答紀錄、錯題本、學習森林與自訂題庫，全部只存在這台裝置的瀏覽器（IndexedDB）。</li>
          <li>沒有帳號、沒有雲端同步、沒有廣告、沒有追蹤或分析工具。</li>
          <li>請使用暱稱，不需要真實姓名、學校或照片。</li>
          <li>家長可在「家長設定 → 資料管理」匯出、匯入或清除資料。清除瀏覽器網站資料也會刪除這些紀錄。</li>
        </ul>
        <h2 className="text-xl font-black">語音</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>念題使用裝置內建的語音合成。部分瀏覽器的語音可能由作業系統的線上語音服務產生，依你的裝置設定而定。</li>
          <li>本 App 不使用麥克風。</li>
        </ul>
        <h2 className="text-xl font-black">安全提醒</h2>
        <ul className="list-disc space-y-1 pl-6">
          <li>遊戲前清出周圍空間，移開桌椅和易碎物品，注意不要撞到人。</li>
          <li>本 App 是學習遊戲，不提供醫療、復健或體能評估。</li>
        </ul>
      </div>
    </Page>
  )
}
