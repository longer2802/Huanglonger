// 統一的知識觀念標籤：不同考卷的相同觀念對應同一個 tag_id。
export const KNOWLEDGE_TAGS = [
  ['math.carry_add', '進位加法', '數學', '加減法', ['進位', '加法進位']],
  ['math.borrow_sub', '退位減法', '數學', '加減法', ['借位', '減法借位']],
  ['math.multiply', '乘法', '數學', '乘除法', ['九九乘法', '乘法運算']],
  ['math.divide', '除法', '數學', '乘除法', ['除法運算', '餘數']],
  ['math.fraction', '分數', '數學', '分數小數', ['約分', '通分', '帶分數']],
  ['math.decimal', '小數', '數學', '分數小數', ['小數點']],
  ['math.time', '時間換算', '數學', '量與實測', ['時刻', '時間']],
  ['math.money', '金錢換算', '數學', '量與實測', ['錢幣', '金錢']],
  ['math.word_problem', '應用題理解', '數學', '應用題', ['文字題', '應用問題']],
  ['math.geometry', '圖形判斷', '數學', '幾何', ['圖形', '面積', '周長', '角度']],
  ['chinese.zhuyin', '注音', '國語', '注音', ['拼音']],
  ['chinese.tone', '聲調', '國語', '注音', ['四聲']],
  ['chinese.similar_char', '形近字', '國語', '字詞', ['相似字']],
  ['chinese.homophone', '同音字', '國語', '字詞', ['同音異字']],
  ['chinese.polyphone', '多音字', '國語', '字詞', ['破音字']],
  ['chinese.radical', '部首', '國語', '字詞', ['偏旁']],
  ['chinese.word', '造詞', '國語', '詞語', ['詞語']],
  ['chinese.sentence', '造句', '國語', '句型', ['句型', '照樣造句']],
  ['chinese.reading', '閱讀理解', '國語', '閱讀', ['閱讀測驗']],
  ['english.spelling', '單字拼寫', '英文', '單字', ['拼字']],
  ['english.vocab', '單字理解', '英文', '單字', ['字義']],
  ['english.grammar', '文法', '英文', '文法', ['句型']],
  ['english.tense', '時態', '英文', '文法', ['過去式', '現在進行式']],
  ['english.reading', '閱讀理解', '英文', '閱讀', ['閱讀測驗']],
  ['science.experiment', '實驗判讀', '自然', '實驗', ['實驗']],
  ['science.concept', '科學概念', '自然', '概念', ['原理']],
  ['science.cause_effect', '因果關係', '自然', '概念', ['因果']],
  ['science.chart', '圖表分析', '自然', '圖表', ['圖表判讀']],
  ['social.history', '歷史事件', '社會', '歷史', ['歷史']],
  ['social.geography', '地理位置', '社會', '地理', ['地理']],
  ['social.chronology', '時間順序', '社會', '歷史', ['年代順序']],
  ['social.map', '地圖判讀', '社會', '地理', ['地圖']],
  ['social.civics', '公民觀念', '社會', '公民', ['公民']],
  ['life.general', '生活觀念', '生活', '生活', []],
  ['other.general', '其他觀念', '其他', '其他', []],
].map(([tag_id, name, subject, unit, synonyms]) => ({ tag_id, name, subject, unit, synonyms }))

export const TAG_IDS = KNOWLEDGE_TAGS.map(t => t.tag_id)
const byId = Object.fromEntries(KNOWLEDGE_TAGS.map(t => [t.tag_id, t]))
export const tagName = id => byId[id]?.name ?? id
export const tagsForSubject = subject => KNOWLEDGE_TAGS.filter(t => t.subject === subject || t.subject === '其他')
