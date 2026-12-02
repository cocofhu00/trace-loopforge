const COMPANY_ALIASES = [
  ['Tencent', /tencent|腾讯|wechat|微信|qq音乐|tencentcloud/],
  ['Alibaba / Ant', /alibaba|aliyun|阿里|alipay|支付宝|蚂蚁|ant ?group|antfin|taobao|淘宝/],
  ['ByteDance', /bytedance|字节|tiktok|douyin|抖音|feishu|飞书|lark/],
  ['Baidu', /baidu|百度/],
  ['Huawei', /huawei|华为/],
  ['Meituan', /meituan|美团/],
  ['JD', /\bjd\b|jd\.com|京东/],
  ['Xiaomi', /xiaomi|小米/],
  ['NetEase', /netease|网易/],
  ['Kuaishou', /kuaishou|快手/],
  ['Didi', /didi|滴滴/],
  ['PDD / Temu', /pinduoduo|拼多多|\bpdd\b|temu/],
  ['Microsoft', /microsoft|微软/],
  ['Google', /google|deepmind/],
  ['Meta', /\bmeta\b|facebook/],
  ['Amazon / AWS', /amazon|\baws\b/],
  ['Apple', /\bapple\b/],
  ['NVIDIA', /nvidia|英伟达/],
  ['OpenAI', /openai/],
  ['Anthropic', /anthropic/],
  ['清华大学', /tsinghua|清华/],
  ['北京大学', /peking university|\bpku\b|北京大学|北大/],
  ['浙江大学', /zhejiang university|\bzju\b|浙江大学|浙大/],
  ['上海交通大学', /shanghai jiao ?tong|\bsjtu\b|上海交通大学|上海交大/],
  ['复旦大学', /fudan|复旦/],
  ['中国科学技术大学', /\bustc\b|中国科学技术大学|中科大/],
  ['中国科学院', /chinese academy of sciences|\bcas\b|中国科学院|中科院/],
];

export function normalizeCompany(raw) {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^@+/, '').replace(/\s+/g, ' ');
  if (!cleaned || /^(none|null|n\/a|-|no|无|个人|freelancer?|self|home)$/i.test(cleaned)) return null;
  const lower = cleaned.toLowerCase();
  for (const [label, re] of COMPANY_ALIASES) if (re.test(lower)) return { key: label, label };
  const key = lower.replace(/[,.]|\b(inc|ltd|llc|co|corp|corporation|limited|company|technology|technologies)\b/g, '').replace(/\s+/g, ' ').trim();
  return key ? { key, label: cleaned } : null;
}

export const isUniversity = (label) => /大学|科学院|universit|college|institute|学院/i.test(label);

