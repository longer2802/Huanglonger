import type { Glyph } from '../components/PoseGlyph'
import type { GameModeId } from '../types/question'

export const MODE_INFO: Record<GameModeId, { name: string; desc: string; glyphs: Glyph[]; minPlayers: number }> = {
  buzzer: { name: '舉手搶答王', desc: '聽完題目，倒數後最快舉手的人取得答題權，再比動作選答案。', glyphs: ['right', 'left', 'both', 'out'], minPlayers: 1 },
  choice: { name: '體感四選一', desc: '每個人用四種動作同時作答：左手、右手、雙手舉高、雙手張開。', glyphs: ['left', 'right', 'both', 'out'], minPlayers: 1 },
  lean: { name: '左右選邊站', desc: '身體向左或向右傾斜，選擇畫面左邊或右邊的答案。', glyphs: ['leanL', 'leanR'], minPlayers: 1 },
  airtap: { name: '空中拍答案', desc: '答案會漂浮在你身邊，伸手碰一下正確答案！', glyphs: ['tap'], minPlayers: 1 },
  truefalse: { name: '體感是非王', desc: '對就雙手舉高，錯就雙手張開（運動模式：錯就蹲下）。', glyphs: ['both', 'out'], minPlayers: 1 },
  coop: { name: '親子合作打怪', desc: '大家輪流答題，各自選自己的年級，一起打倒森林魔王！', glyphs: ['left', 'right', 'both', 'out'], minPlayers: 1 },
}
