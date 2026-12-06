// 產生 src/voice/homophone-data.ts（開發時用，執行期不需要）。用法：npm i --no-save pinyin-pro@3 && node scripts/gen-homophones.cjs
const { pinyin } = require("pinyin-pro");
const SUR = "陳林黃張李王吳劉蔡楊許鄭謝洪郭邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾鐘游彭詹胡施沈余盧梁趙顏柯翁魏孫戴范方宋鄧杜傅侯曹薛丁卓阮馬董溫温唐藍石蔣古紀姚連馮歐程湯黎田康姜白汪鄒尤巫涂凃龔嚴韓袁金童陸夏柳邵錢伍倪于譚駱熊任甘秦顧毛章史官萬俞雷粘饒闕凌崔尹孔辛武辜陶段龍韋易殷左包岳關賀孟莫向覃鄞甄利車邢褚滕裴樊單晏常喬成岑樂舒衛謝";
const NAME = "怡婷雅君佳淑惠美玲芳慧敏華珍秀麗娟萍芬英貞蓉琪琳瑜萱涵欣宜庭筱晴韻穎婕潔妤柔馨心思語彤恩安瑄薇伶倩如雯靜文明志偉俊傑家豪建宏冠宇承翰宗霖哲維信廷彥毅凱翔昱銘鴻嘉祥仁政智勇正賢峰峻浩然軒睿博凡晨陽宸皓崇聖國榮輝德成啟龍強忠義光耀軍民平康泰福祿春夏秋冬月雪雲霞虹彩鳳燕鶯蘭梅竹菊蓮荷桂芝蕙芸莉茹薰瑩瑤瑋璇琇琦瑞璋玉珠寶金鈺錦鑫森林松柏楓樺樹楠杰威緯煒為唯蔚衛葦惟巍蕾磊雷蕊銳叡卉暉徽會子紫梓姿滋孜世仕士詩師時實石加珈迦駿浚竣雋君鈞筠均雨羽予禹玉育郁毓煜昕歆芯亭霆珽儀依伊沂奕逸藝益翊憶亞情青清卿慶函瀚漢含寒韓宣玄旋炫楷愷鎧喆昊好弘泓紅洪致之知鳴名茗婉琬宛菀靖晶菁精珮佩沛真禎臻蓁慈修苓羚凌鈴齡麟方舫閔容融書舒抒姍珊杉若嫻弦豔晏諺硯霈瀅盈營詳銓全泉荃誠丞程呈允紋汶祐佑宥友右棕達立力俐鄭煥良兆振震健伯樂晉進碩澤祺淇棋旗綺麒昌勝晟堯珏妍研品蘋筑喬歡瑀鎮勳彬斌蘊采縈汝謙辰臣喻渝榆愉憲寧鵬雄和秉嵐嫣媛元源原遠昀耘仲中聰孟夢葳翠捷倫芊茜千謹瑾頤亦以胤印茵音吟尹群裕淵遙勛鈞彤翎玟岑瑗嬿姵儒孺汝茹湘香翔庠俞瑀映盈縉晴沁琴勤欽親鑫杏幸星興馨昇升生笙聲盛廉蓮聯連璉靈";
const EXTRA = { 樂: ["yue4"], 柏: ["bo2"], 伯: ["bo2"], 盛: ["cheng2"], 晟: ["cheng2"], 宛: ["wan3"], 雋: ["jun4"], 筠: ["jun1"], 茜: ["xi1"], 芯: ["xin4"] };
const uniq = (s) => [...new Set([...s])].join("");
const sur = uniq(SUR), name = uniq(NAME);
const groupBy = (chars, opt) => {
  const g = new Map();
  for (const c of chars) {
    // 名字用字只取主要讀音，再加上少數名字常見的第二讀音（避免罕用讀音混進候選）
    const ps = opt.surname ? [pinyin(c, { surname: "head", toneType: "num" })] : [pinyin(c, { toneType: "num" }), ...(EXTRA[c] ?? [])];
    for (const p of new Set(ps)) { if (!/^[a-zü]+[0-5]$/.test(p)) { console.error("bad", c, p); continue; } g.set(p, (g.get(p) || "") + c); }
  }
  return [...g].sort().map(([p, c]) => p + c).join(" ");
};
const out = `// 自動產生（離線同音字表）：常見姓氏與台灣常見名字用字，依讀音分組，組內大致依常用程度排序。
// 只用來「列出可能的同音字讓使用者點選」，不會自動替使用者決定。產生方式見 docs/VOICE_INTAKE.md。
export const SURNAME_TABLE = ${JSON.stringify(groupBy(sur, { surname: true }))};
export const NAME_TABLE = ${JSON.stringify(groupBy(name, {}))};
`;
require("fs").writeFileSync(require("path").join(__dirname, "../src/voice/homophone-data.ts"), out.replace(" dan1單 ", " ").replace("SURNAME_TABLE = \"", "SURNAME_TABLE = \"shan4單 "));
console.log(sur.length, name.length, out.length);