const REGIONS = [
  ['中国香港', /hong ?kong|香港|\bhk\b/],
  ['中国台湾', /taiwan|台湾|臺灣|taipei|台北|hsinchu|新竹|kaohsiung|taichung/],
  ['中国澳门', /macau|macao|澳门/],
  ['中国大陆', /china|中国|\bprc\b|beijing|北京|shanghai|上海|shenzhen|深圳|hangzhou|杭州|guangzhou|广州|chengdu|成都|wuhan|武汉|nanjing|南京|xi'?an|西安|suzhou|苏州|tianjin|天津|chongqing|重庆|xiamen|厦门|changsha|长沙|hefei|合肥|jinan|济南|qingdao|青岛|zhengzhou|郑州|dalian|大连|shenyang|沈阳|harbin|哈尔滨|fuzhou|福州|kunming|昆明|ningbo|宁波|wuxi|无锡|dongguan|东莞|zhuhai|珠海|foshan|佛山|nanchang|南昌|guiyang|贵阳|taiyuan|太原|shijiazhuang|石家庄|lanzhou|兰州|urumqi|乌鲁木齐|guangdong|广东|zhejiang|浙江|jiangsu|江苏|sichuan|四川|hubei|湖北|hunan|湖南|fujian|福建|shandong|山东|henan|河南|anhui|安徽|nanning|南宁|guangxi|广西|\bbj\b|\bsh\b|yunnan|云南|hainan|海南|shanxi|山西|shaanxi|陕西|hebei|河北|jiangxi|江西|guizhou|贵州|liaoning|辽宁|jilin|吉林|heilongjiang|黑龙江|inner mongolia|内蒙古|xinjiang|新疆|tibet|西藏|gansu|甘肃|ningxia|宁夏|qinghai|青海/],
  ['新加坡', /singapore|新加坡/],
  ['日本', /japan|日本|tokyo|東京|东京|osaka|大阪|kyoto|yokohama/],
  ['韩国', /korea|韩国|한국|seoul|서울|busan/],
  ['印度', /india|bangalore|bengaluru|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|rohtak|ahmedabad|jaipur|kerala/],
  ['越南', /vietnam|viet nam|hanoi|ho ?chi ?minh|saigon|hcmc|\bhue\b|da nang/],
  ['印度尼西亚', /indonesia|jakarta|bandung/],
  ['马来西亚', /malaysia|kuala lumpur/],
  ['泰国', /thailand|bangkok/],
  ['美国', /united states|\busa\b|\bus\b|america|san francisco|\bsf\b|new york|\bnyc\b|seattle|california|boston|texas|los angeles|silicon valley|bay area|chicago|austin|washington|san jose|mountain view|palo alto|sunnyvale|cupertino|menlo park|redmond|portland|denver|atlanta|miami|pittsburgh|philadelphia|massachusetts|virginia|new jersey|san diego|honolulu|hawaii|charlotte|las vegas|nevada|ohio|oregon|idaho|michigan|florida|georgia|carolina|minnesota|arizona|utah|colorado|\btx\b|, ?ca\b|, ?ny\b|, ?wa\b|, ?nv\b|west coast|east coast/],
  ['加拿大', /canada|toronto|vancouver|montreal|waterloo|ottawa|calgary/],
  ['英国', /united kingdom|\buk\b|england|london|manchester|cambridge|oxford|edinburgh|scotland/],
  ['德国', /germany|deutschland|berlin|munich|münchen|hamburg|frankfurt|cologne|köln|stuttgart|bamberg|karlsruhe|bonn|dresden|leipzig|heidelberg|düsseldorf|dusseldorf/],
  ['法国', /france|paris|lyon|toulouse/],
  ['荷兰', /netherlands|amsterdam|rotterdam|utrecht/],
  ['瑞士', /switzerland|zurich|zürich|geneva|lausanne/],
  ['俄罗斯', /russia|россия|moscow|москва|saint petersburg/],
  ['乌克兰', /ukraine|kyiv|kiev/],
  ['波兰', /poland|warsaw|krakow/],
  ['西班牙', /spain|madrid|barcelona/],
  ['意大利', /italy|rome|milan/],
  ['瑞典', /sweden|stockholm/],
  ['以色列', /israel|tel aviv/],
  ['土耳其', /turkey|türkiye|istanbul|ankara/],
  ['奥地利', /austria|österreich|vienna|wien|graz|klaus/],
  ['比利时', /belgium|brussels|antwerp|ghent/],
  ['葡萄牙', /portugal|lisbon|porto/],
  ['希腊', /greece|athens/],
  ['北马其顿', /north macedonia|skopje/],
  ['蒙古', /mongolia|ulaanbaatar/],
  ['阿联酋', /united arab emirates|\buae\b|dubai|abu dhabi/],
  ['巴基斯坦', /pakistan|lahore|karachi|islamabad/],
  ['孟加拉国', /bangladesh|dhaka|sylhet|chittagong/],
  ['尼日利亚', /nigeria|lagos|abuja/],
  ['肯尼亚', /kenya|nairobi/],
  ['埃塞俄比亚', /ethiopia|addis ababa/],
  ['坦桑尼亚', /tanzania|dar es salaam/],
  ['埃及', /egypt|cairo/],
  ['南非', /south africa|cape town|johannesburg/],
  ['多米尼加', /dominican republic|santo domingo/],
  ['墨西哥', /mexico|méxico|guadalajara|monterrey/],
  ['阿根廷', /argentina|buenos aires/],
  ['巴西', /brazil|brasil|são paulo|sao paulo|rio de janeiro/],
  ['澳大利亚', /australia|sydney|melbourne|brisbane/],
];

export function normalizeLocation(raw) {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase();
  if (!lower || /^(earth|world|internet|remote|everywhere|地球|宇宙|mars|moon|undefined|null|none|ffff|localhost|@.*)$/.test(lower)) return null;
  for (const [label, re] of REGIONS) if (re.test(lower)) return label;
  return '其他';
}

export const isChinaRegion = (label) => label?.startsWith('中国');
